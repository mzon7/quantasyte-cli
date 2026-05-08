// Per-line detection: runs every rule against a single line and returns
// zero or more findings. Kept separate from the file-level orchestrator
// so the same logic can later be reused on e.g. GitHub PR diffs.

import { createHash } from "node:crypto";
import { RULES } from "./rules.js";
import type { Finding, Rule } from "./types.js";

const MAX_SNIPPET_LEN = 240;

/**
 * Deterministic ID so repeat scans of the same code produce the same
 * finding ID — useful for diffing scans over time.
 */
function findingId(filePath: string, lineNumber: number, rule: Rule): string {
  const digest = createHash("sha256")
    .update(`${filePath}:${lineNumber}:${rule.id}`)
    .digest("hex")
    .slice(0, 20);
  return `fnd_${digest}`;
}

function trimSnippet(line: string): string {
  const t = line.trim();
  return t.length > MAX_SNIPPET_LEN ? t.slice(0, MAX_SNIPPET_LEN) + "…" : t;
}

/**
 * Run every rule against `line`. Because rules are ordered from more
 * specific to less specific (e.g. 3DES before DES), we suppress a later
 * rule's match if its span overlaps a span already claimed on this line.
 */
export function detectInLine(
  line: string,
  filePath: string,
  lineNumber: number
): Finding[] {
  const findings: Finding[] = [];
  const claimed: Array<[number, number]> = []; // [start, end) intervals

  for (const rule of RULES) {
    // Use a cloned regex so lastIndex state doesn't leak across calls.
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    const m = re.exec(line);
    if (!m) continue;

    const start = m.index;
    const end = start + m[0].length;
    if (claimed.some(([a, b]) => start < b && end > a)) continue;
    claimed.push([start, end]);

    // Substitution-style fix builders bail when the line shape isn't
    // safe to rewrite — `fix` stays undefined for advisory-only findings
    // (RSA migration, embedded private key, etc.).
    const fix =
      rule.buildFix?.({ line, filePath, lineNumber, match: m }) ?? undefined;

    findings.push({
      id: findingId(filePath, lineNumber, rule),
      severity: rule.severity,
      category: rule.category,
      subType: rule.subType,
      title: rule.title,
      description: rule.description,
      filePath,
      lineNumber,
      codeSnippet: trimSnippet(line),
      recommendation: rule.recommendation,
      confidence: rule.confidence,
      ...(fix ? { fix } : {}),
    });
  }

  return findings;
}
