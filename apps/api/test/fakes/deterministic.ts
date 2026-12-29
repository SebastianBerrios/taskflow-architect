import { randomUUID } from 'node:crypto';
import type { Clock, IdGenerator } from '../../src/shared/application/ports.js';

export class FakeClock implements Clock {
  constructor(private current = new Date('2026-01-01T10:00:00.000Z')) {}

  now(): Date {
    return this.current;
  }

  advance(seconds: number): void {
    this.current = new Date(this.current.getTime() + seconds * 1000);
  }
}

export const randomIds: IdGenerator = { next: () => randomUUID() };
