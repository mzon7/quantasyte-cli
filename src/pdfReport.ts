// Local PDF report — generated entirely on the user's machine, no
// network. The CLI's PDF is the marketing artifact that reaches the
// CISO: it carries the full Quantasyte brand, the compliance headline,
// and three CTAs (Comply trial, Enterprise contact, Connect cloud).
//
// Watermarked "FREE · quantasyte.com · {date}" so it isn't auditor-
// presentable — that's the upgrade hook for the Comply tier (whose
// PDFs are unwatermarked + auditor-grade).
//
// Built on pdfkit, the standard Node-native PDF library.

import PDFDocument from "pdfkit";
import { createWriteStream } from "node:fs";
import type { Finding, ScanResult } from "./scanner/types.js";

// =====================================================================
// Brand palette — mirrors the marketing site for visual continuity.
// =====================================================================
const BRAND = {
  primary: "#0891b2",      // cyan-600
  primaryDark: "#0e7490",  // cyan-700
  primaryDeep: "#155e75",  // cyan-800
  tint: "#f0f9ff",         // sky-50
  tint2: "#e0f2fe",         // sky-100
  ink: "#0f172a",          // slate-900
  ink2: "#1f2937",         // slate-800
  ink3: "#334155",         // slate-700
  muted: "#64748b",        // slate-500
  rule: "#e2e8f0",         // slate-200
  critical: "#dc2626",     // red-600
  high: "#ea580c",         // orange-600
  medium: "#d97706",       // amber-600
  low: "#0891b2",          // cyan-600
  gold: "#b45309",         // amber-700
  goldTint: "#fffbeb",     // amber-50
};

const SEVERITY_COLOR: Record<string, string> = {
  critical: BRAND.critical,
  high: BRAND.high,
  medium: BRAND.medium,
  low: BRAND.low,
};

// Frameworks the local CLI can headline for. The full per-requirement
// breakdown lives in the Comply tier; here we only state which
// frameworks are *affected* given the categories we detected.
type Headline = {
  framework: string;
  affected: boolean;
  reason: string;
};

const HOMEPAGE = "https://quantasyte.com";

// =====================================================================
// Public entry point
// =====================================================================

export type RenderPdfOptions = {
  outputPath: string;
  /** Absolute path scanned (for the cover header). */
  scanTarget: string;
  /** ISO timestamp of the scan. */
  scannedAt: string;
  /** CLI version string for the footer. */
  cliVersion: string;
  /** Optional cloud-share URL embedded as a CTA when --cloud flag is used. */
  cloudShareUrl?: string;
};

/**
 * Render a Quantasyte report PDF to the given file path. Returns a
 * promise that resolves when the file has been fully written.
 */
export function renderScanPdf(
  result: ScanResult,
  opts: RenderPdfOptions
): Promise<void> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "LETTER",
      margins: { top: 64, bottom: 70, left: 60, right: 60 },
      bufferPages: true,
      info: {
        Title: "Quantasyte — Quantum Readiness Assessment",
        Author: "Quantasyte CLI",
        Subject: "Post-quantum cryptography readiness report",
        Producer: "Quantasyte (quantasyte.com)",
        CreationDate: new Date(opts.scannedAt),
      },
    });

    const stream = createWriteStream(opts.outputPath);
    stream.on("error", reject);
    stream.on("finish", () => resolve());
    doc.pipe(stream);

    // Paint the footer + watermark on every page as it's created. Doing
    // it via the pageAdded event avoids pdfkit's auto-pagination
    // triggering extra pages when text() lands near the bottom margin.
    // Re-entry guard: paintPageChrome calls text() which can itself
    // fire pageAdded if the cursor overflows — without the guard, that
    // recurses infinitely and corrupts the PDF.
    let painting = false;
    const paintChrome = () => {
      if (painting) return;
      painting = true;
      try {
        paintPageChrome(doc, opts);
      } finally {
        painting = false;
      }
    };
    doc.on("pageAdded", paintChrome);
    paintChrome(); // first page (no event fires for it)

    drawCover(doc, result, opts);
    drawSummary(doc, result, opts);
    drawComplianceHeadline(doc, result);
    drawCryptographicInventory(doc, result);
    drawTopFindings(doc, result);
    drawCallToAction(doc, opts);

    doc.end();
  });
}

