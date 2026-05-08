// File-level orchestrator. For each candidate file:
//   - stat for size check
//   - sniff for binary content
//   - stream line-by-line (so a 100 MB file doesn't land in RAM)
//   - run detectors on each line
// Then build the summary across all findings.

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createInterface } from "node:readline";
import { detectInLine } from "./detect.js";
import { fallbackTemplate, templateFor } from "./explanationTemplates.js";
import { isBinaryByContent, walkFiles } from "./walk.js";
import type {
  Finding,
  ScanOptions,
  ScanResult,
  ScanSummary,
} from "./types.js";

const DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

async function scanFile(
  path: string,
  warn: (m: string) => void
): Promise<Finding[]> {
  const stream = createReadStream(path, { encoding: "utf8" });
  const rl = createInterface({ input: stream, crlfDelay: Infinity });

  const findings: Finding[] = [];
  let lineNumber = 0;

  try {
    for await (const line of rl) {
      lineNumber++;
      const matches = detectInLine(line, path, lineNumber);
      if (matches.length) findings.push(...matches);
    }
  } catch (err) {
    warn(`failed reading ${path}: ${(err as Error).message}`);
  }

  return findings;
}

function buildSummary(findings: Finding[]): ScanSummary {
  const byCategory: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};
  const bySubType: Record<string, number> = {};

  for (const f of findings) {
    byCategory[f.category] = (byCategory[f.category] ?? 0) + 1;
    bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
    bySubType[f.subType] = (bySubType[f.subType] ?? 0) + 1;
  }

  return {
    totalFindings: findings.length,
    byCategory,
    bySeverity,
    bySubType,
  };
}

/**
 * Scan every file under `root`, returning findings + a summary.
 * Never throws: individual file failures are reported via the optional
 * `onWarning` callback and scanning continues.
 */
export async function scanDirectory(
  root: string,
  options: ScanOptions = {}
): Promise<ScanResult> {
  const maxBytes = options.maxFileSizeBytes ?? DEFAULT_MAX_FILE_SIZE;
  const warn = options.onWarning ?? (() => {});

  const findings: Finding[] = [];
  let totalFilesScanned = 0;

  for await (const path of walkFiles(root)) {
    try {
      const s = await stat(path);
      if (!s.isFile()) continue;
      if (s.size > maxBytes) {
        warn(`skipping ${path}: ${s.size} bytes exceeds limit`);
        continue;
      }
      if (s.size > 0 && (await isBinaryByContent(path))) {
        continue;
      }

      const fileFindings = await scanFile(path, warn);
      findings.push(...fileFindings);
      totalFilesScanned++;
    } catch (err) {
      warn(`error on ${path}: ${(err as Error).message}`);
    }
  }

  const enriched = findings.map(enrichFinding);

  return {
    totalFilesScanned,
    findings: enriched,
    summary: buildSummary(enriched),
  };
}

// Add plain-English explanation + business impact to a finding.
// Curated templates override the rule's terse recommendation; if no
// curated template exists, the category-aware fallback supplies the
// explanation/business-impact text and the rule's own recommendation
// stays.
function enrichFinding(f: Finding): Finding {
  const template = templateFor(f.subType);
  if (template) {
    return {
      ...f,
      explanation: template.explanation,
      businessImpact: template.businessImpact,
      recommendation: template.recommendation,
    };
  }
  const fb = fallbackTemplate(f.category, f.subType);
  return {
    ...f,
    explanation: fb.explanation,
    businessImpact: fb.businessImpact,
  };
}
