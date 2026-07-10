import type { RunnerEvent } from '@demobench/shared';

/**
 * Encodes a runner event as a Server-Sent Event frame.
 *
 * Streamed model output routinely contains newlines, and a raw newline inside an
 * SSE `data:` line terminates the frame early. JSON-encoding the whole event
 * escapes them, so the payload survives intact.
 */
export function encodeSSE(event: RunnerEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

/**
 * Bridges the runner's push-based `onEvent` callback to a pull-based
 * `ReadableStream` for a Next.js route handler.
 *
 * Events are buffered when no reader is pending, so a fast model streaming
 * ahead of a slow client never drops tokens.
 */
export function createRunnerStream(
  run: (emit: (event: RunnerEvent) => void) => Promise<void>,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const emit = (event: RunnerEvent) => {
        if (closed) return;
        controller.enqueue(encoder.encode(encodeSSE(event)));
      };

      try {
        await run(emit);
      } catch (error) {
        if (!closed) {
          const message = error instanceof Error ? error.message : 'Run failed.';
          controller.enqueue(
            encoder.encode(`event: error\ndata: ${JSON.stringify({ message })}\n\n`),
          );
        }
      } finally {
        closed = true;
        controller.close();
      }
    },
  });
}

/** Headers required for an SSE response to stream rather than buffer. */
export const SSE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  // Disables proxy buffering on nginx, which otherwise holds the stream.
  'X-Accel-Buffering': 'no',
};

/** Parses an SSE frame back into a typed event. Used by the admin client. */
export function decodeSSE(data: string): RunnerEvent | null {
  try {
    return JSON.parse(data) as RunnerEvent;
  } catch {
    return null;
  }
}
