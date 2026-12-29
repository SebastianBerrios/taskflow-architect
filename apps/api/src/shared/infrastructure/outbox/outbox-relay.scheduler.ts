import {
  Logger,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { RabbitMqPublisher } from '../messaging/rabbitmq.publisher.js';
import type { OutboxRelay } from './outbox-relay.js';

/** Runs the relay in a loop; the next run starts after the previous one ends. */
export class OutboxRelayScheduler
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(OutboxRelayScheduler.name);
  private timer?: NodeJS.Timeout;
  private running: Promise<void> = Promise.resolve();
  private stopped = false;
  private failing = false;

  constructor(
    private readonly relay: OutboxRelay,
    private readonly publisher: RabbitMqPublisher,
    private readonly intervalMs: number,
  ) {}

  onApplicationBootstrap(): void {
    this.schedule();
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
    await this.publisher.close();
  }

  private schedule(): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      this.running = this.tick().finally(() => this.schedule());
    }, this.intervalMs);
  }

  private async tick(): Promise<void> {
    try {
      const { published, error } = await this.relay.flush();
      if (error) return this.reportFailure(error);
      if (this.failing) this.logger.log('Event delivery recovered');
      this.failing = false;
      if (published > 0) this.logger.debug(`Published ${published} event(s)`);
    } catch (error) {
      this.reportFailure(error);
    }
  }

  /** Logged once per outage, not every second. */
  private reportFailure(error: unknown): void {
    if (!this.failing) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Events are queued in the outbox, will retry: ${reason}`);
    }
    this.failing = true;
  }
}
