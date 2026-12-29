import { Module } from '@nestjs/common';
import type { Kysely } from 'kysely';
import type { AppConfig } from './infrastructure/config.js';
import type { Database } from './infrastructure/database/database.js';
import { RabbitMqPublisher } from './infrastructure/messaging/rabbitmq.publisher.js';
import { OutboxRelayScheduler } from './infrastructure/outbox/outbox-relay.scheduler.js';
import { OutboxRelay } from './infrastructure/outbox/outbox-relay.js';
import { APP_CONFIG, DATABASE } from './tokens.js';

@Module({
  providers: [
    {
      provide: RabbitMqPublisher,
      useFactory: ({ rabbitmq }: AppConfig) => new RabbitMqPublisher(rabbitmq),
      inject: [APP_CONFIG],
    },
    {
      provide: OutboxRelayScheduler,
      useFactory: (
        db: Kysely<Database>,
        publisher: RabbitMqPublisher,
        { outbox }: AppConfig,
      ) =>
        new OutboxRelayScheduler(
          new OutboxRelay(db, publisher, outbox.batchSize),
          publisher,
          outbox.intervalMs,
        ),
      inject: [DATABASE, RabbitMqPublisher, APP_CONFIG],
    },
  ],
})
export class MessagingModule {}