// =====================================================================
// Cover page
// =====================================================================

function drawCover(
  doc: PDFKit.PDFDocument,
  result: ScanResult,
  opts: RenderPdfOptions
) {
  const w = doc.page.width;
  const h = doc.page.height;

  // Brand-tint background panel that fades into white toward the bottom
  doc
    .rect(0, 0, w, h * 0.55)
    .fill(BRAND.tint);

  // Eyebrow
  doc
    .fillColor(BRAND.primaryDark)
    .font("Helvetica-Bold")
    .fontSize(10)
    .text("QUANTUM READINESS ASSESSMENT", 60, 96, { characterSpacing: 2.5 });

  // Wordmark — QUANTA + SYTE in cyan
  doc
    .fillColor(BRAND.ink)
    .font("Helvetica-Bold")
    .fontSize(46)
    .text("QUANTA", 60, 124, { continued: true })
    .fillColor(BRAND.primary)
    .text("SYTE");

  // Brand rule
  doc
    .moveTo(60, 200)
    .lineTo(180, 200)
    .lineWidth(2.5)
    .strokeColor(BRAND.primary)
    .stroke();

  // Subtitle
  doc
    .fillColor(BRAND.ink2)
    .font("Helvetica")
    .fontSize(15)
    .text(
      "Local cryptographic-inventory + post-quantum readiness report.",
      60,
      218,
      { width: w - 120 }
    );

  // Confidential ribbon
  doc
    .fillColor(BRAND.primaryDeep)
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text("CONFIDENTIAL · YOUR SOURCE NEVER LEFT THIS MACHINE", 60, 252, {
      characterSpacing: 1.5,
    });

  // Meta block (lower half)
  const metaTop = h * 0.62;
  doc
    .fillColor(BRAND.muted)
    .font("Helvetica")
    .fontSize(10)
    .text("Scanned target", 60, metaTop)
    .fillColor(BRAND.ink2)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text(truncate(opts.scanTarget, 70), 60, metaTop + 14);

  doc
    .fillColor(BRAND.muted)
    .font("Helvetica")
    .fontSize(10)
    .text("Files scanned", 60, metaTop + 38)
    .fillColor(BRAND.ink2)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text(String(result.totalFilesScanned), 60, metaTop + 52);

  doc
    .fillColor(BRAND.muted)
    .font("Helvetica")
    .fontSize(10)
    .text("Findings detected", 220, metaTop + 38)
    .fillColor(BRAND.ink2)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text(String(result.summary.totalFindings), 220, metaTop + 52);

  doc
    .fillColor(BRAND.muted)
    .font("Helvetica")
    .fontSize(10)
    .text("Generated", 380, metaTop + 38)
    .fillColor(BRAND.ink2)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text(formatDate(opts.scannedAt), 380, metaTop + 52);

  // "Secure today · Protect tomorrow" tagline at the very bottom
  doc
    .fillColor(BRAND.primary)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text("SECURE TODAY · PROTECT TOMORROW", 60, h - 130, {
      characterSpacing: 2.5,
    });
}

// =====================================================================
// Summary page
// =====================================================================

