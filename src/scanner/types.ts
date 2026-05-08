// Public types exported by the scanner. Kept in one small file so callers
// can import { type Finding, type ScanResult } without pulling in detection
// logic or rule definitions.

export type Severity = "low" | "medium" | "high" | "critical";
export type Confidence = "low" | "medium" | "high";

export type Category =
  | "quantum_vulnerable_crypto"
  | "weak_crypto"
  | "hardcoded_secret";

export type FixSuggestion = {
  description: string;
  // The original line + patched line, preserved so the UI can render
  // a side-by-side diff without re-parsing.
  before: string;
  after: string;
  // Standard unified-diff format — what `git apply` consumes.
  unifiedDiff: string;
};

export type Finding = {
  id: string;
  severity: Severity;
  category: Category;
  subType: string;
  title: string;
  description: string;
  filePath: string;
  lineNumber: number;
  codeSnippet: string;
  recommendation: string;
  confidence: Confidence;
  // Plain-English explanation of the issue, written for mixed
  // audiences. Populated from explanationTemplates.ts when a curated
  // template is available for this subType (or its alias).
  explanation?: string;
  // Business-impact framing — the "why a non-engineer should care"
  // version. Same source as `explanation`.
  businessImpact?: string;
  // Present only for findings whose rule has a safe substitution fix.
  // Omitted entirely when fix is advisory-only (e.g. RSA / ECDSA
  // migrations, embedded private keys).
  fix?: FixSuggestion;
  // Populated by services/tiering — drives the Fix Now / Next Up /
  // Background sectioning in the UI. Not present in the raw scanner
  // output — added in the report controller.
  tier?: "fix_now" | "next_up" | "background";
};

export type ScanSummary = {
  totalFindings: number;
  byCategory: Record<string, number>;
  bySeverity: Record<string, number>;
  bySubType: Record<string, number>;
};

export type ScanResult = {
  totalFilesScanned: number;
  findings: Finding[];
  summary: ScanSummary;
};

// A Rule is a single detection pattern. The engine iterates every rule
// against every line of every text file, so the rule set must stay cheap
// and easy to extend — just push another entry to the list.
export type Rule = {
  id: string;
  category: Category;
  subType: string;
  pattern: RegExp;
  title: string;
  description: string;
  recommendation: string;
  severity: Severity;
  confidence: Confidence;
  // Optional: produces a substitution-style fix when the matched line
  // is a known-safe shape (a quoted-string literal, a config constant,
  // an env-var-style assignment). Returns null if the line isn't a
  // shape we can confidently rewrite.
  buildFix?: (input: {
    line: string;
    filePath: string;
    lineNumber: number;
    match: RegExpExecArray;
  }) => FixSuggestion | null;
};

export type ScanOptions = {
  // Files larger than this are skipped (bytes). Generated code, minified
  // bundles, and lockfiles dominate repo size but rarely produce useful
  // findings. Default: 5 MB.
  maxFileSizeBytes?: number;
  // Optional callback for diagnostics; the engine never throws to the caller.
  onWarning?: (message: string) => void;
};
