/**
 * The sandbox policy for rendering untrusted, model-generated HTML.
 *
 * `allow-scripts` is required — the artifacts are interactive by definition, and
 * a Tetris game with scripts disabled is not a benchmark result.
 *
 * `allow-same-origin` is deliberately absent, and must stay absent. Granting
 * both `allow-scripts` and `allow-same-origin` to a frame whose content comes
 * from our own origin lets that content reach out and remove its own sandbox
 * attribute, which defeats the sandbox entirely. Without `allow-same-origin` the
 * frame runs in an opaque origin: no cookies, no localStorage, no access to the
 * parent document.
 */
export const ARTIFACT_SANDBOX = [
  'allow-scripts',
  // Artifacts commonly capture the pointer (games) and open modals (alert/confirm).
  'allow-pointer-lock',
  'allow-modals',
] as const;

export const ARTIFACT_SANDBOX_ATTR = ARTIFACT_SANDBOX.join(' ');

/**
 * A Content-Security-Policy injected into every artifact before rendering.
 *
 * The artifact contract already says "no external resources", but the contract
 * is an instruction to a model, not an enforcement mechanism. A model that
 * ignores it and phones home to a CDN would otherwise leak the fact that a
 * given visitor viewed a given benchmark. This meta tag makes the rule real:
 * inline script and style are permitted, every network destination is not.
 */
const ARTIFACT_CSP =
  "default-src 'none'; " +
  "script-src 'unsafe-inline' 'unsafe-eval'; " +
  "style-src 'unsafe-inline'; " +
  "img-src data: blob:; " +
  "font-src data:; " +
  "media-src data: blob:; " +
  "connect-src 'none'; " +
  "form-action 'none'; " +
  "base-uri 'none'";

const HEAD_OPEN = /<head[^>]*>/i;

/**
 * Injects the CSP as the first child of `<head>`, so it applies to everything
 * that follows. A document with no `<head>` gets one; a document that is not a
 * document at all is returned unchanged and will be wrapped upstream.
 */
export function withArtifactCSP(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${ARTIFACT_CSP}">`;

  const headMatch = HEAD_OPEN.exec(html);
  if (headMatch) {
    const insertAt = headMatch.index + headMatch[0].length;
    return `${html.slice(0, insertAt)}\n${meta}${html.slice(insertAt)}`;
  }

  if (/<html[^>]*>/i.test(html)) {
    return html.replace(/<html([^>]*)>/i, `<html$1>\n<head>${meta}</head>`);
  }

  return `<!DOCTYPE html><html><head>${meta}</head><body>${html}</body></html>`;
}
