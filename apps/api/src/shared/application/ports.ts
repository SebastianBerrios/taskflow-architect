/** Time and identity are injected so use cases stay deterministic in tests. */
export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}
