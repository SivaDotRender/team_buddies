import {
  addVec3,
  subVec3,
  scaleVec3,
  normalizeVec3,
  lengthVec2,
  normalizeVec2,
  distanceVec3,
  clamp,
  Rng,
  FixedTimestep,
  type Vec3,
} from './math.js';
import type {
  MatchConfig,
  TeamId,
  PlayerId,
  EntityId,
  PileShape,
  CrateKind,
} from './types.js';
import type { LevelData } from './registry/worldRegistry.js';
import { resolveRecipe, getRecipeSet } from './registry/recipeRegistry.js';
import { getToy, getDefaultWeapon } from './registry/toyRegistry.js';
import { validateMatchConfig } from './validation.js';
import { computeVictoryCondition } from './victory.js';
import type { PlayerCommand } from './commands.js';
import type { MatchEvent } from './events.js';
import type {
  MatchState,
  SimulationOutput,
  BuddyEntity,
  CrateEntity,
  ProjectileEntity,
} from './state.js';
import {
  createBuddy,
  createCrate,
  createProjectile,
  createBase,
  createPad,
  createPowerUp,
  isBuddy,
  isCrate,
  isProjectile,
  isPad,
  pileShapeFromStack,
  resetEntityIdCounter,
} from './entities.js';
import { AiController } from './ai/AiController.js';
import { TEAM_MATE_PERSONALITY, OPPONENT_PERSONALITY } from './ai/types.js';

const TICK_HZ = 60;
const TICK_MS = 1000 / TICK_HZ;

/** Placeholder constants tuned for 60 Hz. */
const BUDDY_SPEED_TILES_PER_SEC = 7;
const BUDDY_RADIUS = 0.5;
const PROJECTILE_GRAVITY = -9.8;
const CRATE_FALL_SPEED = 8;
const INTERACT_RADIUS = 1.8;
const FIRE_HEIGHT_OFFSET = 1.2;
const MAX_TEAM_BUDDIES = 4;

export interface MatchSimulationOptions {
  config: MatchConfig;
  level: LevelData;
  seed: number;
  humanPlayerIds?: PlayerId[];
  /** Human players that are disconnected at match start; their teams become AI-driven. */
  disconnectedPlayerIds?: PlayerId[];
}

interface TeamConfig {
  teamId: TeamId;
  isComputer: boolean;
  playerId: PlayerId | null;
}

export class MatchSimulation {
  private rng: Rng;
  private fixedStep: FixedTimestep;
  private config: MatchConfig;
  private level: LevelData;
  private teams: TeamConfig[] = [];
  private activeUnitByPlayer = new Map<PlayerId, EntityId>();
  private crateZoneTimers = new Map<string, number>();
  private aiControllers = new Map<TeamId, AiController>();
  private disconnectedPlayerIds = new Set<PlayerId>();
  private elapsedMs = 0;

  readonly state: MatchState;

  constructor(options: MatchSimulationOptions) {
    const { config, level, seed, humanPlayerIds = [], disconnectedPlayerIds = [] } = options;
    // Reset the global entity ID counter so two simulations with the same
    // seed produce identical entity IDs.
    resetEntityIdCounter();
    this.config = config;
    this.level = level;
    this.rng = new Rng(seed);
    this.fixedStep = new FixedTimestep(TICK_HZ);

    const validation = validateMatchConfig(config, {
      humanPlayerCount: humanPlayerIds.length,
    });
    if (!validation.valid) {
      throw new Error(`Invalid match config: ${validation.errors.join(', ')}`);
    }

    for (const id of disconnectedPlayerIds) {
      this.disconnectedPlayerIds.add(id);
    }

    this.state = this.createInitialState(config, level, humanPlayerIds);
  }