function drawSummary(
  doc: PDFKit.PDFDocument,
  result: ScanResult,
  _opts: RenderPdfOptions
) {
  doc.addPage();
  drawSectionHeader(doc, "Executive summary");

  const totalFindings = result.summary.totalFindings;
  const bySev = result.summary.bySeverity;
  const critical = bySev.critical ?? 0;
  const high = bySev.high ?? 0;
  const medium = bySev.medium ?? 0;
  const low = bySev.low ?? 0;
  const quantum = result.summary.byCategory.quantum_vulnerable_crypto ?? 0;
  const weak = result.summary.byCategory.weak_crypto ?? 0;
  const secrets = result.summary.byCategory.hardcoded_secret ?? 0;

  const lead = totalFindings === 0
    ? "No quantum-vulnerable cryptography, weak-crypto primitives, or hardcoded secrets were detected. This codebase is in good shape for the regulatory deadlines below — but the codebase will keep evolving. Connect Quantasyte for continuous monitoring so you know the moment that changes."
    : `${totalFindings} cryptography or secret-handling issue${totalFindings === 1 ? " was" : "s were"} detected. Of these, ${critical + high} are high-severity (immediate action) and ${quantum} affect post-quantum migration deadlines. The pages that follow detail the affected compliance frameworks, the most urgent findings, and your options for ongoing monitoring + audit-ready reporting.`;

  doc
    .fillColor(BRAND.ink2)
    .font("Helvetica")
    .fontSize(11)
    .text(lead, { width: contentWidth(doc), lineGap: 3 });

  doc.moveDown(1.2);

  // Stat cards: severity breakdown
  drawSubheader(doc, "Severity breakdown");
  drawStatRow(doc, [
    { label: "Critical", value: critical, color: BRAND.critical },
    { label: "High", value: high, color: BRAND.high },
    { label: "Medium", value: medium, color: BRAND.medium },
    { label: "Low", value: low, color: BRAND.low },
  ]);

  doc.moveDown(1);
  drawSubheader(doc, "By category");
  drawStatRow(doc, [
    {
      label: "Quantum-vulnerable",
      value: quantum,
      color: BRAND.primary,
      sub: "RSA · ECDSA · ECDH · DH",
    },
    {
      label: "Weak crypto",
      value: weak,
      color: BRAND.primaryDark,
      sub: "MD5 · SHA-1 · DES · 3DES",
    },
    {
      label: "Hardcoded secrets",
      value: secrets,
      color: BRAND.gold,
      sub: "API keys · tokens · creds",
    },
  ]);
}

// =====================================================================
// Compliance headline page — high-level "you fail X frameworks" view.
// The full per-requirement breakdown is gated to the Comply tier.
// =====================================================================

function drawComplianceHeadline(doc: PDFKit.PDFDocument, result: ScanResult) {
  doc.addPage();
  drawSectionHeader(doc, "Compliance headline");

  doc
    .fillColor(BRAND.ink2)
    .font("Helvetica")
    .fontSize(11)
    .text(
      "Quantasyte's full compliance evaluation maps each finding to specific requirements across six regulatory frameworks. The local CLI prints the framework-level headline only — the per-requirement breakdown, regulator language, and audit-ready exports (Cryptographic Bill of Materials, gap-tracking, branded board PDFs) are part of the Comply tier.",
      { width: contentWidth(doc), lineGap: 3 }
    );

  doc.moveDown(1);

  const headlines = computeHeadlines(result);
  const startY = doc.y;
  const cardWidth = (contentWidth(doc) - 14) / 2;

  let col = 0;
  let y = startY;
  for (const h of headlines) {
    const x = doc.page.margins.left + col * (cardWidth + 14);
    drawHeadlineCard(doc, x, y, cardWidth, h);
    col++;
    if (col === 2) {
      col = 0;
      y += 96;
    }
  }
  // Cursor forward past the grid
  doc.y = y + (col === 0 ? 0 : 96) + 8;

  doc.moveDown(1);
  doc
    .fillColor(BRAND.muted)
    .font("Helvetica-Oblique")
    .fontSize(9.5)
    .text(
      "→ For full per-requirement breakdown across all 26 requirements (with regulator language, evidence chains, and audit-grade exports), start the Comply 7-day free trial — no sales call required.",
      { width: contentWidth(doc), lineGap: 2 }
    );
}

