export const GAME_CORE_VERSION = '0.1.0';

// Math and primitives
export * from './math.js';

// Types
export * from './types.js';

// State shapes
export * from './state.js';
export type { SimulationOutput } from './state.js';

// Commands and events
export * from './commands.js';
export * from './events.js';

// Registries
export * from './registry/worldRegistry.js';
export * from './registry/recipeRegistry.js';
export * from './registry/toyRegistry.js';

// Validation
export * from './validation.js';

// Victory condition
export * from './victory.js';

// Entities
export * from './entities.js';

// Simulation
export * from './MatchSimulation.js';

// AI
export * from './ai/AiController.js';
export * from './ai/AiBrain.js';
export * from './ai/types.js';
export * from './ai/behaviours/index.js';
