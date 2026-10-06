import { LINK_PREFIX, decodeShareLink, encodeShareLink, type Case } from "@poros/engine";

export type HashCase = { kind: "none" } | { kind: "case"; value: Case } | { kind: "error"; message: string };

export function caseFromHash(hash: string): HashCase {
  const fragment = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!fragment.startsWith(LINK_PREFIX)) return { kind: "none" };
  const parsed = decodeShareLink(fragment);
  if (parsed.ok) return { kind: "case", value: parsed.case };
  return { kind: "error", message: parsed.error.message };
}

export function hashFor(c: Case): string {
  return `#${encodeShareLink(c)}`;
}

export function shareUrl(c: Case, location: { origin: string; pathname: string }): string {
  return `${location.origin}${location.pathname}${hashFor(c)}`;
}