function computeHeadlines(result: ScanResult): Headline[] {
  const quantum = (result.summary.byCategory.quantum_vulnerable_crypto ?? 0) > 0;
  const weak = (result.summary.byCategory.weak_crypto ?? 0) > 0;
  const secrets = (result.summary.byCategory.hardcoded_secret ?? 0) > 0;
  const anyCrypto = quantum || weak;

  return [
    {
      framework: "NIST IR 8547",
      affected: anyCrypto,
      reason: anyCrypto
        ? "US federal post-quantum migration mandate. Any RSA/ECDSA/ECDH or weak-crypto finding affects your readiness."
        : "No quantum-vulnerable primitives detected — currently aligned with NIST IR 8547 timing.",
    },
    {
      framework: "DORA Article 16 (EU)",
      affected: anyCrypto,
      reason: anyCrypto
        ? "EU financial-services cryptographic risk management. In force Jan 2025; penalties up to 5-10% of turnover."
        : "No quantum-vulnerable primitives detected — currently aligned with DORA Article 16 cryptographic posture.",
    },
    {
      framework: "FDA Cybersecurity Premarket",
      affected: anyCrypto || secrets,
      reason: anyCrypto || secrets
        ? "Medical-device 510(k) submissions require a Cryptographic Bill of Materials and credential-handling review."
        : "No quantum-vulnerable or hardcoded-credential findings — clean for FDA premarket cyber review.",
    },
    {
      framework: "NSA CNSA 2.0",
      affected: quantum,
      reason: quantum
        ? "US National Security Systems must transition off RSA/ECDSA/ECDH; CNSA 1.0 disallowed Dec 31, 2031."
        : "No findings affecting CNSA 2.0 algorithm allowlist.",
    },
    {
      framework: "FedRAMP PQC",
      affected: anyCrypto,
      reason: anyCrypto
        ? "Federal cloud-service authorizations now require post-quantum migration plans in 2025+ renewals."
        : "No quantum-vulnerable primitives — meets FedRAMP PQC plan requirements.",
    },
    {
      framework: "NYDFS Part 500",
      affected: anyCrypto || secrets,
      reason: anyCrypto || secrets
        ? "New York-licensed financial institutions: cryptographic risk + credential-handling fall under amended Part 500 (Nov 2025)."
        : "No findings affecting NYDFS Part 500 cryptographic posture.",
    },
  ];
}

function drawHeadlineCard(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  h: Headline
) {
  const height = 88;
  const accent = h.affected ? BRAND.critical : BRAND.primary;
  doc
    .roundedRect(x, y, width, height, 4)
    .fillColor(BRAND.tint)
    .fill();
  doc
    .rect(x, y, 3, height)
    .fillColor(accent)
    .fill();
  doc
    .fillColor(BRAND.ink)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text(h.framework, x + 12, y + 10, { width: width - 90 });
  doc
    .fillColor(h.affected ? BRAND.critical : BRAND.primaryDark)
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text(h.affected ? "AFFECTED" : "ALIGNED", x + 12, y + 10, {
      width: width - 24,
      align: "right",
      characterSpacing: 1.5,
    });
  doc
    .fillColor(BRAND.ink3)
    .font("Helvetica")
    .fontSize(9)
    .text(h.reason, x + 12, y + 30, {
      width: width - 24,
      lineGap: 1.5,
    });
}

// =====================================================================
// Cryptographic inventory — primitive-level summary table.
//
// Lighter-weight artifact than the standardized CycloneDX CBOM export
// (which lives in the Comply tier). This is a human-readable summary
// of what was detected; CBOM is the machine-readable, auditor-ready
// version with full SPDX-style metadata. Showing the gap between the
// two motivates the Comply upgrade for compliance teams.
// =====================================================================

