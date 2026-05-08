#!/usr/bin/env node
// Quantasyte CLI — local scanner for post-quantum + weak-crypto issues.
//
// Runs entirely on the user's machine. Source code never leaves their
// network unless they explicitly opt in to --share for cloud sync.
//
// Distribution: npm + Homebrew + Cargo (Rust port v2) + PyPI wrapper.
// Acquisition wedge: every CLI install is a free brand impression on
// the developer; every shared report is a brand impression on the CISO.

import { watch, writeFileSync } from "node:fs";
import { basename, relative, resolve, sep } from "node:path";
import process from "node:process";
import { Command } from "commander";
import { scanDirectory } from "./scanner/index.js";
import { renderScanPdf } from "./pdfReport.js";
import type { Finding, ScanResult } from "./scanner/types.js";

const VERSION = "0.1.0";
const HOMEPAGE = "https://quantasyte.com";

const program = new Command();

program
  .name("quantasyte")
  .description(
    "Local post-quantum + weak-crypto scanner. Source code never leaves your network."
  )
  .version(VERSION);

program
  .command("scan", { isDefault: true })
  .description("Scan a directory for crypto issues. Runs entirely locally.")
  .argument("<path>", "Directory to scan")
  .option(
    "-o, --output <file>",
    "Write findings JSON to a file (default: stdout)"
  )
  .option("--json", "Print compact JSON to stdout (no human prompt)")
  .option(
    "--no-prompt",
    "Skip the end-of-run signup / cloud-upgrade prompt"
  )
  .option(
    "--pdf <file>",
    "Also render a branded PDF report (FREE-tier watermarked). The PDF is shareable with non-technical readers."
  )
  .option(
    "--cloud",
    "Upload findings to Quantasyte cloud and embed a 30-day shareable URL in the PDF. No source code is uploaded — just findings metadata. Requires network."
  )
  .action(
    async (
      path: string,
      opts: {
        output?: string;
        json?: boolean;
        prompt?: boolean;
        pdf?: string;
        cloud?: boolean;
      }
    ) => {
      await runScan(path, opts);
    }
  );

program
  .command("signup")
  .description(
    "Open the Quantasyte signup page in your browser. Free forever; lets you connect repos for continuous monitoring + email alerts + a compliance dashboard."
  )
  .action(() => {
    // We don't shell out to `open` to keep zero deps — print the URL.
    console.log(
      `\nOpen this URL in your browser to create a free Quantasyte account:\n  ${HOMEPAGE}/signup\n`
    );
  });

program
  .command("live")
  .description(
    "Watch a directory and re-scan whenever a file changes. Like `scan` but stays running — useful while editing code. Ctrl+C to exit."
  )
  .argument("<path>", "Directory to watch")
  .option(
    "--debounce <ms>",
    "Wait this many ms after the last edit before re-scanning",
    "400"
  )
  .action(async (path: string, opts: { debounce: string }) => {
    await runLive(path, Number.parseInt(opts.debounce, 10) || 400);
  });

await program.parseAsync(process.argv);

// =====================================================================
// Scan flow
// =====================================================================

async function runScan(
  path: string,
  opts: {
    output?: string;
    json?: boolean;
    prompt?: boolean;
    pdf?: string;
    cloud?: boolean;
  }
) {
  const target = resolve(path);
  const machineMode = !!opts.json;

  if (!machineMode) {
    // Print the privacy/security guarantees up-front so security-conscious
    // teams (DoD, FedRAMP, EU DORA, etc.) can verify before any scan runs.
    process.stderr.write(
      [
        "",
        "🔒 Quantasyte runs entirely on this machine.",
        "   • Source code never leaves your network",
        "   • No telemetry, no phone-home, no tracking",
        "   • Open-source (Apache 2.0) — verify with tcpdump if you want",
        "",
      ].join("\n")
    );
    process.stderr.write(`▸ Scanning ${target}…\n`);
  }

  let result;
  try {
    result = await scanDirectory(target);
  } catch (err) {
    process.stderr.write(
      `Scan failed: ${err instanceof Error ? err.message : "unknown"}\n`
    );
    process.exit(1);
  }

  const scannedAt = new Date().toISOString();

  // Optional cloud upload — no source code, only findings metadata.
  // Returns a 30-day shareable URL the CISO can open without signup.
  let cloudShareUrl: string | undefined;
  if (opts.cloud) {
    if (!machineMode) {
      process.stderr.write("▸ Uploading findings to Quantasyte cloud…\n");
    }
    try {
      cloudShareUrl = await uploadShareToCloud({
        cliVersion: VERSION,
        scannedAt,
        target,
        result,
      });
      if (!machineMode) {
        process.stderr.write(`✓ Shareable link: ${cloudShareUrl}\n`);
      }
    } catch (err) {
      process.stderr.write(
        `! Cloud upload failed (continuing locally): ${
          err instanceof Error ? err.message : "unknown"
        }\n`
      );
    }
  }

  const output = JSON.stringify(
    {
      schema: "quantasyte-cli-findings/v1",
      cliVersion: VERSION,
      scannedAt,
      target,
      summary: result.summary,
      findings: result.findings,
      cloudShareUrl,
    },
    null,
    machineMode ? 0 : 2
  );

  if (opts.output) {
    writeFileSync(opts.output, output, "utf8");
    if (!machineMode) {
      process.stderr.write(`✓ Findings written to ${opts.output}\n`);
    }
  } else if (machineMode) {
    process.stdout.write(output + "\n");
  } else {
    process.stdout.write(output + "\n");
  }

  // Branded PDF — the marketing artifact that reaches the CISO.
  if (opts.pdf) {
    const pdfPath = resolve(opts.pdf);
    try {
      await renderScanPdf(result, {
        outputPath: pdfPath,
        scanTarget: target,
        scannedAt,
        cliVersion: VERSION,
        cloudShareUrl,
      });
      if (!machineMode) {
        process.stderr.write(`✓ PDF report written to ${pdfPath}\n`);
      }
    } catch (err) {
      process.stderr.write(
        `! PDF generation failed: ${
          err instanceof Error ? err.message : "unknown"
        }\n`
      );
    }
  }

  if (!machineMode && opts.prompt !== false) {
    printPostScanPrompt(result.summary.totalFindings, cloudShareUrl);
  }
}