  private createInitialState(
    config: MatchConfig,
    level: LevelData,
    humanPlayerIds: PlayerId[]
  ): MatchState {
    const state: MatchState = {
      tick: 0,
      phase: { kind: 'loading' },
      elapsedMs: 0,
      timeLimitMs: config.matchLimit.kind === 'time' ? config.matchLimit.value * 1000 : 0,
      battleType: config.battleType,
      entities: {},
      teams: {} as Record<TeamId, import('./state.js').TeamState>,
      events: [],
      winnerTeamId: null,
      seed: this.rng.nextUint32(),
    };

    const activeTeamCount = Math.min(
      humanPlayerIds.length + config.computerTeams,
      level.maxTeams
    );

    for (let i = 0; i < activeTeamCount; i++) {
      const teamId = i as TeamId;
      const isComputer = i >= humanPlayerIds.length;
      const playerId = isComputer ? null : humanPlayerIds[i];

      this.teams.push({ teamId, isComputer, playerId });

      state.teams[teamId] = {
        id: teamId,
        name: `Team ${teamId + 1}`,
        color: ['red', 'blue', 'green', 'yellow'][teamId],
        score: 0,
        kills: 0,
        deaths: 0,
        isComputer,
        playerId,
        active: true,
      };

      // Spawn base and pad.
      const baseZone = level.baseZones.find((b) => b.teamId === teamId);
      const position = baseZone?.position ?? { x: 0, y: level.groundY, z: 0 };
      const base = createBase(teamId, position);
      const pad = createPad(teamId, {
        x: position.x + 3,
        y: level.groundY,
        z: position.z + 3,
      });
      state.entities[base.id] = base;
      state.entities[pad.id] = pad;

      // Spawn initial buddies.
      const recipeSet = getRecipeSet(config.recipeSetId)!;
      const startingWeapon = resolveRecipe(recipeSet, 'one', false);
      for (let b = 0; b < 2; b++) {
        const buddy = createBuddy(teamId, playerId, {
          x: position.x + (b === 0 ? -2 : 2),
          y: level.groundY,
          z: position.z + (b === 0 ? -2 : 2),
        });
        buddy.heldToyId = startingWeapon;
        state.entities[buddy.id] = buddy;
        if (b === 0 && playerId) {
          this.activeUnitByPlayer.set(playerId, buddy.id);
        }
      }

      // AI controllers are created lazily in generateAiCommands so that the
      // correct personality (opponent vs teammate) is picked once we know
      // whether a human player is actively controlling the team.
    }

    for (const zone of level.crateZones) {
      this.crateZoneTimers.set(zone.id, zone.interval * this.rng.nextFloat());
    }

    state.phase = { kind: 'running' };
    return state;
  }

  /**
   * Advance the simulation by `dtMs`. Returns the authoritative output.
   */
  tick(dtMs: number, commands: PlayerCommand[]): SimulationOutput {
    const ticks = this.fixedStep.add(dtMs);
    const allEvents: MatchEvent[] = [];

    for (let i = 0; i < ticks; i++) {
      this.elapsedMs += TICK_MS;
      this.state.tick++;
      this.state.elapsedMs = this.elapsedMs;

      const tickEvents = this.simulateTick(commands);
      allEvents.push(...tickEvents);
      this.state.events.push(...tickEvents);

      const end = this.checkVictoryCondition();
      if (end) {
        allEvents.push(end);
        this.state.events.push(end);
        this.state.phase = { kind: 'completed' };
        this.state.winnerTeamId = end.winnerTeamId;
        break;
      }
    }

    return { state: this.state, events: allEvents };
  }

  private simulateTick(commands: PlayerCommand[]): MatchEvent[] {
    const events: MatchEvent[] = [];

    // Gather AI commands.
    const aiCommands = this.generateAiCommands();
    const allCommands = [...commands, ...aiCommands];

    // Sort commands by frame, then process.
    allCommands.sort((a, b) => a.frame - b.frame);

    // Spawn crates.
    this.spawnCrates(events);

    // Process commands.
    for (const cmd of allCommands) {
      this.applyCommand(cmd, events);
    }

    // Update physics/movement.
    this.updateEntities(events);

    // Update cooldowns and timers.
    this.updateTimers(TICK_MS / 1000);

    return events;
  }

