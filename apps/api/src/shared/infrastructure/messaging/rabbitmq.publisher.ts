import amqp, { type ChannelModel, type ConfirmChannel } from 'amqplib';
import type { EventMessage, EventPublisher } from './event-message.js';

export class UnroutableEventError extends Error {
  constructor(eventId: string) {
    super(`No queue is bound to receive event ${eventId}`);
  }
}

/**
 * Adapter over amqplib. It connects on first use and again after a failure, so
 * the API starts and keeps serving requests while the broker is down.
 */
export class RabbitMqPublisher implements EventPublisher {
  private connection?: ChannelModel;
  private channel?: Promise<ConfirmChannel>;
  private readonly returned = new Set<string>();

  constructor(private readonly options: { url: string; exchange: string }) {}

  async publish(message: EventMessage): Promise<void> {
    const channel = await this.openChannel();

    await new Promise<void>((resolve, reject) => {
      channel.publish(
        this.options.exchange,
        message.type,
        Buffer.from(JSON.stringify(message)),
        {
          persistent: true,
          // Ask the broker to hand the message back if no queue would get it.
          mandatory: true,
          contentType: 'application/json',
          messageId: message.eventId,
          type: message.type,
        },
        (error: unknown) =>
          error ? reject(new Error('Broker refused the event', { cause: error })) : resolve(),
      );
    });

    // The broker returns an unroutable message before it confirms it.
    if (this.returned.delete(message.eventId)) {
      throw new UnroutableEventError(message.eventId);
    }
  }

  async close(): Promise<void> {
    const connection = this.connection;
    this.reset();
    await connection?.close().catch(() => undefined);
  }

  private openChannel(): Promise<ConfirmChannel> {
    this.channel ??= this.connect().catch(async (error: unknown) => {
      await this.close();
      throw error;
    });
    return this.channel;
  }

  private async connect(): Promise<ConfirmChannel> {
    const connection = await amqp.connect(this.options.url, { timeout: 5000 });
    this.connection = connection;
    // Without an 'error' listener a dropped connection would kill the process.
    connection.on('error', () => undefined);
    connection.on('close', () => this.reset());

    const channel = await connection.createConfirmChannel();
    channel.on('error', () => undefined);
    channel.on('close', () => this.reset());
    channel.on('return', (message) => {
      this.returned.add(String(message.properties.messageId));
    });
    await channel.assertExchange(this.options.exchange, 'topic', { durable: true });
    return channel;
  }

  private reset(): void {
    this.connection = undefined;
    this.channel = undefined;
  }
}
