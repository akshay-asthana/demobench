import { NoHtmlInResponseError } from '@demobench/shared';

/**
 * Pulls the single HTML artifact out of a model's raw completion.
 *
 * Models are instructed to return only an HTML document, and most comply. The
 * rest do one of four things, handled in order of confidence:
 *
 *   1. Wrap the document in a ```html fenced code block.
 *   2. Return a full document preceded or followed by prose.
 *   3. Return an <html> document with no doctype.
 *   4. Return a bare fragment (a <div>, a <canvas>, some <style>).
 *
 * A model that produces none of these has failed the benchmark, and that is a
 * result worth recording — hence a typed throw rather than a silent empty string.
 */

const FENCED_BLOCK = /```(?:html|HTML)?\s*\n([\s\S]*?)```/;
const FULL_DOCUMENT = /<!DOCTYPE\s+html[\s\S]*?<\/html\s*>/i;
const HTML_ELEMENT = /<html[\s\S]*?<\/html\s*>/i;
const LOOKS_LIKE_MARKUP = /<(?:div|canvas|svg|style|script|body|main|section|h1|p|button)[\s>]/i;

export interface ExtractionResult {
  html: string;
  /** How the document was recovered, for surfacing "this model needed cleanup". */
  strategy: 'fenced' | 'document' | 'html-element' | 'wrapped-fragment';
  /** True when the model emitted prose alongside the artifact. */
  hadExtraneousText: boolean;
}

export function extractHtml(completion: string): ExtractionResult {
  const source = completion.trim();
  if (!source) throw new NoHtmlInResponseError('(empty response)');

  const fenced = FENCED_BLOCK.exec(source);
  if (fenced?.[1]) {
    const inner = fenced[1].trim();
    const document = FULL_DOCUMENT.exec(inner) ?? HTML_ELEMENT.exec(inner);
    return {
      html: document ? document[0] : wrapFragment(inner),
      strategy: 'fenced',
      hadExtraneousText: source.length > fenced[0].length + 8,
    };
  }

  const document = FULL_DOCUMENT.exec(source);
  if (document) {
    return {
      html: document[0],
      strategy: 'document',
      hadExtraneousText: document[0].length < source.length - 8,
    };
  }

  const htmlElement = HTML_ELEMENT.exec(source);
  if (htmlElement) {
    return {
      html: htmlElement[0],
      strategy: 'html-element',
      hadExtraneousText: htmlElement[0].length < source.length - 8,
    };
  }

  if (LOOKS_LIKE_MARKUP.test(source)) {
    return { html: wrapFragment(source), strategy: 'wrapped-fragment', hadExtraneousText: false };
  }

  throw new NoHtmlInResponseError(source.slice(0, 200));
}

/** Non-throwing variant, for rendering paths that must not crash. */
export function tryExtractHtml(completion: string): ExtractionResult | null {
  try {
    return extractHtml(completion);
  } catch {
    return null;
  }
}

function wrapFragment(fragment: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DemoBench Artifact</title>
</head>
<body>
${fragment}
</body>
</html>`;
}

/* -------------------------------------------------------------------------- */
/*                                  Analysis                                   */
/* -------------------------------------------------------------------------- */

/**
 * Facts about an artifact, shown on the Stats tab. Regex-based on purpose: this
 * runs on the server for every result and must not need a DOM.
 */
export interface ArtifactStats {
  bytes: number;
  lines: number;
  scriptTags: number;
  styleTags: number;
  /** External resources, which the artifact contract forbids. */
  externalReferences: string[];
  usesCanvas: boolean;
  usesSvg: boolean;
}

const EXTERNAL_URL = /(?:src|href)\s*=\s*["'](https?:\/\/[^"']+)["']/gi;

export function analyseArtifact(html: string): ArtifactStats {
  const externalReferences: string[] = [];
  for (const match of html.matchAll(EXTERNAL_URL)) {
    if (match[1]) externalReferences.push(match[1]);
  }

  return {
    bytes: new TextEncoder().encode(html).length,
    lines: html.split('\n').length,
    scriptTags: (html.match(/<script[\s>]/gi) ?? []).length,
    styleTags: (html.match(/<style[\s>]/gi) ?? []).length,
    externalReferences: [...new Set(externalReferences)],
    usesCanvas: /<canvas[\s>]/i.test(html),
    usesSvg: /<svg[\s>]/i.test(html),
  };
}