  private generateAiCommands(): PlayerCommand[] {
    const out: PlayerCommand[] = [];

    for (const team of this.teams) {
      const teamDisconnected =
        team.playerId !== null && this.disconnectedPlayerIds.has(team.playerId);
      const fullAiTeam = team.isComputer || teamDisconnected;
      const activeUnitId = team.playerId
        ? this.activeUnitByPlayer.get(team.playerId)
        : undefined;

      const aiBuddyIds: EntityId[] = [];
      for (const entity of Object.values(this.state.entities)) {
        if (
          !isBuddy(entity) ||
          entity.teamId !== team.teamId ||
          !entity.active ||
          entity.state === 'dead'
        ) {
          continue;
        }

        if (fullAiTeam) {
          aiBuddyIds.push(entity.id);
        } else if (activeUnitId && entity.id !== activeUnitId) {
          // AI teammates fill in for the human player's non-active buddies.
          aiBuddyIds.push(entity.id);
        }
      }

      if (aiBuddyIds.length === 0) continue;

      const personality = fullAiTeam ? OPPONENT_PERSONALITY : TEAM_MATE_PERSONALITY;
      const controller = this.getOrCreateAiController(team.teamId, personality);

      const ctx = {
        teamId: team.teamId,
        isComputerTeam: fullAiTeam,
        personality,
        activeUnitId,
        disconnected: teamDisconnected,
      };

      for (const unitId of aiBuddyIds) {
        const buddy = this.state.entities[unitId] as BuddyEntity;
        const actions = controller.think(buddy, this.state, this.level, ctx);
        out.push({
          frame: this.state.tick,
          playerId: buddy.playerId ?? `ai_${team.teamId}`,
          unitId: buddy.id,
          actions,
        });
      }
    }

    return out;
  }

  private getOrCreateAiController(teamId: TeamId, personality: typeof OPPONENT_PERSONALITY): AiController {
    let controller = this.aiControllers.get(teamId);
    if (!controller) {
      controller = new AiController(teamId, this.config.computerDifficulty, {
        isComputerTeam: personality === OPPONENT_PERSONALITY,
        personality,
      });
      this.aiControllers.set(teamId, controller);
    }
    return controller;
  }

  /**
   * Mark a human player as disconnected so that all of their team buddies
   * become AI-controlled until reconnection.
   */
  markPlayerDisconnected(playerId: PlayerId): void {
    if (this.disconnectedPlayerIds.has(playerId)) return;
    this.disconnectedPlayerIds.add(playerId);
    const team = this.teams.find((t) => t.playerId === playerId);
    if (team) {
      // Reset controller so the team gets the opponent personality.
      this.aiControllers.delete(team.teamId);
    }
  }

  /**
   * Restore human control for a reconnected player. The team's AI controller
   * is recreated so non-active buddies return to teammate personality.
   */
  markPlayerReconnected(playerId: PlayerId): void {
    if (!this.disconnectedPlayerIds.has(playerId)) return;
    this.disconnectedPlayerIds.delete(playerId);
    const team = this.teams.find((t) => t.playerId === playerId);
    if (team) {
      this.aiControllers.delete(team.teamId);
    }
  }

  /**
   * Replace the whole disconnected-player set. Useful when reconstructing
   * state from a server snapshot.
   */
  setDisconnectedPlayerIds(playerIds: PlayerId[]): void {
    this.disconnectedPlayerIds.clear();
    for (const id of playerIds) {
      this.disconnectedPlayerIds.add(id);
    }
    // Recreate controllers next tick so personalities match the new set.
    this.aiControllers.clear();
  }

  private spawnCrates(events: MatchEvent[]): void {
    for (const zone of this.level.crateZones) {
      let timer = (this.crateZoneTimers.get(zone.id) ?? 0) + TICK_MS / 1000;
      const maxWaiting = Object.values(this.state.entities).filter(
        (e): e is CrateEntity =>
          isCrate(e) &&
          e.active &&
          e.state !== 'carried' &&
          e.state !== 'stacked' &&
          distanceVec3(e.position, zone.position) < zone.radius
      ).length;

      if (timer >= zone.interval && maxWaiting < zone.maxCrates) {
        timer = 0;
        const angle = this.rng.nextFloat() * Math.PI * 2;
        const dist = this.rng.nextFloat() * zone.radius * 0.8;
        const pos: Vec3 = {
          x: zone.position.x + Math.cos(angle) * dist,
          y: zone.position.y,
          z: zone.position.z + Math.sin(angle) * dist,
        };
        const kind: CrateKind = zone.kind === 'blue' ? 'blue' : 'red';
        const crate = createCrate(kind, pos);
        this.state.entities[crate.id] = crate;
        events.push({
          type: 'entity_spawned',
          tick: this.state.tick,
          entityId: crate.id,
          kind: 'crate',
        });
      }
      this.crateZoneTimers.set(zone.id, timer);
    }
  }

