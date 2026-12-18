/**
 * Text parsers for the Apple property-list family. They read the XML form of
 * Info.plist, the old-style `"key" = "value";` form of InfoPlist.strings and the
 * JSON form of *.xcstrings. Nothing here runs plutil or touches the disk.
 */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeXml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export const isBinaryPlist = (text: string): boolean => text.startsWith('bplist');

export interface PlistString {
  value: string;
  /** 1-based line of the `<key>` element. */
  line: number;
}

const lineIndex = (text: string, index: number) => text.slice(0, index).split('\n').length;

/** The `<string>` value of a top-level key, or undefined when the key is absent or not a string. */
export function plistString(text: string, key: string): PlistString | undefined {
  const m = new RegExp(`<key>${key}</key>\\s*(?:<string>([\\s\\S]*?)</string>|<string\\s*/>)`).exec(text);
  if (!m) return undefined;
  return { value: decodeXml(m[1] ?? ''), line: lineIndex(text, m.index) };
}

/** Every key whose name ends in `UsageDescription`, with its string value ('' when empty or not a string). */
export function plistUsageKeys(text: string): Array<{ key: string } & PlistString> {
  const out: Array<{ key: string } & PlistString> = [];
  for (const m of text.matchAll(/<key>(\w*UsageDescription)<\/key>/g)) {
    const after = text.slice((m.index ?? 0) + m[0].length);
    const v = /^\s*(?:<string>([\s\S]*?)<\/string>|<string\s*\/>)/.exec(after);
    out.push({ key: m[1]!, value: decodeXml(v?.[1] ?? ''), line: lineIndex(text, m.index ?? 0) });
  }
  return out;
}

/** The `<string>` items of a top-level array key. */
export function plistStringArray(text: string, key: string): string[] {
  const m = new RegExp(`<key>${key}</key>\\s*<array>([\\s\\S]*?)</array>`).exec(text);
  if (!m) return [];
  return [...m[1]!.matchAll(/<string>([\s\S]*?)<\/string>/g)].map((x) => decodeXml(x[1]!).trim()).filter(Boolean);
}

const STRINGS_TOKEN = /\s+|\/\*[\s\S]*?\*\/|\/\/[^\n]*|(?:"((?:\\.|[^"\\])*)"|([\w.$-]+))\s*=\s*"((?:\\.|[^"\\])*)"\s*;/y;

/**
 * Keys of an InfoPlist.strings file, or null when the file is not valid
 * `"key" = "value";` syntax. UTF-16 files read as UTF-8 contain NUL bytes; they are removed.
 */
export function parseStringsKeys(raw: string): Set<string> | null {
  const text = raw.replace(/\u0000/g, '').replace(/^\uFEFF/, '').replace(/^\uFFFD+/, '');
  const keys = new Set<string>();
  let pos = 0;
  STRINGS_TOKEN.lastIndex = 0;
  while (pos < text.length) {
    STRINGS_TOKEN.lastIndex = pos;
    const m = STRINGS_TOKEN.exec(text);
    if (!m) return null;
    const key = m[1] ?? m[2];
    if (key !== undefined) keys.add(key.replace(/\\(.)/g, '$1'));
    pos = STRINGS_TOKEN.lastIndex;
  }
  return keys;
}

export interface XcStrings {
  sourceLanguage?: string;
  strings?: Record<string, { localizations?: Record<string, { stringUnit?: { value?: string } }> }>;
}

export function parseXcStrings(text: string): XcStrings | null {
  try {
    const j = JSON.parse(text) as XcStrings;
    return j && typeof j === 'object' ? j : null;
  } catch {
    return null;
  }
}
