import { API_URL } from './api-client';

/** Examples for the docs. Safe to load in the browser: the OpenAPI document isn't. */

export const DOCS_API_URL = `${API_URL}/v1`;

export const LANGUAGES = [
  { id: 'curl', label: 'cURL' },
  { id: 'js', label: 'JavaScript' },
] as const;
export type Language = (typeof LANGUAGES)[number]['id'];
export type Snippet = Record<Language, string>;

export interface ExampleRequest {
  method: string;
  /** With real-looking ids filled in. */
  path: string;
  /** Which key it needs. A secret key also works where a publishable one does. */
  keyType: 'publishable' | 'secret';
  idempotencyKey?: string;
  body?: unknown;
}

const KEY_NAMES = {
  publishable: 'NIMBUS_PUBLISHABLE_KEY',
  secret: 'NIMBUS_SECRET_KEY',
} as const;

export const toJson = (value: unknown) => JSON.stringify(value, null, 2);

const indent = (text: string, by: string) => text.replaceAll('\n', `\n${by}`);

/** JSON as a JavaScript object: no quotes round the names that don't need them. */
const toObject = (value: unknown) =>
  toJson(value)
    .replace(/^(\s*)"([A-Za-z_]\w*)":/gm, '$1$2:')
    .replace(/"/g, "'");

export const requestSnippet = ({
  method,
  path,
  keyType,
  idempotencyKey,
  body,
}: ExampleRequest): Snippet => {
  const url = `${DOCS_API_URL}${path}`;
  const key = KEY_NAMES[keyType];

  const curl = [
    `curl ${method === 'GET' ? '' : `-X ${method} `}"${url}"`,
    `-H "Authorization: Bearer $${key}"`,
    ...(idempotencyKey ? [`-H "Idempotency-Key: ${idempotencyKey}"`] : []),
    ...(body
      ? [`-H "Content-Type: application/json"`, `-d '${toJson(body)}'`]
      : []),
  ].join(' \\\n  ');

  const headers = [
    `Authorization: \`Bearer \${${keyType === 'secret' ? `process.env.${key}` : key}}\`,`,
    ...(idempotencyKey ? [`'Idempotency-Key': '${idempotencyKey}',`] : []),
    ...(body ? [`'Content-Type': 'application/json',`] : []),
  ].join('\n    ');
  const js = `const response = await fetch(
  '${url}',
  {${method === 'GET' ? '' : `\n    method: '${method}',`}
    headers: {
      ${indent(headers, '  ')}
    },${body ? `\n    body: JSON.stringify(${indent(toObject(body), '    ')}),` : ''}
  },
);
const { data } = await response.json();`;

  return { curl, js };
};

/** Checks `Nimbus-Signature` on Node. Tested against the way the API signs. */
export const VERIFY_SNIPPET = `import { createHmac, timingSafeEqual } from 'node:crypto';

// rawBody is the request's text, before any JSON parsing.
export function isFromNimbus(rawBody, header, secret) {
  const { t, v1 = '' } = Object.fromEntries(
    header.split(',').map((part) => part.split('=')),
  );
  const expected = createHmac('sha256', secret)
    .update(\`\${t}.\${rawBody}\`)
    .digest('hex');
  const isRecent = Math.abs(Date.now() / 1000 - t) < 5 * 60;

  return (
    isRecent &&
    v1.length === expected.length &&
    timingSafeEqual(Buffer.from(v1), Buffer.from(expected))
  );
}`;

export type TokenKind = 'name' | 'text' | 'value' | 'comment';

const TOKENS =
  /(?<comment>(?:^|(?<=\s))\/\/[^\n]*)|(?<name>"[^"\n]*"(?=:))|(?<text>"[^"]*"|'[^']*'|`[^`]*`)|(?<value>\b(?:true|false|null|\d+)\b)/gm;

/** Splits code into coloured and plain parts. */
export const tokenize = (
  code: string,
): { text: string; kind?: TokenKind }[] => {
  const parts: { text: string; kind?: TokenKind }[] = [];
  let end = 0;
  for (const match of code.matchAll(TOKENS)) {
    if (match.index > end) parts.push({ text: code.slice(end, match.index) });
    const [kind] = Object.entries(match.groups!).find(([, found]) => found)!;
    parts.push({ text: match[0], kind: kind as TokenKind });
    end = match.index + match[0].length;
  }
  if (end < code.length) parts.push({ text: code.slice(end) });
  return parts;
};
