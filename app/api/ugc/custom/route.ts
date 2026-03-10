import QRCode from "qrcode";
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";
import { createCanvas, registerFont, loadImage } from "canvas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Helper to get base URL for fetching public assets
function getBaseUrl(req: Request): string {
  const url = new URL(req.url);
  // Use protocol and host from the incoming request
  // Handle production environments where protocol might be missing or incorrect
  let protocol = url.protocol;
  if (!protocol || protocol === ":") {
    // Default to https in production, http in development
    protocol = process.env.NODE_ENV === "production" ? "https:" : "http:";
  }
  // Ensure host is available (fallback to environment variable if needed)
  const host = url.host || process.env.NEXT_PUBLIC_URL?.replace(/^https?:\/\//, "") || "localhost:3000";
  return `${protocol}//${host}`;
}

type SizeKey = "x" | "farcaster" | "ig_feed" | "ig_story";
type ActionKey = "borrow" | "deposit" | "withdraw" | "repayment";

const SIZES: Record<SizeKey, { w: number; h: number }> = {
  x: { w: 1200, h: 675 },
  farcaster: { w: 1200, h: 630 },
  ig_feed: { w: 1080, h: 1350 },
  ig_story: { w: 1080, h: 1920 },
};

const BG_FILES = ["variation-1.svg", "variation-2.svg"] as const;

const COPY_POOLS: Record<ActionKey, string[]> = {
  borrow: [
    "Didn’t sell. Still got cash.",
    "Cash without selling crypto.",
    "Borrowed against my crypto.",
    "Liquidity without liquidation.",
    "Cash unlocked. Crypto untouched.",
    "Used crypto. Kept my position.",
    "No sell. Still liquid.",
    "Asset Rich. Cash Rich.",
    "Cash access. No market exit.",
    "Crypto-backed. Cash unlocked.",
  ],
  deposit: ["Crypto locked. Upside intact.", "Collateral deposited.", "Put my crypto to work.", "Locked in without selling.", "Position secured."],
  withdraw: ["Collateral withdrawn.", "Crypto unlocked.", "Funds released.", "Back in my wallet.", "Position restored."],
  repayment: [
    "Loan repaid.",
    "Debt cleared.",
    "Back in control.",
    "Position settled.",
    "All paid up.",
    "Obligation cleared.",
    "Loan closed.",
    "Repayment complete.",
    "Square again.",
    "Handled. No stress.",
  ],
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeUsername(username: string) {
  const u = username.trim();
  if (!u) return "@anonymous";
  if (u.startsWith("@")) return u;
  return `@${u}`;
}

function pickRandom<T>(arr: T[]) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function formatCopy(raw: string) {
  // Normalize spacing; keep emojis; normalize punctuation a bit.
  let s = raw.replace(/\s+/g, " ").trim();
  if (!s) return "HODL.";
  // Ensure sentence-ending punctuation.
  if (!/[.!?…]$/.test(s)) s = `${s}.`;
  // Sentence-case first letter if it looks like a normal word (don’t clobber emoji).
  s = s.replace(/^([a-z])/, (m) => m.toUpperCase());
  return s;
}

function splitCopyToLines(copy: string) {
  // Prefer breaking on ". " into multiple lines (max 2).
  const normalized = copy.replace(/\. /g, ".\n");
  const lines = normalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length >= 2) return lines.slice(0, 2);
  return [copy];
}

function wrapToTwoLines(text: string, maxCharsPerLine: number) {
  const t = text.trim();
  if (!t) return ["HODL."];
  if (t.length <= maxCharsPerLine) return [t];

  // Try to split at a space close to maxCharsPerLine (but not too early).
  const min = Math.max(6, Math.floor(maxCharsPerLine * 0.55));
  let splitAt = -1;
  for (let i = Math.min(maxCharsPerLine, t.length - 1); i >= min; i--) {
    if (t[i] === " ") {
      splitAt = i;
      break;
    }
  }
  if (splitAt === -1) splitAt = maxCharsPerLine;

  const a = t.slice(0, splitAt).trim();
  const b = t.slice(splitAt).trim();
  if (!b) return [a];
  return [a, b];
}

function fitTextSize(opts: { text: string; maxWidthPx: number; baseSizePx: number; minSizePx: number }) {
  // crude but effective: Latin-ish average glyph width ~= 0.58em for display fonts
  const avgGlyphEm = 0.58;
  const maxCharsAtSize = (sizePx: number) => opts.maxWidthPx / (sizePx * avgGlyphEm);
  let size = opts.baseSizePx;
  const len = Math.max(1, opts.text.length);
  while (size > opts.minSizePx && len > maxCharsAtSize(size)) size -= 2;
  return clamp(size, opts.minSizePx, opts.baseSizePx);
}

async function registerOptionalFont(): Promise<boolean> {
  // Register font with Canvas for text rendering
  const fsCandidates = [
    // First try public/ugc/fonts/ (preferred location for static serving)
    { path: path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Semibold.otf"), family: "Clash Display", weight: "600" },
    { path: path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Bold.otf"), family: "Clash Display", weight: "700" },
    { path: path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Medium.otf"), family: "Clash Display", weight: "500" },
    { path: path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Regular.otf"), family: "Clash Display", weight: "400" },
    // Fallback to fonts/ directory (where they currently exist)
    { path: path.join(process.cwd(), "fonts", "ClashDisplay-Semibold.otf"), family: "Clash Display", weight: "600" },
    { path: path.join(process.cwd(), "fonts", "ClashDisplay-Bold.otf"), family: "Clash Display", weight: "700" },
    { path: path.join(process.cwd(), "fonts", "ClashDisplay-Medium.otf"), family: "Clash Display", weight: "500" },
    { path: path.join(process.cwd(), "fonts", "ClashDisplay-Regular.otf"), family: "Clash Display", weight: "400" },
  ];

  // Try to register font
  for (const candidate of fsCandidates) {
    try {
      await fs.access(candidate.path); // Check if file exists
      registerFont(candidate.path, { family: candidate.family, weight: candidate.weight });
      console.log(`[ugc/custom] Font registered: ${candidate.path}`);
      return true;
    } catch (err) {
      // try next
    }
  }
  
  console.warn(`[ugc/custom] No font found, will use system font fallback`);
  return false;
}

async function loadBgSvg(bgFile: string, baseUrl: string): Promise<Buffer> {
  // Try filesystem first (more reliable)
  const fsPath = path.join(process.cwd(), "public", "ugc", "bg-layer", bgFile);
  try {
    const buf = await fs.readFile(fsPath);
    console.log(`[ugc/custom] Background SVG loaded from filesystem: ${fsPath}`);
    return buf;
  } catch (fsErr) {
    // Fallback to HTTP
    console.log(`[ugc/custom] Background SVG not found in filesystem, trying HTTP: ${baseUrl}/ugc/bg-layer/${bgFile}`);
    const res = await fetch(`${baseUrl}/ugc/bg-layer/${bgFile}`, { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Failed to load background SVG: ${res.status} (tried filesystem and HTTP)`);
    }
    const arrayBuf = await res.arrayBuffer();
    return Buffer.from(arrayBuf);
  }
}

// Render text using Canvas (supports custom fonts)
async function renderTextOverlay(args: {
  targetW: number;
  targetH: number;
  username: string;
  copyLines: string[];
  hasCustomFont: boolean;
}): Promise<Buffer> {
  const w = args.targetW;
  const h = args.targetH;

  // Card geometry
  const cardW = Math.round(w * 0.86);
  const cardH = Math.round(h * 0.44);
  const cardX = Math.round((w - cardW) / 2);
  const cardY = Math.round((h - cardH) / 2);
  const cardR = Math.round(Math.min(cardW, cardH) * 0.08);
  const pad = Math.round(cardW * 0.07);
  const borderW = Math.round(Math.min(cardW, cardH) * 0.055);
  const borderInset = Math.ceil(borderW / 2);
  const cardInnerX = cardX + borderInset;
  const cardInnerY = cardY + borderInset;
  const cardInnerW = cardW - borderInset * 2;
  const cardInnerH = cardH - borderInset * 2;
  const cardInnerR = Math.max(0, cardR - borderInset);

  // Username
  const username = normalizeUsername(args.username);
  const usernameSize = Math.round(cardH * 0.07);
  const usernameX = cardX + pad;
  const usernameY = cardY + pad + usernameSize;

  // Copy
  const maxCopyWidth = cardW - pad * 2;
  const longestLine = args.copyLines.reduce((a, b) => (b.length > a.length ? b : a), "");
  const copySize = fitTextSize({
    text: longestLine,
    maxWidthPx: maxCopyWidth,
    baseSizePx: Math.round(cardH * 0.18),
    minSizePx: Math.round(cardH * 0.11),
  });

  const lineGap = Math.round(copySize * 1.22);
  const copyBlockH = lineGap * (args.copyLines.length - 1) + copySize;
  const copyX = cardX + cardW / 2;
  // Calculate the center Y position of the entire text block
  const copyBlockCenterY = cardY + cardH / 2;
  // Starting Y position for the first line (top of text block + half line height to center it)
  const copyStartY = copyBlockCenterY - (copyBlockH / 2) + (copySize / 2);

  // Create canvas for text overlay (transparent background)
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");

  // Set font
  const fontFamily = args.hasCustomFont ? "Clash Display" : "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
  
  // Draw username
  ctx.fillStyle = "#0A0244";
  ctx.font = `bold ${usernameSize}px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(username, usernameX, usernameY - usernameSize);

  // Draw copy text (centered, multi-line)
  ctx.font = `bold ${copySize}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  args.copyLines.forEach((line, i) => {
    // Each line is positioned at the start Y plus the line gap times the line index
    const y = copyStartY + (i * lineGap);
    ctx.fillText(line, copyX, y);
  });

  return canvas.toBuffer("image/png");
}

// Build SVG overlay for card (no text - text is rendered separately with Canvas)
function buildCardOverlaySvg(args: {
  targetW: number;
  targetH: number;
}) {
  const w = args.targetW;
  const h = args.targetH;

  // Card geometry
  const cardW = Math.round(w * 0.86);
  const cardH = Math.round(h * 0.44);
  const cardX = Math.round((w - cardW) / 2);
  const cardY = Math.round((h - cardH) / 2);
  const cardR = Math.round(Math.min(cardW, cardH) * 0.08);
  const borderW = Math.round(Math.min(cardW, cardH) * 0.055);
  const borderInset = Math.ceil(borderW / 2);
  const cardInnerX = cardX + borderInset;
  const cardInnerY = cardY + borderInset;
  const cardInnerW = cardW - borderInset * 2;
  const cardInnerH = cardH - borderInset * 2;
  const cardInnerR = Math.max(0, cardR - borderInset);

  // QR: keep top-right of whole design
  const qrMargin = Math.round(Math.min(w, h) * 0.03);
  const qrSize = Math.round(Math.min(w, h) * 0.1);
  const qrX = w - qrMargin - qrSize;
  const qrY = qrMargin;

  return {
    svg: `
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <!-- card shadow -->
  <rect x="${cardX + Math.round(cardW * 0.012)}" y="${cardY + Math.round(cardH * 0.02)}" width="${cardW}" height="${cardH}" rx="${cardR}" fill="#000000" opacity="0.20"/>
  <!-- card fill -->
  <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="${cardR}" fill="#FFFFFF" opacity="0.98"/>
  <!-- thick border (kept inside bounds by inset) -->
  <rect x="${cardInnerX}" y="${cardInnerY}" width="${cardInnerW}" height="${cardInnerH}" rx="${cardInnerR}" fill="none" stroke="#0A0244" stroke-width="${borderW}"/>
  <!-- QR reserved area -->
  <rect x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" fill="transparent"/>
</svg>`.trim(),
    qr: { x: qrX, y: qrY, size: qrSize },
  };
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const sizeKey = (url.searchParams.get("size") || "ig_feed") as SizeKey;
    const size = SIZES[sizeKey];
    if (!size) return new Response("Invalid size", { status: 400 });

    const action = (url.searchParams.get("action") || "borrow") as ActionKey;
    const pool = COPY_POOLS[action];
    if (!pool) return new Response("Invalid action", { status: 400 });

    const username = url.searchParams.get("username") || "anonymous";
    const qrUrl = url.searchParams.get("qr") || "https://www.joinhodl.com";

    const bgParam = url.searchParams.get("bg");
    const bgFile =
      bgParam && BG_FILES[Number(bgParam)] ? BG_FILES[Number(bgParam)] : pickRandom([...BG_FILES]);

    const copyTextParam = url.searchParams.get("copyText");
    const copyText = formatCopy(copyTextParam && copyTextParam.trim() ? copyTextParam : pickRandom(pool));

    // If the copy is a single sentence (no ". " split) but still too long, force wrap to 2 lines.
    // We estimate line capacity using the same assumptions as fitTextSize().
    const cardW = Math.round(size.w * 0.86);
    const cardH = Math.round(size.h * 0.44);
    const pad = Math.round(cardW * 0.07);
    const maxCopyWidth = cardW - pad * 2;
    const baseCopySize = Math.round(cardH * 0.18);
    const avgGlyphEm = 0.58;
    const maxCharsPerLine = Math.max(10, Math.floor(maxCopyWidth / (baseCopySize * avgGlyphEm)));

    let copyLines = splitCopyToLines(copyText);
    if (copyLines.length === 1 && copyLines[0].length > maxCharsPerLine) {
      copyLines = wrapToTwoLines(copyLines[0], maxCharsPerLine);
    }

    const baseUrl = getBaseUrl(req);
    console.log(`[ugc/custom] Base URL: ${baseUrl}, Background: ${bgFile}`);
    
    // Register font with Canvas
    const hasCustomFont = await registerOptionalFont();
    
    let bgSvg: Buffer;
    try {
      bgSvg = await loadBgSvg(bgFile, baseUrl);
    } catch (bgErr) {
      console.error(`[ugc/custom] Failed to load background SVG: ${bgFile}`, bgErr);
      throw bgErr;
    }

    const base = sharp(bgSvg).resize(size.w, size.h, { fit: "cover", position: "centre" }).png();
    
    // Build card overlay (SVG - no text)
    const cardOverlay = buildCardOverlaySvg({
      targetW: size.w,
      targetH: size.h,
    });

    // Render text using Canvas (supports custom fonts)
    const textOverlay = await renderTextOverlay({
      targetW: size.w,
      targetH: size.h,
      username,
      copyLines,
      hasCustomFont,
    });

    const qrPng = await QRCode.toBuffer(qrUrl, {
      type: "png",
      width: cardOverlay.qr.size,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0A0244", light: "#FFFFFF" },
    });

    const out = await base
      .composite([
        { input: Buffer.from(cardOverlay.svg), top: 0, left: 0 },
        { input: textOverlay, top: 0, left: 0 },
        { input: qrPng, top: cardOverlay.qr.y, left: cardOverlay.qr.x },
      ])
      .toBuffer();

    const headers = new Headers();
    headers.set("Content-Type", "image/png");
    // For preview work: avoid caching random results.
    headers.set("Cache-Control", "no-store");
    headers.set("X-UGC-Action", action);
    headers.set("X-UGC-Bg", bgFile);
    headers.set("X-UGC-Font", hasCustomFont ? "clash-display" : "fallback");
    // Response typing in Next/DOM libs doesn't accept Node.js Buffer directly; Uint8Array is safe.
    return new Response(new Uint8Array(out), { status: 200, headers });
  } catch (err) {
    console.error("[ugc/custom] error", err);
    // Include error details in response for debugging (remove in production if sensitive)
    const errorMessage = err instanceof Error ? err.message : String(err);
    return new Response(`UGC render failed: ${errorMessage}`, { status: 500 });
  }
}

