// Directory traversal: yields absolute paths of files worth scanning.
// Keeps all "what to skip" logic in one module so it's obvious where to
// tune ignore lists when the corpus changes.

import { opendir, open } from "node:fs/promises";
import { extname, join, basename } from "node:path";

// Directory names we never descend into.
const IGNORED_DIRS: ReadonlySet<string> = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "coverage",
  "vendor",
]);

// File extensions that are definitely binary — cheap pre-filter before the
// content-based null-byte check.
const BINARY_EXTS: ReadonlySet<string> = new Set([
  // images
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".ico", ".tif",
  ".tiff", ".psd", ".ai", ".svg",
  // docs
  ".pdf",
  // archives
  ".zip", ".tar", ".gz", ".tgz", ".rar", ".7z", ".xz", ".bz2", ".bz",
  // fonts
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
  // media
  ".mp4", ".mov", ".avi", ".mkv", ".webm", ".wmv", ".flv",
  ".mp3", ".wav", ".ogg", ".flac", ".m4a",
  // compiled artifacts
  ".class", ".jar", ".war", ".ear", ".exe", ".dll", ".so", ".dylib",
  ".pyc", ".o", ".a", ".obj", ".lib", ".wasm",
  // databases
  ".db", ".sqlite", ".sqlite3", ".mdb",
  // generic binary
  ".bin", ".dat", ".iso", ".img", ".dmg", ".apk", ".ipa",
]);

// Lockfiles: text, but noisy (thousands of package names) and rarely
// produce useful findings. Skip by exact filename.
const IGNORED_FILENAMES: ReadonlySet<string> = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "Cargo.lock",
  "composer.lock",
  "Gemfile.lock",
  "poetry.lock",
  "go.sum",
]);

/**
 * Recursively walk a directory, yielding file paths that are candidates
 * for content-level scanning. Ignored directories are never descended into.
 */
export async function* walkFiles(root: string): AsyncGenerator<string> {
  const stack: string[] = [root];
  while (stack.length) {
    const dir = stack.pop()!;
    let dh;
    try {
      dh = await opendir(dir);
    } catch {
      continue; // unreadable dir — skip silently
    }
    for await (const entry of dh) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        stack.push(full);
      } else if (entry.isFile()) {
        if (IGNORED_FILENAMES.has(entry.name)) continue;
        const ext = extname(entry.name).toLowerCase();
        if (BINARY_EXTS.has(ext)) continue;
        yield full;
      }
    }
  }
}

/**
 * Content-based binary check: reads the first 8 KB and looks for a NUL byte.
 * Catches compiled files that lack a recognizable extension.
 */
export async function isBinaryByContent(path: string): Promise<boolean> {
  const fh = await open(path, "r");
  try {
    const buf = Buffer.alloc(8192);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    for (let i = 0; i < bytesRead; i++) {
      if (buf[i] === 0) return true;
    }
    return false;
  } finally {
    await fh.close();
  }
}

// Re-export for tests / callers that want to assert ignore behavior without
// walking a real tree.
export const _internal = {
  IGNORED_DIRS,
  BINARY_EXTS,
  IGNORED_FILENAMES,
  basename,
};
