/**
 * Errors the business can produce. They carry no HTTP knowledge: the HTTP layer
 * decides which status each family maps to.
 */
export abstract class DomainError extends Error {
  readonly code: string = 'domain_error';

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends DomainError {
  override readonly code: string = 'validation_error';
}

export class UnauthorizedError extends DomainError {
  override readonly code: string = 'unauthorized';
}

export class NotFoundError extends DomainError {
  override readonly code: string = 'not_found';
}

export class ConflictError extends DomainError {
  override readonly code: string = 'conflict';
}

export class ServiceUnavailableError extends DomainError {
  override readonly code: string = 'service_unavailable';
}
