// Single source of truth for turning a finding's absolute filePath into
// a stable repo-relative path. Used by:
//   - the report endpoint (so the UI shows clean paths)
//   - the diff service (so the same line across commits compares equal)
//   - the suppression service (so a "won't fix" survives re-scans)
//
// Two layers are stripped:
//   1. The scan's own extraction directory prefix (different per scan)
//   2. The first segment INSIDE that prefix (zip / GitHub zipball root,
//      e.g. owner-repo-<sha>/, that changes per commit)

export function normalizeRepoPath(
  filePath: string,
  extractedPath: string | null
): string {
  let rel = filePath;
  if (extractedPath && rel.startsWith(extractedPath)) {
    rel = rel.slice(extractedPath.length);
    if (rel.startsWith("/")) rel = rel.slice(1);
  }
  const slash = rel.indexOf("/");
  return slash === -1 ? rel : rel.slice(slash + 1);
}

/** Stable identifier for a finding across scans. */
export function findingKey(input: {
  filePath: string;
  lineNumber: number;
  subType: string;
  extractedPath?: string | null;
}): string {
  const rel = normalizeRepoPath(input.filePath, input.extractedPath ?? null);
  return `${rel}:${input.lineNumber}:${input.subType}`;
}
