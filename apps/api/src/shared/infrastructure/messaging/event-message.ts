import type { TaskEventData, TaskEventType } from '../../../tasks/domain/task-events.js';

export const EVENT_SCHEMA_VERSION = 1;

/** What travels through the broker. Contract: contracts/events/task-event.schema.json */
export interface EventMessage {
  eventId: string;
  type: TaskEventType;
  schemaVersion: number;
  occurredAt: string;
  data: TaskEventData;
}

export interface EventPublisher {
  /** Resolves only once the broker has taken responsibility for the message. */
  publish(message: EventMessage): Promise<void>;
}