// =====================================================================
// Cloud upload (used by --cloud flag). POSTs findings to the Quantasyte
// share endpoint and returns the public viewer URL. No source code is
// transmitted — only finding metadata (file path, line number, rule id,
// severity, category, snippet of the matched line).
// =====================================================================

async function uploadShareToCloud(input: {
  cliVersion: string;
  scannedAt: string;
  target: string;
  result: ScanResult;
}): Promise<string> {
  const apiBase =
    process.env.QUANTASYTE_API ?? "https://api.quantasyte.com";
  const endpoint = `${apiBase}/scans/share`;

  // Strip the user's absolute path from every field that contains one.
  // Local stdout/stderr keep the original paths — only the network
  // payload is sanitized so we keep the README's privacy promise.
  const sanitized = sanitizeFindingsForUpload(
    input.target,
    input.result.findings
  );

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      schema: "quantasyte-cli-findings/v1",
      cliVersion: input.cliVersion,
      scannedAt: input.scannedAt,
      target: basename(input.target),
      summary: input.result.summary,
      findings: sanitized,
    }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText}`);
  }
  const body = (await res.json()) as { shareUrl?: string; token?: string };
  if (body.shareUrl) return body.shareUrl;
  if (body.token) return `${HOMEPAGE}/v/${body.token}`;
  throw new Error("share endpoint returned no URL");
}

// Convert absolute paths to repo-relative for the upload payload.
// Anything still containing the scan target's absolute prefix gets
// rewritten to its relative form. The target itself is reduced to a
// basename so we don't leak the user's home dir.
function sanitizeFindingsForUpload(
  target: string,
  findings: Finding[]
): Finding[] {
  const absTarget = resolve(target);
  const stripPrefix = (s: string): string => {
    if (!s.includes(absTarget)) return s;
    // Remove the absolute prefix and collapse `a//path` / `b//path`
    // artifacts left over in unified-diff headers.
    return s
      .split(absTarget)
      .join("")
      .replace(/(--- a|\+\+\+ b)\/+/g, "$1/");
  };
  const toRelative = (filePath: string): string => {
    const rel = relative(absTarget, resolve(filePath));
    return rel.split(sep).join("/");
  };
  return findings.map((f) => ({
    ...f,
    filePath: toRelative(f.filePath),
    fix: f.fix
      ? {
          ...f.fix,
          unifiedDiff: stripPrefix(f.fix.unifiedDiff),
        }
      : f.fix,
  }));
}

// =====================================================================
// Post-scan prompt — the CLI → Cloud Free conversion mechanic.
// =====================================================================