function drawCryptographicInventory(
  doc: PDFKit.PDFDocument,
  result: ScanResult
) {
  doc.addPage();
  drawSectionHeader(doc, "Cryptographic inventory");

  if (result.findings.length === 0) {
    doc
      .fillColor(BRAND.ink2)
      .font("Helvetica")
      .fontSize(11)
      .text(
        "No cryptographic primitives flagged in this scan. The file walk completed cleanly.",
        { width: contentWidth(doc) }
      );
    return;
  }

  doc
    .fillColor(BRAND.ink2)
    .font("Helvetica")
    .fontSize(10.5)
    .text(
      "Inventory of detected primitives, grouped by subtype. Counts are file-line occurrences across the scanned tree. The standardized CycloneDX CBOM (with SPDX-style metadata, transitive-dependency mapping, and submission-ready formatting for FDA premarket / FedRAMP gap analysis) is part of the Comply tier — email michael@quantasyte.com if you need it during beta.",
      { width: contentWidth(doc), lineGap: 2 }
    );

  doc.moveDown(0.8);

  // Aggregate by subType + category + max severity
  type Row = {
    subType: string;
    category: string;
    count: number;
    maxSeverity: string;
  };
  const sevWeight: Record<string, number> = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
  };
  const byKey = new Map<string, Row>();
  for (const f of result.findings) {
    const key = f.subType;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        subType: f.subType,
        category: f.category,
        count: 1,
        maxSeverity: f.severity,
      });
    } else {
      existing.count += 1;
      if (
        (sevWeight[f.severity] ?? 0) > (sevWeight[existing.maxSeverity] ?? 0)
      ) {
        existing.maxSeverity = f.severity;
      }
    }
  }

  const rows = [...byKey.values()].sort((a, b) => {
    const s =
      (sevWeight[b.maxSeverity] ?? 0) - (sevWeight[a.maxSeverity] ?? 0);
    if (s !== 0) return s;
    return b.count - a.count;
  });

  // Header row
  const x = doc.page.margins.left;
  const w = contentWidth(doc);
  const colSubType = w * 0.34;
  const colCategory = w * 0.33;
  const colCount = w * 0.13;
  const colSeverity = w * 0.2;

  const drawHeaderRow = (yPos: number) => {
    doc
      .fillColor(BRAND.ink)
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text("PRIMITIVE", x, yPos, { width: colSubType, characterSpacing: 1 })
      .text("CATEGORY", x + colSubType, yPos, {
        width: colCategory,
        characterSpacing: 1,
      })
      .text("COUNT", x + colSubType + colCategory, yPos, {
        width: colCount,
        characterSpacing: 1,
        align: "right",
      })
      .text("MAX SEVERITY", x + colSubType + colCategory + colCount, yPos, {
        width: colSeverity,
        characterSpacing: 1,
        align: "right",
      });
    doc
      .moveTo(x, yPos + 14)
      .lineTo(x + w, yPos + 14)
      .lineWidth(0.6)
      .strokeColor(BRAND.rule)
      .stroke();
  };

  drawHeaderRow(doc.y);
  doc.y += 18;

  const categoryLabel: Record<string, string> = {
    quantum_vulnerable_crypto: "Quantum-vulnerable",
    weak_crypto: "Weak / deprecated",
    hardcoded_secret: "Hardcoded secret",
  };

  for (const r of rows) {
    // Page-overflow: redraw header on the new page
    if (doc.y > doc.page.height - doc.page.margins.bottom - 30) {
      doc.addPage();
      drawSectionHeader(doc, "Cryptographic inventory (cont'd)");
      drawHeaderRow(doc.y);
      doc.y += 18;
    }

    const rowY = doc.y;
    doc
      .fillColor(BRAND.ink)
      .font("Helvetica")
      .fontSize(10)
      .text(r.subType, x, rowY, { width: colSubType });
    doc
      .fillColor(BRAND.ink2)
      .text(categoryLabel[r.category] ?? r.category, x + colSubType, rowY, {
        width: colCategory,
      });
    doc
      .fillColor(BRAND.ink)
      .text(String(r.count), x + colSubType + colCategory, rowY, {
        width: colCount,
        align: "right",
      });
    const sevColor =
      r.maxSeverity === "critical"
        ? "#dc2626"
        : r.maxSeverity === "high"
        ? "#ea580c"
        : r.maxSeverity === "medium"
        ? "#d97706"
        : "#0284c7";
    doc
      .fillColor(sevColor)
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(
        r.maxSeverity.toUpperCase(),
        x + colSubType + colCategory + colCount,
        rowY,
        { width: colSeverity, align: "right" }
      );

    doc.y = rowY + 16;
  }
}

// =====================================================================
// Top findings
// =====================================================================

function drawTopFindings(doc: PDFKit.PDFDocument, result: ScanResult) {
  doc.addPage();
  drawSectionHeader(doc, "Top findings");

  if (result.findings.length === 0) {
    doc
      .fillColor(BRAND.ink2)
      .font("Helvetica")
      .fontSize(11)
      .text(
        "No findings detected. The scanner ran cleanly across the supplied path.",
        { width: contentWidth(doc) }
      );
    return;
  }

  const top = sortFindings(result.findings).slice(0, 8);
  const overflow = result.findings.length - top.length;

  doc
    .fillColor(BRAND.ink2)
    .font("Helvetica")
    .fontSize(10.5)
    .text(
      `Showing the ${top.length} highest-priority finding${
        top.length === 1 ? "" : "s"
      }${
        overflow > 0
          ? ` of ${result.findings.length} total. The full list is in the JSON output (or, if you connect a free cloud account, the dashboard).`
          : "."
      }`,
      { width: contentWidth(doc), lineGap: 2 }
    );

  doc.moveDown(0.8);

  for (const f of top) {
    drawFindingRow(doc, f);
  }
}

