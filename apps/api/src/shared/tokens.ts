// Injection tokens: interfaces do not exist at runtime, so Nest needs a key.
export const APP_CONFIG = Symbol('AppConfig');
export const DATABASE = Symbol('Database');
export const CLOCK = Symbol('Clock');
export const ID_GENERATOR = Symbol('IdGenerator');
