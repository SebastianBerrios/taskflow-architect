import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { PASSWORD_HASHER, USER_REPOSITORY } from '../../src/auth/tokens.js';
import type { ReportGateway } from '../../src/reports/application/report.gateway.js';
import { REPORT_GATEWAY } from '../../src/reports/tokens.js';
import { ServiceUnavailableError } from '../../src/shared/domain/errors.js';
import { configureApp } from '../../src/shared/http/configure-app.js';
import { loadConfig } from '../../src/shared/infrastructure/config.js';
import { OutboxRelayScheduler } from '../../src/shared/infrastructure/outbox/outbox-relay.scheduler.js';
import { TASK_READER, TASK_UNIT_OF_WORK } from '../../src/tasks/tokens.js';
import { InMemoryTaskUnitOfWork } from '../fakes/in-memory-task-store.js';
import { InMemoryUserRepository, plainHasher } from '../fakes/in-memory-users.js';

const config = loadConfig({
  LOG_LEVEL: 'silent',
  DB_HOST: 'unused',
  DB_NAME: 'unused',
  DB_USER: 'unused',
  DB_PASSWORD: 'unused',
  RABBITMQ_HOST: 'unused',
  RABBITMQ_USER: 'unused',
  RABBITMQ_PASSWORD: 'unused',
  JWT_SECRET: 'test-secret-with-at-least-32-characters',
  WORKER_URL: 'http://unused',
  INTERNAL_TOKEN: 'unused',
  AUTH_RATE_LIMIT: '8',
});

/** The real HTTP pipeline with the adapters swapped: that is what the ports buy. */
describe('HTTP API', () => {
  let app: NestExpressApplication;
  let reportsDown = false;

  const reports: ReportGateway = {
    fetchTaskReport: async (ownerId, format) => {
      if (reportsDown) throw new ServiceUnavailableError('down');
      return { contentType: 'text/csv', body: `owner,${ownerId},${format}` };
    },
  };

  beforeEach(async () => {
    reportsDown = false;
    const store = new InMemoryTaskUnitOfWork();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(config)] })
      .overrideProvider(TASK_UNIT_OF_WORK)
      .useValue(store)
      .overrideProvider(TASK_READER)
      .useValue(store.tasks)
      .overrideProvider(USER_REPOSITORY)
      .useValue(new InMemoryUserRepository())
      .overrideProvider(PASSWORD_HASHER)
      .useValue(plainHasher)
      .overrideProvider(REPORT_GATEWAY)
      .useValue(reports)
      .overrideProvider(OutboxRelayScheduler)
      .useValue({})
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app, config);
    await app.init();
  });

  afterEach(() => app.close());

  const http = () => request(app.getHttpServer());

  async function signIn(email = 'ana@example.com') {
    const credentials = { email, password: 'correct-horse' };
    await http().post('/api/auth/register').send(credentials).expect(201);
    const { body } = await http().post('/api/auth/login').send(credentials).expect(200);
    return `Bearer ${body.accessToken}`;
  }

  it.each(['/api/tasks', '/api/reports/tasks'])('requires a token for %s', async (path) => {
    const response = await http().get(path).expect(401);

    expect(response.headers['content-type']).toContain('application/problem+json');
    await http().get(path).set('Authorization', 'Bearer forged.token.here').expect(401);
  });

  it('runs the life of a task', async () => {
    const auth = await signIn();

    const created = await http()
      .post('/api/tasks')
      .set('Authorization', auth)
      .send({ title: 'Ship it' })
      .expect(201);
    expect(created.body).toMatchObject({ status: 'pending', version: 1 });
    expect(created.body).not.toHaveProperty('ownerId');

    const url = `/api/tasks/${created.body.id}`;
    await http()
      .patch(`${url}/status`)
      .set('Authorization', auth)
      .send({ status: 'completed', version: 1 })
      .expect(200);

    const list = await http()
      .get('/api/tasks?status=completed')
      .set('Authorization', auth)
      .expect(200);
    expect(list.body).toMatchObject({ total: 1, page: 1, pageSize: 20 });

    await http().delete(url).set('Authorization', auth).expect(204);
    await http().get(url).set('Authorization', auth).expect(404);
  });

  it.each([
    ['post', '/api/tasks', {}],
    ['post', '/api/tasks', { title: 'ok', ownerId: 'someone-else' }],
    ['post', '/api/tasks', { title: '   ' }],
    ['patch', '/api/tasks/0b7e0d0e-2f5a-4c5e-9d7a-1f2f3a4b5c6d', { title: null }],
    ['patch', '/api/tasks/not-a-uuid', { title: 'x' }],
  ] as const)('rejects invalid input on %s %s %j with 400', async (method, path, body) => {
    const auth = await signIn();

    const response = await http()[method](path).set('Authorization', auth).send(body);

    expect(response.status).toBe(400);
    expect(response.body.type).toMatch(/^urn:taskflow:problem:/);
  });

  it('answers 400, not 500, to malformed JSON', async () => {
    const response = await http()
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(response.status).toBe(400);
  });

  it('answers 409 to an impossible transition and to a stale version', async () => {
    const auth = await signIn();
    const { body } = await http()
      .post('/api/tasks')
      .set('Authorization', auth)
      .send({ title: 'x' });
    const url = `/api/tasks/${body.id}/status`;

    const same = await http().patch(url).set('Authorization', auth).send({ status: 'pending' });
    const stale = await http()
      .patch(url)
      .set('Authorization', auth)
      .send({ status: 'completed', version: 9 });

    expect([same.status, same.body.type]).toEqual([
      409,
      'urn:taskflow:problem:invalid_status_transition',
    ]);
    expect([stale.status, stale.body.type]).toEqual([
      409,
      'urn:taskflow:problem:concurrent_modification',
    ]);
  });

  it("hides other users' tasks", async () => {
    const ana = await signIn('ana@example.com');
    const eve = await signIn('eve@example.com');
    const { body } = await http()
      .post('/api/tasks')
      .set('Authorization', ana)
      .send({ title: 'private' });

    await http().get(`/api/tasks/${body.id}`).set('Authorization', eve).expect(404);
    const list = await http().get('/api/tasks').set('Authorization', eve).expect(200);
    expect(list.body.total).toBe(0);
  });

  it('forwards the report and degrades to 503 without the worker', async () => {
    const auth = await signIn();

    const report = await http()
      .get('/api/reports/tasks?format=csv')
      .set('Authorization', auth)
      .expect(200);
    expect(report.headers['content-disposition']).toContain('task-report.csv');

    reportsDown = true;
    await http().get('/api/reports/tasks').set('Authorization', auth).expect(503);
    await http().get('/api/tasks').set('Authorization', auth).expect(200);
  });

  it('limits login attempts', async () => {
    const attempt = () =>
      http()
        .post('/api/auth/login')
        .send({ email: 'ana@example.com', password: 'guess-guess' });

    const statuses = [];
    for (let i = 0; i < 9; i++) statuses.push((await attempt()).status);

    expect(statuses.slice(0, 8)).toEqual(Array(8).fill(401));
    expect(statuses[8]).toBe(429);
  });
});
