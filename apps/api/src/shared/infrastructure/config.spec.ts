import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const valid = {
  DB_HOST: 'db',
  DB_NAME: 'taskflow',
  DB_USER: 'api',
  DB_PASSWORD: 'p',
  RABBITMQ_HOST: 'mq',
  RABBITMQ_USER: 'taskflow',
  RABBITMQ_PASSWORD: 'p@ss/word',
  JWT_SECRET: 'x'.repeat(32),
  WORKER_URL: 'http://worker:8000',
  INTERNAL_TOKEN: 't',
};

describe('loadConfig', () => {
  it('lists every missing variable at once', () => {
    expect(() => loadConfig({})).toThrow(/DB_HOST is required/);
    expect(() => loadConfig({})).toThrow(/JWT_SECRET is required/);
  });

  it('rejects a weak JWT secret', () => {
    expect(() => loadConfig({ ...valid, JWT_SECRET: 'short' })).toThrow(/32 characters/);
  });

  it('reads secrets from files and escapes them in the broker URL', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'cfg-')), 'jwt');
    writeFileSync(file, `${'s'.repeat(40)}\n`);

    const config = loadConfig({ ...valid, JWT_SECRET: undefined, JWT_SECRET_FILE: file });

    expect(config.jwt.secret).toBe('s'.repeat(40));
    expect(config.rabbitmq.url).toContain('taskflow:p%40ss%2Fword@mq:5672');
  });
});
