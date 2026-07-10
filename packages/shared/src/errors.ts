/**
 * A typed error hierarchy so the UI can branch on *why* something failed
 * without string-matching messages.
 */

export type DemoBenchErrorCode =
  | 'PROVIDER_NOT_CONFIGURED'
  | 'PROVIDER_REQUEST_FAILED'
  | 'PROVIDER_RATE_LIMITED'
  | 'PROVIDER_TIMEOUT'
  | 'NO_HTML_IN_RESPONSE'
  | 'UNKNOWN_MODEL'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'INTERNAL';

export class DemoBenchError extends Error {
  readonly code: DemoBenchErrorCode;
  /** Safe to render to an end user. */
  readonly userMessage: string;
  override readonly cause?: unknown;

  constructor(
    code: DemoBenchErrorCode,
    message: string,
    options?: { userMessage?: string; cause?: unknown },
  ) {
    super(message);
    this.name = 'DemoBenchError';
    this.code = code;
    this.userMessage = options?.userMessage ?? message;
    this.cause = options?.cause;
  }
}

/** Thrown when a provider is selected but its API key is absent. */
export class ProviderNotConfiguredError extends DemoBenchError {
  readonly provider: string;

  constructor(provider: string, envVar: string) {
    super(
      'PROVIDER_NOT_CONFIGURED',
      `Provider "${provider}" has no API key (expected ${envVar}).`,
      {
        userMessage: `${provider} is not configured. Add ${envVar} to your environment and reload.`,
      },
    );
    this.name = 'ProviderNotConfiguredError';
    this.provider = provider;
  }
}

export class ProviderRequestError extends DemoBenchError {
  readonly provider: string;
  readonly status: number | undefined;

  constructor(provider: string, status: number | undefined, detail: string, cause?: unknown) {
    const rateLimited = status === 429;
    const timedOut = status === 408 || status === 504;
    super(
      rateLimited
        ? 'PROVIDER_RATE_LIMITED'
        : timedOut
          ? 'PROVIDER_TIMEOUT'
          : 'PROVIDER_REQUEST_FAILED',
      `[${provider}${status ? ` ${status}` : ''}] ${detail}`,
      {
        userMessage: rateLimited
          ? `${provider} rate-limited the request. Try again shortly.`
          : timedOut
            ? `${provider} timed out.`
            : `${provider} rejected the request: ${detail}`,
        cause,
      },
    );
    this.name = 'ProviderRequestError';
    this.provider = provider;
    this.status = status;
  }
}

/** The model answered, but the answer contained no usable HTML document. */
export class NoHtmlInResponseError extends DemoBenchError {
  constructor(preview: string) {
    super('NO_HTML_IN_RESPONSE', `Response contained no HTML document. Preview: ${preview}`, {
      userMessage: 'The model responded, but did not return a valid HTML document.',
    });
    this.name = 'NoHtmlInResponseError';
  }
}

export class UnknownModelError extends DemoBenchError {
  constructor(provider: string, modelId: string) {
    super('UNKNOWN_MODEL', `Model "${modelId}" is not registered for provider "${provider}".`, {
      userMessage: `Unknown model: ${modelId}`,
    });
    this.name = 'UnknownModelError';
  }
}

export const unauthorized = (msg = 'You must be signed in.') =>
  new DemoBenchError('UNAUTHORIZED', msg);
export const forbidden = (msg = 'You do not have permission to do that.') =>
  new DemoBenchError('FORBIDDEN', msg);
export const notFound = (what = 'Resource') =>
  new DemoBenchError('NOT_FOUND', `${what} not found.`);
export const conflict = (msg: string) => new DemoBenchError('CONFLICT', msg);

export function isDemoBenchError(error: unknown): error is DemoBenchError {
  return error instanceof DemoBenchError;
}

/** Never leak an internal message to a client. */
export function toUserMessage(error: unknown): string {
  if (isDemoBenchError(error)) return error.userMessage;
  return 'Something went wrong. Please try again.';
}

/** Result type for server actions, so callers branch instead of try/catch. */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: DemoBenchErrorCode };

export function actionOk<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function actionErr(error: unknown): ActionResult<never> {
  if (isDemoBenchError(error)) {
    return { ok: false, error: error.userMessage, code: error.code };
  }
  return { ok: false, error: toUserMessage(error), code: 'INTERNAL' };
}
