/** A failure with a message that is safe to show to the user. */
export class JobError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  constructor(code: string, message: string, options: { retryable?: boolean; cause?: unknown } = {}) {
    super(message, { cause: options.cause });
    this.name = "JobError";
    this.code = code;
    this.retryable = options.retryable ?? false;
  }
}

/** The job now belongs to another worker, or was deleted. Stop without reporting anything. */
export class LeaseLostError extends Error {
  constructor() {
    super("lease_lost");
    this.name = "LeaseLostError";
  }
}