  private applyCommand(cmd: PlayerCommand, events: MatchEvent[]): void {
    const entity = this.state.entities[cmd.unitId];
    if (!entity || !isBuddy(entity) || entity.state === 'dead' || !entity.active) {
      return;
    }

    const buddy = entity;
    const dt = TICK_MS / 1000;

    // Movement.
    if (lengthVec2(cmd.actions.move) > 0.01) {
      const move = normalizeVec2(cmd.actions.move);
      const speed = BUDDY_SPEED_TILES_PER_SEC;
      buddy.velocity.x = move.x * speed;
      buddy.velocity.z = move.y * speed;
      buddy.state = buddy.carriedCrateId ? 'carrying' : 'walking';
    } else {
      buddy.velocity.x = 0;
      buddy.velocity.z = 0;
      if (buddy.state === 'walking' || buddy.state === 'carrying') {
        buddy.state = buddy.carriedCrateId ? 'carrying' : 'idle';
      }
    }

    // Jump.
    if (cmd.actions.jump && buddy.position.y <= this.level.groundY + 0.01) {
      buddy.velocity.y = 8;
    }

    // Fire.
    if (cmd.actions.fire && buddy.fireCooldown <= 0) {
      this.fireWeapon(buddy, cmd.actions.aim, events);
    }

    // Interact: pick up / drop / throw crate.
    if (cmd.actions.interact) {
      this.handleInteract(buddy, events);
    }

    // Break/use: drop carried crate or break stacked crates.
    if (cmd.actions.breakUse) {
      this.handleBreakUse(buddy, events);
    }

    // Build shape on pad.
    if (cmd.actions.buildShape) {
      this.handleBuild(buddy, cmd.actions.buildShape, events);
    }

    // Switch buddy.
    if (cmd.actions.switchBuddy) {
      this.switchActiveBuddy(buddy);
    }

    void dt;
  }

  private fireWeapon(buddy: BuddyEntity, aim: Vec3, events: MatchEvent[]): void {
    const weapon = buddy.heldToyId ? getToy(buddy.heldToyId) : getDefaultWeapon();
    if (!weapon || weapon.class !== 'weapon' || !weapon.damage || !weapon.cooldown) {
      return;
    }

    const origin: Vec3 = {
      x: buddy.position.x,
      y: buddy.position.y + FIRE_HEIGHT_OFFSET,
      z: buddy.position.z,
    };
    const direction = normalizeVec3(subVec3(aim, origin));
    const proj = createProjectile(
      buddy.id,
      buddy.teamId,
      origin,
      direction,
      weapon.projectileSpeed ?? 20,
      weapon.damage,
      3
    );
    this.state.entities[proj.id] = proj;
    events.push({
      type: 'entity_spawned',
      tick: this.state.tick,
      entityId: proj.id,
      kind: 'projectile',
      teamId: proj.teamId,
    });
    buddy.fireCooldown = weapon.cooldown;
    buddy.state = 'aiming';
  }

  private handleInteract(buddy: BuddyEntity, events: MatchEvent[]): void {
    if (buddy.carriedCrateId) {
      // Drop/throw the carried crate.
      const crate = this.state.entities[buddy.carriedCrateId];
      if (crate && isCrate(crate)) {
        crate.holderId = null;
        crate.state = 'landed';
        crate.position = addVec3(buddy.position, { x: 0, y: 0.5, z: 1.5 });
        crate.velocity = { x: 0, y: 2, z: 0 };
        buddy.carriedCrateId = null;
        events.push({
          type: 'crate_dropped',
          tick: this.state.tick,
          crateId: crate.id,
          unitId: buddy.id,
        });
      }
      return;
    }

    // Try pick up nearest crate.
    let nearest: CrateEntity | null = null;
    let nearestDist = INTERACT_RADIUS;
    for (const entity of Object.values(this.state.entities)) {
      if (
        isCrate(entity) &&
        entity.active &&
        (entity.state === 'landed' || entity.state === 'falling')
      ) {
        const d = distanceVec3(buddy.position, entity.position);
        if (d < nearestDist) {
          nearest = entity;
          nearestDist = d;
        }
      }
    }

    if (nearest) {
      nearest.holderId = buddy.id;
      nearest.state = 'carried';
      nearest.velocity = { x: 0, y: 0, z: 0 };
      buddy.carriedCrateId = nearest.id;
      events.push({
        type: 'crate_picked_up',
        tick: this.state.tick,
        crateId: nearest.id,
        unitId: buddy.id,
      });
    }
  }

