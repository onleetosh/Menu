/** An expected failure with the HTTP status (and extra JSON fields) the route should return. */
export class ServiceError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
