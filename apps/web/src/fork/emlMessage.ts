// Fork-only: reads a saved email (.eml, RFC 5322 + MIME) so the file preview can show the message.

export const isEmlPreviewFile = (path: string): boolean => /\.eml$/i.test(path);

export interface EmlAttachment {
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
}

export interface EmlMessage {
  readonly headers: {
    readonly from: string;
    readonly to: string;
    readonly cc: string;
    readonly date: string;
    readonly subject: string;
  };
  readonly body: { readonly kind: "html" | "text"; readonly content: string } | null;
  readonly attachments: readonly EmlAttachment[];
}

interface MimePart {
  readonly headers: ReadonlyMap<string, string>;
  readonly type: string;
  readonly params: ReadonlyMap<string, string>;
  readonly body: string;
  readonly children: readonly MimePart[];
}

const MAX_DEPTH = 8;

export function parseEml(source: string): EmlMessage {
  const root = parsePart(source, 0);
  const header = (name: string) => decodeEncodedWords(root.headers.get(name) ?? "");
  const leaves: MimePart[] = [];
  collectLeaves(root, leaves);
  const bodyPart = pickBody(root);
  const inline = new Map<string, string>();
  const attachments: EmlAttachment[] = [];
  for (const part of leaves) {
    if (part === bodyPart) continue;
    const contentId = part.headers.get("content-id")?.trim().replace(/^<|>$/g, "");
    const disposition = parseHeaderValue(part.headers.get("content-disposition") ?? "");
    const name = partFileName(part, disposition.params);
    const bytes = decodeTransfer(part);
    if (contentId && part.type.startsWith("image/") && disposition.value !== "attachment") {
      inline.set(contentId, `data:${part.type};base64,${bytesToBase64(bytes)}`);
      continue;
    }
    if (name || disposition.value === "attachment" || !part.type.startsWith("text/")) {
      attachments.push({ name: name || part.type, mimeType: part.type, size: bytes.length });
    }
  }
  let body: EmlMessage["body"] = null;
  if (bodyPart) {
    const text = decodeText(decodeTransfer(bodyPart), bodyPart.params.get("charset"));
    body =
      bodyPart.type === "text/html"
        ? {
            kind: "html",
            content: text.replace(
              /(["'(])cid:([^"')\s]+)/gi,
              (match, quote: string, id: string) => {
                const data = inline.get(safeDecodeUri(id));
                return data ? `${quote}${data}` : match;
              },
            ),
          }
        : { kind: "text", content: text };
  }
  return {
    headers: {
      from: header("from"),
      to: header("to"),
      cc: header("cc"),
      date: header("date"),
      subject: header("subject"),
    },
    body,
    attachments,
  };
}

function parsePart(source: string, depth: number): MimePart {
  const split = /\r?\n\r?\n/.exec(source);
  const headerText = split ? source.slice(0, split.index) : source;
  const body = split ? source.slice(split.index + split[0].length) : "";
  const headers = new Map<string, string>();
  for (const line of headerText.replace(/\r?\n(?=[ \t])/g, "").split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const name = line.slice(0, colon).trim().toLowerCase();
    if (!headers.has(name)) headers.set(name, line.slice(colon + 1).trim());
  }
  const contentType = parseHeaderValue(headers.get("content-type") ?? "text/plain");
  const type = contentType.value || "text/plain";
  const boundary = contentType.params.get("boundary");
  const children =
    type.startsWith("multipart/") && boundary && depth < MAX_DEPTH
      ? splitMultipart(body, boundary).map((part) => parsePart(part, depth + 1))
      : [];
  return { headers, type, params: contentType.params, body, children };
}

function splitMultipart(body: string, boundary: string): string[] {
  const parts: string[] = [];
  const delimiter = `--${boundary}`;
  let current: string[] | null = null;
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trimEnd();
    if (trimmed === `${delimiter}--`) break;
    if (trimmed === delimiter) {
      if (current) parts.push(current.join("\n"));
      current = [];
      continue;
    }
    current?.push(line);
  }
  if (current) parts.push(current.join("\n"));
  return parts;
}

function collectLeaves(part: MimePart, leaves: MimePart[]) {
  if (part.children.length === 0) {
    if (!part.type.startsWith("multipart/")) leaves.push(part);
    return;
  }
  for (const child of part.children) collectLeaves(child, leaves);
}

function isAttachment(part: MimePart): boolean {
  const disposition = parseHeaderValue(part.headers.get("content-disposition") ?? "");
  return disposition.value === "attachment" || partFileName(part, disposition.params) !== "";
}

function pickBody(part: MimePart): MimePart | null {
  if (part.children.length === 0) {
    return (part.type === "text/html" || part.type === "text/plain") && !isAttachment(part)
      ? part
      : null;
  }
  if (part.type === "multipart/alternative") {
    let best: MimePart | null = null;
    for (const child of part.children) {
      const found = pickBody(child);
      if (found && (!best || found.type === "text/html")) best = found;
    }
    return best;
  }
  for (const child of part.children) {
    const found = pickBody(child);
    if (found) return found;
  }
  return null;
}

function parseHeaderValue(raw: string): { value: string; params: Map<string, string> } {
  const params = new Map<string, string>();
  const [first = "", ...rest] = splitOutsideQuotes(raw);
  const extended = new Map<string, string[]>();
  for (const entry of rest) {
    const equals = entry.indexOf("=");
    if (equals <= 0) continue;
    const key = entry.slice(0, equals).trim().toLowerCase();
    let value = entry.slice(equals + 1).trim();
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
      value = value.slice(1, -1).replace(/\\(.)/g, "$1");
    }
    // RFC 2231: name*=charset''value, possibly split as name*0*, name*1*, ...
    const match = /^([^*]+)\*(?:(\d+)\*?)?$/.exec(key);
    if (match?.[1]) {
      const chunks = extended.get(match[1]) ?? [];
      chunks[Number(match[2] ?? 0)] = value;
      extended.set(match[1], chunks);
      continue;
    }
    params.set(key, value);
  }
  for (const [key, chunks] of extended) {
    const joined = chunks.join("");
    const charsetMatch = /^([^']*)'[^']*'(.*)$/.exec(joined);
    params.set(
      key,
      charsetMatch
        ? decodeText(percentBytes(charsetMatch[2] ?? ""), charsetMatch[1])
        : safeDecodeUri(joined),
    );
  }
  return { value: first.trim().toLowerCase(), params };
}

function splitOutsideQuotes(raw: string): string[] {
  const parts: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < raw.length; index++) {
    const char = raw[index];
    if (char === "\\" && quoted) {
      current += char + (raw[index + 1] ?? "");
      index++;
      continue;
    }
    if (char === '"') quoted = !quoted;
    if (char === ";" && !quoted) {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
}

function partFileName(part: MimePart, dispositionParams: ReadonlyMap<string, string>): string {
  return decodeEncodedWords(dispositionParams.get("filename") ?? part.params.get("name") ?? "");
}

function decodeTransfer(part: MimePart): Uint8Array {
  const encoding = part.headers.get("content-transfer-encoding")?.trim().toLowerCase();
  if (encoding === "base64") return base64ToBytes(part.body);
  if (encoding === "quoted-printable") return quotedPrintableBytes(part.body);
  return new TextEncoder().encode(part.body);
}

function quotedPrintableBytes(text: string): Uint8Array {
  const source = text.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  const encoder = new TextEncoder();
  for (let index = 0; index < source.length; index++) {
    const char = source[index] ?? "";
    const hex = char === "=" ? source.slice(index + 1, index + 3) : "";
    if (/^[\da-f]{2}$/i.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else if (char.charCodeAt(0) < 0x80) {
      bytes.push(char.charCodeAt(0));
    } else {
      // The server already decoded 8-bit text; keep it as UTF-8 so the charset step reads it back.
      bytes.push(...encoder.encode(char));
    }
  }
  return Uint8Array.from(bytes);
}

function base64ToBytes(text: string): Uint8Array {
  let clean = text.replace(/[^a-z\d+/]/gi, "");
  if (clean.length % 4 === 1) clean = clean.slice(0, -1);
  try {
    return Uint8Array.from(atob(clean.padEnd(Math.ceil(clean.length / 4) * 4, "=")), (char) =>
      char.charCodeAt(0),
    );
  } catch {
    return new Uint8Array();
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function percentBytes(text: string): Uint8Array {
  const bytes: number[] = [];
  for (let index = 0; index < text.length; index++) {
    const hex = text[index] === "%" ? text.slice(index + 1, index + 3) : "";
    if (/^[\da-f]{2}$/i.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else {
      bytes.push(text.charCodeAt(index) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

function decodeText(bytes: Uint8Array, charset: string | undefined): string {
  const label = charset?.trim().toLowerCase() || "utf-8";
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function decodeEncodedWords(value: string): string {
  return value
    .replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?[^?]+\?[bq]\?[^?]*\?=)/gi, "$1")
    .replace(
      /=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi,
      (_match, charset: string, mode: string, text: string) =>
        decodeText(
          mode.toLowerCase() === "b"
            ? base64ToBytes(text)
            : quotedPrintableBytes(text.replace(/_/g, " ")),
          charset,
        ),
    );
}

function safeDecodeUri(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
