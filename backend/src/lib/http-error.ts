/**
 * An error with an HTTP status, thrown by services and routes. The error middleware sends it as
 * `{ success: false, code, message }`: never put internal details in the message.
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}
