import { schema } from '@colyseus/schema';
import type { SchemaType } from '@colyseus/schema';

export const Vec3State = schema({
  x: 'number',
  y: 'number',
  z: 'number',
});
export type Vec3State = SchemaType<typeof Vec3State>;

export const TeamResultState = schema({
  id: { type: 'number', default: 0 },
  score: { type: 'number', default: 0 },
  kills: { type: 'number', default: 0 },
  deaths: { type: 'number', default: 0 },
  eliminated: 'boolean',
});
export type TeamResultState = SchemaType<typeof TeamResultState>;

export const EntityState = schema({
  id: 'string',
  kind: 'string',
  teamId: { type: 'number', default: 0 },
  posX: { type: 'number', default: 0 },
  posY: { type: 'number', default: 0 },
  posZ: { type: 'number', default: 0 },
  velX: { type: 'number', default: 0 },
  velY: { type: 'number', default: 0 },
  velZ: { type: 'number', default: 0 },
  health: { type: 'number', default: 100 },
});
export type EntityState = SchemaType<typeof EntityState>;

export const MatchRoomState = schema({
  tick: { type: 'number', default: 0 },
  elapsedMs: { type: 'number', default: 0 },
  phase: 'string',
  teams: { map: TeamResultState },
  entities: { array: EntityState },
});
export type MatchRoomState = SchemaType<typeof MatchRoomState>;
