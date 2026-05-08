// Public entry point for the scanner module.

export { scanDirectory } from "./engine.js";
export { RULES } from "./rules.js";
export type {
  Category,
  Confidence,
  Finding,
  FixSuggestion,
  Rule,
  ScanOptions,
  ScanResult,
  ScanSummary,
  Severity,
} from "./types.js";
