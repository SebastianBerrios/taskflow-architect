import { Logger } from '@nestjs/common';
import { Kysely, PostgresDialect, type Generated, type JSONColumnType } from 'kysely';
import pg from 'pg';
import type { TaskEventData, TaskEventType } from '../../../tasks/domain/task-events.js';
import type { TaskStatus } from '../../../tasks/domain/task-status.js';
import type { DatabaseConfig } from '../config.js';

export interface UsersTable {
  id: string;
  email: string;
  password_hash: string;
  created_at: Date;
}

export interface TasksTable {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  version: number;
  created_at: Date;
  updated_at: Date;
  completed_at: Date | null;
}

export interface OutboxTable {
  id: Generated<string>;
  /** Insertion order; bigint comes back from the driver as a string. */
  seq: Generated<string>;
  event_type: TaskEventType;
  payload: JSONColumnType<TaskEventData>;
  occurred_at: Date;
  published_at: Date | null;
}

export interface Database {
  users: UsersTable;
  tasks: TasksTable;
  outbox: OutboxTable;
}

export function createDatabase(config: DatabaseConfig): Kysely<Database> {
  const pool = new pg.Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: config.sslCa ? { ca: config.sslCa, rejectUnauthorized: true } : undefined,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
  // An idle client losing its connection must not crash the process.
  const logger = new Logger('Postgres');
  pool.on('error', (error) => logger.error(`Pool error: ${error.message}`));

  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}