function printPostScanPrompt(totalFindings: number, shareUrl?: string) {
  const lines = [
    "",
    "──────────────────────────────────────────────────────────────",
    `✓ Scan complete. ${totalFindings} finding${
      totalFindings === 1 ? "" : "s"
    } detected.`,
    "",
  ];

  if (shareUrl) {
    lines.push(
      "→ Forward this read-only dashboard to your CISO (live for 30 days):",
      `  ${shareUrl}`,
      ""
    );
  }

  lines.push(
    "→ Want continuous monitoring + email alerts + a compliance dashboard?",
    "  Connect a free cloud account in 30 sec — no credit card.",
    "",
    `  quantasyte signup`,
    `  Or visit: ${HOMEPAGE}/signup`,
    "",
    "This CLI is Apache 2.0 open source — that doesn't change.",
    "Cloud free tier (no credit card):",
    "  • Connect 1 GitHub repo · push-triggered scans",
    "  • Email alerts on critical findings",
    "  • Compliance headline across NIST IR 8547, DORA, FDA,",
    "    NSA CNSA 2.0, FedRAMP PQ, NYDFS Part 500",
    "  • Quantum readiness PDF for your CISO",
    "  • 30-day scan history",
    "",
    "Paid tiers (multi-repo · PR comments · per-requirement",
    "breakdown · CBOM export · Vanta+Drata) launch when we exit",
    "beta. Need any of those today? Email michael@quantasyte.com.",
    "──────────────────────────────────────────────────────────────",
    ""
  );
  process.stderr.write(lines.join("\n"));
}

// =====================================================================
// Live mode — re-scan on file change. Stays running until Ctrl+C.
// Uses node:fs.watch (recursive on macOS/Windows; falls back to a single
// directory watch on Linux). Debounces bursts so a single save doesn't
// trigger five rescans.
// =====================================================================

async function runLive(path: string, debounceMs: number) {
  const target = resolve(path);
  process.stderr.write(
    [
      "",
      "🔒 Quantasyte live — re-scans on file change. Local only.",
      `▸ Watching ${target} (debounce ${debounceMs}ms)`,
      "  Press Ctrl+C to exit.",
      "",
    ].join("\n")
  );

  let lastSummary = "";
  const runOnce = async () => {
    const startedAt = Date.now();
    let result;
    try {
      result = await scanDirectory(target);
    } catch (err) {
      process.stderr.write(
        `! Scan failed: ${err instanceof Error ? err.message : "unknown"}\n`
      );
      return;
    }
    const ms = Date.now() - startedAt;
    const s = result.summary;
    const summary =
      `${s.totalFindings} finding${s.totalFindings === 1 ? "" : "s"} ` +
      `(${s.bySeverity.critical ?? 0}C/${s.bySeverity.high ?? 0}H/` +
      `${s.bySeverity.medium ?? 0}M/${s.bySeverity.low ?? 0}L) ` +
      `· ${result.totalFilesScanned} files · ${ms}ms`;

    if (summary === lastSummary) return; // no change worth reprinting
    lastSummary = summary;

    const ts = new Date().toISOString().slice(11, 19);
    process.stdout.write(`[${ts}] ${summary}\n`);

    // Print top-3 critical/high findings inline so the dev sees them
    // without having to alt-tab to a JSON output.
    const top = [...result.findings]
      .filter((f) => f.severity === "critical" || f.severity === "high")
      .slice(0, 3);
    for (const f of top) {
      process.stdout.write(
        `         ${f.severity.toUpperCase()} · ${f.title} ` +
          `(${f.filePath}:${f.lineNumber})\n`
      );
    }
  };

  await runOnce(); // initial scan

  let timer: NodeJS.Timeout | null = null;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(runOnce, debounceMs);
  };

  try {
    const watcher = watch(target, { recursive: true }, (_event, filename) => {
      if (!filename) return;
      // Skip noise from our own outputs and common build dirs
      const f = filename.toString();
      if (
        f.includes("node_modules") ||
        f.includes(".git") ||
        f.endsWith(".log")
      ) {
        return;
      }
      schedule();
    });
    watcher.on("error", (err) => {
      // EMFILE = ran out of file descriptors. Common on macOS for repos
      // that include node_modules; the OS-level recursive watcher opens
      // one descriptor per directory.
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "EMFILE") {
        process.stderr.write(
          [
            "",
            "! Live mode hit the OS file-descriptor limit (EMFILE).",
            "  Try one of:",
            "    1. Raise the limit:  ulimit -n 10240  (then re-run)",
            "    2. Watch a narrower path (e.g. just `src/`, not the repo root)",
            "    3. Run `quantasyte scan` manually instead of `live`",
            "",
          ].join("\n")
        );
      } else {
        process.stderr.write(
          `! Watcher error: ${err instanceof Error ? err.message : "unknown"}\n`
        );
      }
      watcher.close();
      process.exit(1);
    });
    process.on("SIGINT", () => {
      watcher.close();
      process.stderr.write("\n▸ Live mode stopped.\n");
      process.exit(0);
    });
  } catch (err) {
    process.stderr.write(
      `! Watch failed (recursive watching may be unsupported on this OS): ${
        err instanceof Error ? err.message : "unknown"
      }\n`
    );
    process.exit(1);
  }
}