  private handleBreakUse(buddy: BuddyEntity, events: MatchEvent[]): void {
    if (buddy.carriedCrateId) {
      // Drop carried crate.
      const crate = this.state.entities[buddy.carriedCrateId];
      if (crate && isCrate(crate)) {
        crate.holderId = null;
        crate.state = 'landed';
        crate.position = addVec3(buddy.position, { x: 0, y: 0.5, z: 0 });
        crate.velocity = { x: 0, y: 0, z: 0 };
        buddy.carriedCrateId = null;
        events.push({
          type: 'crate_dropped',
          tick: this.state.tick,
          crateId: crate.id,
          unitId: buddy.id,
        });
      }
      return;
    }

    // If standing on own pad, clear the stack.
    const pad = this.findPadUnderBuddy(buddy);
    if (pad && pad.teamId === buddy.teamId && pad.stack.length > 0) {
      for (const crateId of pad.stack) {
        const crate = this.state.entities[crateId];
        if (crate && isCrate(crate)) {
          crate.padId = null;
          crate.state = 'landed';
          crate.position = addVec3(pad.position, {
            x: (this.rng.nextFloat() - 0.5) * 2,
            y: 0.5,
            z: (this.rng.nextFloat() - 0.5) * 2,
          });
        }
      }
      pad.stack.length = 0;
    }
  }

  private handleBuild(
    buddy: BuddyEntity,
    requestedShape: PileShape,
    events: MatchEvent[]
  ): void {
    const pad = this.findPadUnderBuddy(buddy);
    if (!pad || pad.teamId !== buddy.teamId) return;

    const stack = pad.stack
      .map((id) => this.state.entities[id])
      .filter((e): e is CrateEntity => isCrate(e) && e.active);

    const shape = pileShapeFromStack(stack);
    if (!shape) return;

    // For the slice, any build request resolves the current stack shape.
    void requestedShape;

    const hasMega = stack.some((c) => c.kindColor === 'blue');
    const recipeSet = getRecipeSet(this.config.recipeSetId)!;
    const toyId = resolveRecipe(recipeSet, shape, hasMega);
    const toy = getToy(toyId);
    if (!toy) return;

    // Consume crates.
    for (const crate of stack) {
      crate.active = false;
      crate.padId = null;
      events.push({
        type: 'entity_destroyed',
        tick: this.state.tick,
        entityId: crate.id,
        reason: 'recipe_consumed',
      });
    }
    pad.stack.length = 0;

    if (toy.class === 'weapon') {
      // Weapon drops on the pad for pickup.
      const powerup = createPowerUp(toyId, {
        x: pad.position.x,
        y: pad.position.y + 0.5,
        z: pad.position.z,
      });
      this.state.entities[powerup.id] = powerup;
      events.push({
        type: 'entity_spawned',
        tick: this.state.tick,
        entityId: powerup.id,
        kind: 'powerup',
      });
    } else if (toy.class === 'buddy') {
      // Spawn a new buddy if under cap, otherwise health/ammo.
      const teamBuddyCount = Object.values(this.state.entities).filter(
        (e): e is BuddyEntity =>
          isBuddy(e) && e.teamId === buddy.teamId && e.active && e.state !== 'dead'
      ).length;
      if (teamBuddyCount < MAX_TEAM_BUDDIES) {
        const newBuddy = createBuddy(
          buddy.teamId,
          buddy.playerId,
          {
            x: pad.position.x + (this.rng.nextFloat() - 0.5) * 2,
            y: pad.position.y,
            z: pad.position.z + (this.rng.nextFloat() - 0.5) * 2,
          },
          { health: toy.health, speed: toy.speed }
        );
        newBuddy.heldToyId = resolveRecipe(recipeSet, 'one', false);
        this.state.entities[newBuddy.id] = newBuddy;
        events.push({
          type: 'entity_spawned',
          tick: this.state.tick,
          entityId: newBuddy.id,
          kind: 'buddy',
          teamId: newBuddy.teamId,
        });
      } else {
        // Drop health/ammo instead.
        const pickup = createPowerUp(
          'p_health',
          addVec3(pad.position, { x: 0, y: 0.5, z: 0 })
        );
        this.state.entities[pickup.id] = pickup;
        events.push({
          type: 'entity_spawned',
          tick: this.state.tick,
          entityId: pickup.id,
          kind: 'powerup',
        });
      }
    }

    events.push({
      type: 'recipe_built',
      tick: this.state.tick,
      padId: pad.id,
      pileShape: shape,
      toyId,
      isMega: hasMega,
    });
  }

