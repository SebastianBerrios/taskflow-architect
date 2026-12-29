import { randomUUID } from 'node:crypto';
import amqp, { type Channel, type ChannelModel } from 'amqplib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/shared/infrastructure/config.js';
import type { EventMessage } from '../../src/shared/infrastructure/messaging/event-message.js';
import {
  RabbitMqPublisher,
  UnroutableEventError,
} from '../../src/shared/infrastructure/messaging/rabbitmq.publisher.js';

const { rabbitmq } = loadConfig({
  ...process.env,
  WORKER_URL: 'http://unused',
  INTERNAL_TOKEN: 'unused',
  JWT_SECRET: 'x'.repeat(32),
});
const exchange = 'taskflow.test';

const event = (): EventMessage => ({
  eventId: randomUUID(),
  type: 'task.created',
  schemaVersion: 1,
  occurredAt: new Date().toISOString(),
  data: {
    taskId: randomUUID(),
    ownerId: randomUUID(),
    title: 'x',
    status: 'pending',
    version: 1,
    createdAt: new Date().toISOString(),
    completedAt: null,
  },
});

describe('RabbitMQ publisher', () => {
  const publisher = new RabbitMqPublisher({ url: rabbitmq.url, exchange });
  let connection: ChannelModel;
  let channel: Channel;

  beforeAll(async () => {
    connection = await amqp.connect(rabbitmq.url);
    channel = await connection.createChannel();
    await channel.assertExchange(exchange, 'topic', { durable: true });
  });

  afterAll(async () => {
    await publisher.close();
    await channel.deleteExchange(exchange);
    await connection.close();
  });

  it('fails when no queue would receive the event, so it stays in the outbox', async () => {
    await expect(publisher.publish(event())).rejects.toThrow(UnroutableEventError);
  });

  it('delivers to a bound queue, and reconnects after being closed', async () => {
    const { queue } = await channel.assertQueue('', { exclusive: true });
    await channel.bindQueue(queue, exchange, 'task.*');
    await publisher.close();
    const message = event();

    await publisher.publish(message);

    const received = await channel.get(queue, { noAck: true });
    expect(received && JSON.parse(received.content.toString())).toEqual(message);
  });

  it('reports an unreachable broker instead of hanging', async () => {
    const offline = new RabbitMqPublisher({ url: 'amqp://u:p@127.0.0.1:1', exchange });

    await expect(offline.publish(event())).rejects.toThrow();
  });
});
