import { randomUUID } from 'node:crypto';
import { InMemoryTaskRepository } from '../fakes/in-memory-task-store.js';
import { describeTaskRepository } from './task-repository.contract.js';

describeTaskRepository('in memory', async () => ({
  repository: new InMemoryTaskRepository(),
  createOwner: async () => randomUUID(),
}));