  private findPadUnderBuddy(buddy: BuddyEntity): import('./state.js').PadEntity | null {
    for (const entity of Object.values(this.state.entities)) {
      if (isPad(entity) && entity.teamId === buddy.teamId) {
        const d = Math.sqrt(
          (buddy.position.x - entity.position.x) ** 2 +
            (buddy.position.z - entity.position.z) ** 2
        );
        if (d < entity.radius + BUDDY_RADIUS) {
          return entity;
        }
      }
    }
    return null;
  }

  private switchActiveBuddy(_buddy: BuddyEntity): void {
    // Remake placeholder: active-buddy switching is not yet implemented.
    // Player-to-unit mapping is currently fixed on the first spawned buddy.
  }



  private updateEntities(events: MatchEvent[]): void {
    for (const entity of Object.values(this.state.entities)) {
      if (!entity.active) continue;

      if (isBuddy(entity)) {
        this.updateBuddy(entity, events);
      } else if (isProjectile(entity)) {
        this.updateProjectile(entity, events);
      } else if (isCrate(entity)) {
        this.updateCrate(entity, events);
      }
    }
  }

  private updateBuddy(buddy: BuddyEntity, events: MatchEvent[]): void {
    const dt = TICK_MS / 1000;

    // Apply gravity.
    buddy.velocity.y += PROJECTILE_GRAVITY * dt;

    // Proposed position.
    const nextPos = addVec3(buddy.position, scaleVec3(buddy.velocity, dt));

    // Ground collision.
    if (nextPos.y <= this.level.groundY) {
      nextPos.y = this.level.groundY;
      buddy.velocity.y = Math.max(0, buddy.velocity.y);
    }

    // Bounds clamp.
    nextPos.x = clamp(nextPos.x, this.level.bounds.min.x, this.level.bounds.max.x);
    nextPos.z = clamp(nextPos.z, this.level.bounds.min.z, this.level.bounds.max.z);

    buddy.position = nextPos;

    // Carry crate with buddy.
    if (buddy.carriedCrateId) {
      const crate = this.state.entities[buddy.carriedCrateId];
      if (crate && isCrate(crate)) {
        crate.position = {
          x: buddy.position.x,
          y: buddy.position.y + 1,
          z: buddy.position.z + 0.5,
        };
      }
    }

    // Pick up powerups.
    for (const entity of Object.values(this.state.entities)) {
      if (
        entity.kind === 'powerup' &&
        entity.active &&
        distanceVec3(buddy.position, entity.position) < 1
      ) {
        entity.active = false;
        if (entity.toyId === 'p_health') {
          buddy.health = Math.min(buddy.maxHealth, buddy.health + 25);
        }
        events.push({
          type: 'entity_destroyed',
          tick: this.state.tick,
          entityId: entity.id,
          reason: 'picked_up',
        });
      }
    }
  }

  private updateProjectile(proj: ProjectileEntity, events: MatchEvent[]): void {
    const dt = TICK_MS / 1000;
    proj.lifeTime += dt;
    if (proj.lifeTime >= proj.maxLifeTime) {
      proj.active = false;
      return;
    }

    proj.velocity.y += PROJECTILE_GRAVITY * dt;
    const nextPos = addVec3(proj.position, scaleVec3(proj.velocity, dt));

    if (nextPos.y <= this.level.groundY) {
      proj.active = false;
      events.push({
        type: 'entity_destroyed',
        tick: this.state.tick,
        entityId: proj.id,
        reason: 'ground_impact',
      });
      return;
    }

    proj.position = nextPos;

    // Hit test against buddies (cylinder approximation).
    for (const entity of Object.values(this.state.entities)) {
      if (
        isBuddy(entity) &&
        entity.active &&
        entity.state !== 'dead' &&
        entity.teamId !== proj.teamId
      ) {
        const dx = proj.position.x - entity.position.x;
        const dz = proj.position.z - entity.position.z;
        const horizontalDist = Math.sqrt(dx * dx + dz * dz);
        const projBottom = proj.position.y - proj.radius;
        const projTop = proj.position.y + proj.radius;
        const entityBottom = entity.position.y;
        const entityTop = entity.position.y + entity.height;
        const verticalOverlap =
          projTop >= entityBottom && projBottom <= entityTop;

        if (
          horizontalDist < entity.radius + proj.radius &&
          verticalOverlap
        ) {
          this.damageEntity(entity, proj.damage, proj.ownerId, events);
          proj.active = false;
          events.push({
            type: 'entity_destroyed',
            tick: this.state.tick,
            entityId: proj.id,
            reason: 'hit',
          });
          break;
        }
      }
    }
  }

