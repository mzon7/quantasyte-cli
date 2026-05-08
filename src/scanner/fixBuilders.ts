// Substitution-style fix builders shared by multiple rules. Each builder
// is intentionally conservative — it returns null when the line shape
// isn't one we can rewrite safely. Anything that needs context beyond
// the matched line (variable trace, multi-line config blocks) is left
// for the AST phase.

import type { Rule } from "./types.js";

/**
 * Standard unified-diff for a single-line replacement. Format matches
 * what `git apply` accepts.
 */
export function makeDiff(
  filePath: string,
  lineNumber: number,
  before: string,
  after: string
): string {
  return [
    `--- a/${filePath}`,
    `+++ b/${filePath}`,
    `@@ -${lineNumber},1 +${lineNumber},1 @@`,
    `-${before}`,
    `+${after}`,
    "",
  ].join("\n");
}

/**
 * Replace `'oldAlgo'` / `"oldAlgo"` (inside string literals) with
 * `'newAlgo'`. Case-insensitive on the algorithm name; preserves the
 * surrounding quote style on each occurrence.
 */
export function buildStringLiteralSwap(
  oldAlgos: string[],
  newAlgo: string,
  description: string
): NonNullable<Rule["buildFix"]> {
  const altList = oldAlgos.map(escapeForRegex).join("|");
  const re = new RegExp(`(['"\`])(?:${altList})\\1`, "gi");

  return ({ line, filePath, lineNumber }) => {
    if (!re.test(line)) return null;
    re.lastIndex = 0;
    const after = line.replace(re, (_m, q: string) => `${q}${newAlgo}${q}`);
    if (after === line) return null;
    return {
      description,
      before: line,
      after,
      unifiedDiff: makeDiff(filePath, lineNumber, line, after),
    };
  };
}

/**
 * Replace any of `oldTokens` (literal, case-sensitive) with `newToken`.
 * Use for language constants like `OPENSSL_ALGO_SHA1` and `TLSv1.0`
 * where the token IS the entire literal we want to swap.
 */
export function buildTokenSwap(
  oldTokens: string[],
  newToken: string,
  description: string
): NonNullable<Rule["buildFix"]> {
  const re = new RegExp(`\\b(?:${oldTokens.map(escapeForRegex).join("|")})\\b`, "g");

  return ({ line, filePath, lineNumber }) => {
    if (!re.test(line)) return null;
    re.lastIndex = 0;
    const after = line.replace(re, newToken);
    if (after === line) return null;
    return {
      description,
      before: line,
      after,
      unifiedDiff: makeDiff(filePath, lineNumber, line, after),
    };
  };
}

/**
 * Replace a hardcoded credential value with a `process.env.VAR`
 * reference. Detects:
 *   API_KEY = "abc123…"
 *   api_key: "abc123…"
 *   AWS_ACCESS_KEY_ID=AKIA...
 * The replacement preserves the assignment shape and quote style.
 */
export function buildSecretToEnv(
  envVarName: string,
  description: string
): NonNullable<Rule["buildFix"]> {
  // Match a typical key = "value" / key: "value" / KEY=value (env file)
  // shape. Conservative — bails on multi-line assignments, template
  // literals, function calls, etc.
  const assignmentRe =
    /^(\s*[A-Za-z_][\w-]*\s*[:=]\s*)(["'`])(?:[^"'`\\]|\\.)+\2(\s*[,;]?)\s*$/;
  const envFileRe = /^(\s*[A-Z][A-Z0-9_]*\s*=\s*)(\S+)\s*$/;

  return ({ line, filePath, lineNumber }) => {
    let after: string | null = null;

    const m1 = assignmentRe.exec(line);
    if (m1) {
      const prefix = m1[1];
      const quote = m1[2];
      const trailer = m1[3] ?? "";
      // For JS/TS-style: prefer `process.env.X` (unquoted, no quote).
      // We can't tell the language here, so emit a comment alongside
      // when we strip quotes — keeps the line valid in YAML / .env too.
      if (/[:]/.test(prefix)) {
        // YAML-ish "key: value" — keep quoted env reference template
        after = `${prefix}${quote}\${${envVarName}}${quote}${trailer}`;
      } else {
        after = `${prefix}process.env.${envVarName}${trailer}`;
      }
    } else {
      const m2 = envFileRe.exec(line);
      if (m2) {
        // .env-style file: keep the same shape but blank the value, with
        // a comment indicating where the real value should live.
        after = `${m2[1]}# set in your secret manager / deployment env`;
      }
    }

    if (!after || after === line) return null;
    return {
      description,
      before: line,
      after,
      unifiedDiff: makeDiff(filePath, lineNumber, line, after),
    };
  };
}

function escapeForRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