function sortFindings(findings: Finding[]): Finding[] {
  const sevWeight: Record<string, number> = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
  };
  return [...findings].sort((a, b) => {
    const s = (sevWeight[b.severity] ?? 0) - (sevWeight[a.severity] ?? 0);
    if (s !== 0) return s;
    // Secrets before crypto when severity ties (immediately actionable)
    const aSecret = a.category === "hardcoded_secret" ? 1 : 0;
    const bSecret = b.category === "hardcoded_secret" ? 1 : 0;
    return bSecret - aSecret;
  });
}

function drawFindingRow(doc: PDFKit.PDFDocument, f: Finding) {
  // Page-break guard so a finding row never splits across pages
  if (doc.y > doc.page.height - 130) {
    doc.addPage();
    drawSectionHeader(doc, "Top findings (cont'd)");
  }

  const startY = doc.y;
  const x = doc.page.margins.left;
  const w = contentWidth(doc);
  const accent = SEVERITY_COLOR[f.severity] ?? BRAND.primary;

  // Severity spine
  doc
    .rect(x, startY, 3, 60)
    .fillColor(accent)
    .fill();

  // Title
  doc
    .fillColor(BRAND.ink)
    .font("Helvetica-Bold")
    .fontSize(11)
    .text(f.title, x + 12, startY, { width: w - 100 });

  // Severity pill
  doc
    .fillColor(accent)
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text(f.severity.toUpperCase(), x + 12, startY, {
      width: w - 24,
      align: "right",
      characterSpacing: 1.5,
    });

  // file:line
  doc
    .fillColor(BRAND.muted)
    .font("Helvetica")
    .fontSize(9)
    .text(`${f.filePath}:${f.lineNumber}`, x + 12, doc.y + 2, {
      width: w - 24,
    });

  // Recommendation
  doc
    .fillColor(BRAND.ink3)
    .font("Helvetica")
    .fontSize(9.5)
    .text(f.recommendation, x + 12, doc.y + 4, {
      width: w - 24,
      lineGap: 1.5,
    });

  // Faint divider
  doc
    .moveTo(x + 12, doc.y + 8)
    .lineTo(x + w, doc.y + 8)
    .lineWidth(0.5)
    .strokeColor(BRAND.rule)
    .stroke();

  doc.moveDown(0.8);
}

// =====================================================================
// Call-to-action page — three CTAs prominently displayed
// =====================================================================

function drawCallToAction(doc: PDFKit.PDFDocument, opts: RenderPdfOptions) {
  doc.addPage();
  drawSectionHeader(doc, "Your next step");

  doc
    .fillColor(BRAND.ink2)
    .font("Helvetica")
    .fontSize(11)
    .text(
      "Quantasyte makes the scan above the start, not the end. Three options for ongoing monitoring + audit-ready compliance:",
      { width: contentWidth(doc), lineGap: 3 }
    );

  doc.moveDown(1.2);

  // PRIMARY CTA — connect this repo on the free tier
  drawCtaCard(doc, {
    badge: "RECOMMENDED",
    badgeColor: BRAND.primary,
    title: "Connect this repo — free",
    body:
      "Continuous monitoring on 1 connected GitHub repo, push-triggered scans, email alerts on critical findings, the quantum-readiness PDF (without the FREE watermark), and compliance headline across all six frameworks. 30-day scan history. No credit card. The Quantasyte CLI itself is Apache 2.0 open source — that doesn't change.",
    actionLabel: "Sign up free",
    url: `${HOMEPAGE}/signup`,
  });

  doc.moveDown(0.7);

  // SECONDARY CTA — Need paid features today?
  drawCtaCard(doc, {
    badge: "PAID FEATURES",
    badgeColor: BRAND.gold,
    title: "Need PR comments, CBOM export, or full per-requirement breakdown?",
    body:
      "Multi-repo, PR comments, Slack alerts, full per-requirement breakdown across all 26 requirements × 6 frameworks, CycloneDX CBOM export, FedRAMP POA&M export, Vanta + Drata integrations — these live in paid tiers. We're in beta and payments aren't wired yet, so email us if you need them now.",
    actionLabel: "michael@quantasyte.com",
    url: "mailto:michael@quantasyte.com?subject=Quantasyte%20%E2%80%94%20paid%20features",
  });

  // Cloud share URL CTA when --cloud was used
  if (opts.cloudShareUrl) {
    doc.moveDown(0.7);
    drawCtaCard(doc, {
      badge: "SHAREABLE",
      badgeColor: BRAND.primaryDeep,
      title: "Send this report to a teammate or your CISO",
      body:
        "A read-only dashboard view of this scan is hosted at the URL below for 30 days. No signup required to view. Perfect for forwarding to compliance teams or executives.",
      actionLabel: opts.cloudShareUrl,
      url: opts.cloudShareUrl,
    });
  }
}