  private updateCrate(crate: CrateEntity, events: MatchEvent[]): void {
    const dt = TICK_MS / 1000;

    if (crate.state === 'falling') {
      crate.velocity.y -= CRATE_FALL_SPEED * dt;
      crate.position.y += crate.velocity.y * dt;
      if (crate.position.y <= this.level.groundY + 0.45) {
        crate.position.y = this.level.groundY + 0.45;
        crate.state = 'landed';
        crate.velocity.y = 0;
      }
    }

    // If landed near a pad, snap onto the pad.
    if (crate.state === 'landed' && !crate.holderId && !crate.padId) {
      for (const entity of Object.values(this.state.entities)) {
        if (isPad(entity)) {
          const d = Math.sqrt(
            (crate.position.x - entity.position.x) ** 2 +
              (crate.position.z - entity.position.z) ** 2
          );
          if (d < entity.radius) {
            crate.padId = entity.id;
            crate.state = 'stacked';
            entity.stack.push(crate.id);
            events.push({
              type: 'crate_stacked',
              tick: this.state.tick,
              crateId: crate.id,
              padId: entity.id,
            });
            break;
          }
        }
      }
    }
  }

  private damageEntity(
    target: BuddyEntity,
    amount: number,
    sourceId: EntityId,
    events: MatchEvent[]
  ): void {
    target.health -= amount;
    events.push({
      type: 'damage_dealt',
      tick: this.state.tick,
      sourceId,
      targetId: target.id,
      amount,
      remainingHealth: Math.max(0, target.health),
    });

    if (target.health <= 0 && target.state !== 'dead') {
      target.state = 'dead';
      target.active = false;
      target.carriedCrateId = null;
      this.state.teams[target.teamId].deaths++;

      const source = this.state.entities[sourceId];
      if (source && isBuddy(source)) {
        this.state.teams[source.teamId].kills++;
      }

      events.push({
        type: 'entity_destroyed',
        tick: this.state.tick,
        entityId: target.id,
        reason: 'killed',
      });
    }
  }

  private updateTimers(dtSeconds: number): void {
    for (const entity of Object.values(this.state.entities)) {
      if (isBuddy(entity) && entity.fireCooldown > 0) {
        entity.fireCooldown = Math.max(0, entity.fireCooldown - dtSeconds);
      }
    }
  }

  private checkVictoryCondition(): import('./events.js').MatchEndedEvent | null {
    if (this.state.phase.kind === 'completed') return null;
    return computeVictoryCondition(
      this.config.battleType,
      this.state,
      this.elapsedMs
    );
  }

  getActiveUnitForPlayer(playerId: PlayerId): EntityId | undefined {
    return this.activeUnitByPlayer.get(playerId);
  }

  /**
   * Serialisable hash of the current state. Useful for determinism tests.
   */
  computeStateHash(): string {
    const summary = {
      tick: this.state.tick,
      elapsedMs: this.state.elapsedMs,
      phase: this.state.phase,
      entities: Object.values(this.state.entities)
        .filter((e) => e.active)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((e) => ({
          kind: e.kind,
          teamId: e.teamId,
          x: Math.round(e.position.x * 1000),
          y: Math.round(e.position.y * 1000),
          z: Math.round(e.position.z * 1000),
          health: Math.round(e.health * 1000),
          active: e.active,
        })),
      teams: Object.values(this.state.teams).map((t) => ({
        id: t.id,
        score: t.score,
        kills: t.kills,
        deaths: t.deaths,
      })),
    };
    return JSON.stringify(summary);
  }
}
