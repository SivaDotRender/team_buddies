import type { BattleType } from './types.js';
import type { MatchState, BuddyEntity } from './state.js';
import type { MatchEndResult } from './events.js';
import { isBuddy } from './entities.js';

/**
 * Compute whether the match has ended and who won.
 *
 * This helper is stateless and deterministic: given the same state, elapsed
 * time, and battle type it will always return the same result.
 */
export function computeVictoryCondition(
  battleType: BattleType,
  state: MatchState,
  elapsedMs: number
): MatchEndResult | null {
  if (state.phase.kind === 'completed') return null;

  if (battleType === 'deathmatch') {
    const activeTeams = new Set<number>();
    for (const entity of Object.values(state.entities)) {
      if (isBuddy(entity) && entity.active && entity.state !== 'dead') {
        activeTeams.add(entity.teamId);
      }
    }

    if (activeTeams.size === 1) {
      const winner = activeTeams.values().next().value as number;
      return buildResult('elimination', winner);
    }
    if (activeTeams.size === 0) {
      return buildResult('elimination', null);
    }

    if (state.timeLimitMs > 0 && elapsedMs >= state.timeLimitMs) {
      const survivors = new Map<number, number>();
      for (const entity of Object.values(state.entities)) {
        if (isBuddy(entity) && entity.active && entity.state !== 'dead') {
          survivors.set(
            entity.teamId,
            (survivors.get(entity.teamId) ?? 0) + 1
          );
        }
      }
      let winner: number | null = null;
      let best = -1;
      for (const [teamId, count] of survivors) {
        if (count > best) {
          best = count;
          winner = teamId;
        }
      }
      return buildResult('time_limit', winner);
    }
  }

  return null;

  function buildResult(
    reason: 'elimination' | 'time_limit' | 'score_limit',
    winnerTeamId: number | null
  ): MatchEndResult {
    const teamResults = Object.values(state.teams).map((team) => {
      const survivors = Object.values(state.entities).filter(
        (e): e is BuddyEntity =>
          isBuddy(e) && e.teamId === team.id && e.active && e.state !== 'dead'
      ).length;
      return {
        teamId: team.id,
        score: team.score,
        kills: team.kills,
        deaths: team.deaths,
        survivors,
      };
    });

    return {
      type: 'match_ended',
      tick: state.tick,
      reason,
      winnerTeamId: winnerTeamId as import('./types.js').TeamId | null,
      results: {
        durationMs: elapsedMs,
        teamResults,
      },
    };
  }
}