function drawCtaCard(
  doc: PDFKit.PDFDocument,
  cta: {
    badge: string;
    badgeColor: string;
    title: string;
    body: string;
    actionLabel: string;
    url: string;
  }
) {
  const x = doc.page.margins.left;
  const w = contentWidth(doc);
  const padding = 14;
  // Reserve space for: badge (12pt), title (14pt + 4pt gap), body, action (16pt)
  const innerWidth = w - padding * 2;
  const titleHeight = doc
    .font("Helvetica-Bold")
    .fontSize(13)
    .heightOfString(cta.title, { width: innerWidth });
  const bodyHeight = doc
    .font("Helvetica")
    .fontSize(10)
    .heightOfString(cta.body, { width: innerWidth, lineGap: 2 });
  const cardHeight = padding * 2 + 14 + 6 + titleHeight + 6 + bodyHeight + 8 + 16;

  const startY = doc.y;
  doc
    .roundedRect(x, startY, w, cardHeight, 6)
    .fillColor(BRAND.tint)
    .fill();
  doc
    .rect(x, startY, 3, cardHeight)
    .fillColor(cta.badgeColor)
    .fill();

  // Badge
  doc
    .fillColor(cta.badgeColor)
    .font("Helvetica-Bold")
    .fontSize(8.5)
    .text(cta.badge, x + padding, startY + padding, {
      characterSpacing: 1.5,
      width: innerWidth,
    });

  // Title
  doc
    .fillColor(BRAND.ink)
    .font("Helvetica-Bold")
    .fontSize(13)
    .text(cta.title, x + padding, doc.y + 4, { width: innerWidth });

  // Body
  doc
    .fillColor(BRAND.ink3)
    .font("Helvetica")
    .fontSize(10)
    .text(cta.body, x + padding, doc.y + 4, {
      width: innerWidth,
      lineGap: 2,
    });

  // Action link
  doc
    .fillColor(cta.badgeColor)
    .font("Helvetica-Bold")
    .fontSize(10)
    .text(`→ ${cta.actionLabel}`, x + padding, doc.y + 6, {
      width: innerWidth,
      link: cta.url,
      underline: false,
    });

  // Move cursor to bottom of card so the next card stacks beneath
  doc.y = startY + cardHeight;
}

// =====================================================================
// Section + subheader helpers
// =====================================================================

function drawSectionHeader(doc: PDFKit.PDFDocument, title: string) {
  // 4pt brand spine + bottom rule, mirrors the deck appendix style.
  const x = doc.page.margins.left;
  const startY = doc.y;
  const titleHeight = 24;

  doc
    .rect(x, startY, 4, titleHeight)
    .fillColor(BRAND.primary)
    .fill();

  doc
    .fillColor(BRAND.ink)
    .font("Helvetica-Bold")
    .fontSize(17)
    .text(title, x + 12, startY + 2, { width: contentWidth(doc) - 12 });

  // Bottom rule
  doc
    .moveTo(x, startY + titleHeight + 6)
    .lineTo(x + contentWidth(doc), startY + titleHeight + 6)
    .lineWidth(0.5)
    .strokeColor(BRAND.rule)
    .stroke();

  doc.y = startY + titleHeight + 14;
}

function drawSubheader(doc: PDFKit.PDFDocument, title: string) {
  doc
    .fillColor(BRAND.primaryDark)
    .font("Helvetica-Bold")
    .fontSize(10)
    .text(title.toUpperCase(), { characterSpacing: 1.8 });
  doc.moveDown(0.3);
}

