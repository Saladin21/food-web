/**
 * Application error types for clean error handling.
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly exposeMessage: string;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.exposeMessage = message; // Safe to expose to client
  }
}

export class FdcApiError extends AppError {
  constructor(message: string, statusCode = 502) {
    super(statusCode, `Nutrition data lookup failed. ${message}`);
    this.name = "FdcApiError";
  }
}

export class MimoApiError extends AppError {
  constructor(message: string, statusCode = 502) {
    super(statusCode, `AI analysis failed. ${message}`);
    this.name = "MimoApiError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, message);
    this.name = "ValidationError";
  }
}

/**
 * Safely extract a client-safe error message.
 * Avoids leaking internal details like API keys or stack traces.
 */
export function sanitizeError(error: unknown): string {
  if (error instanceof AppError) {
    return error.exposeMessage;
  }
  if (error instanceof Error) {
    // Generic fallback — don't leak internal messages in production
    return "An unexpected error occurred. Please try again.";
  }
  return "An unexpected error occurred.";
}