function drawStatRow(
  doc: PDFKit.PDFDocument,
  cells: { label: string; value: number; color: string; sub?: string }[]
) {
  const x0 = doc.page.margins.left;
  const w = contentWidth(doc);
  const gap = 12;
  const cellWidth = (w - gap * (cells.length - 1)) / cells.length;
  const startY = doc.y;

  cells.forEach((cell, i) => {
    const x = x0 + i * (cellWidth + gap);
    const height = cell.sub ? 76 : 60;
    doc
      .roundedRect(x, startY, cellWidth, height, 4)
      .fillColor(BRAND.tint)
      .fill();
    doc
      .rect(x, startY, cellWidth, 3)
      .fillColor(cell.color)
      .fill();
    doc
      .fillColor(cell.color)
      .font("Helvetica-Bold")
      .fontSize(22)
      .text(String(cell.value), x + 12, startY + 14);
    doc
      .fillColor(BRAND.muted)
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text(cell.label.toUpperCase(), x + 12, startY + 42, {
        width: cellWidth - 24,
        characterSpacing: 1.2,
      });
    if (cell.sub) {
      doc
        .fillColor(BRAND.muted)
        .font("Helvetica")
        .fontSize(8.5)
        .text(cell.sub, x + 12, startY + 56, { width: cellWidth - 24 });
    }
  });

  // Move cursor below the row
  const rowHeight = cells.some((c) => c.sub) ? 76 : 60;
  doc.y = startY + rowHeight + 8;
}

// =====================================================================
// Watermark + footer painted on every page
// =====================================================================

/**
 * Paint the footer + diagonal watermark on the *current* page. Wrapped
 * in save/restore so doc.y, fill color, opacity, and rotation are
 * preserved for the content the caller will draw next.
 *
 * IMPORTANT: every text() call uses { lineBreak: false }. pdfkit's
 * default text() advances doc.y and triggers `pageAdded` if the cursor
 * exceeds the bottom margin — that would recursively trigger this
 * painter. lineBreak: false short-circuits that.
 */
function paintPageChrome(
  doc: PDFKit.PDFDocument,
  opts: RenderPdfOptions
) {
  const w = doc.page.width;
  const h = doc.page.height;
  const date = formatDate(opts.scannedAt);
  const watermark = `FREE · quantasyte.com · ${date}`;
  const noWrap = { lineBreak: false } as const;

  // pdfkit's text() auto-paginates when the cursor crosses the bottom
  // margin — even with lineBreak: false. Footer text lives BELOW the
  // bottom margin (h - 38), which makes auto-pagination unavoidable
  // unless we neuter addPage during chrome painting.
  const origAddPage = doc.addPage.bind(doc);
  (doc as unknown as { addPage: () => unknown }).addPage = () => doc;

  const preservedY = doc.y;

  // Diagonal watermark — translate-based so the rotated text uses a
  // local coordinate system, isolated from doc.y bookkeeping.
  doc.save();
  doc.translate(w / 2, h / 2);
  doc.rotate(-30);
  doc
    .fillColor("#94a3b8")
    .opacity(0.10)
    .font("Helvetica-Bold")
    .fontSize(58);
  doc.text("FREE TIER", -w / 2, -32, {
    ...noWrap,
    width: w,
    align: "center",
    characterSpacing: 8,
  });
  doc.restore();

  // Footer rule
  doc.save();
  doc
    .moveTo(60, h - 46)
    .lineTo(w - 60, h - 46)
    .lineWidth(0.4)
    .strokeColor(BRAND.rule)
    .stroke();
  doc.restore();

  // Footer text
  doc.save();
  doc.fillColor(BRAND.muted).font("Helvetica").fontSize(8).opacity(1);
  doc.text(watermark, 60, h - 38, { ...noWrap, width: 240 });
  doc.text(`Quantasyte CLI v${opts.cliVersion}`, (w - 240) / 2, h - 38, {
    ...noWrap,
    width: 240,
    align: "center",
  });
  doc.restore();

  // Restore doc.y so the chrome painter has no effect on content flow.
  doc.y = preservedY;
  // Restore the real addPage.
  (doc as unknown as { addPage: typeof origAddPage }).addPage = origAddPage;
}

// =====================================================================
// Helpers
// =====================================================================

function contentWidth(doc: PDFKit.PDFDocument): number {
  return doc.page.width - doc.page.margins.left - doc.page.margins.right;
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return "…" + s.slice(s.length - max + 1);
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}
