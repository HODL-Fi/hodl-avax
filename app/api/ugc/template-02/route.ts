import fs from "node:fs/promises";
import path from "node:path";

import QRCode from "qrcode";
import sharp from "sharp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SizeKey = "x" | "farcaster" | "ig_feed" | "ig_story";

const SIZES: Record<SizeKey, { w: number; h: number }> = {
  x: { w: 1200, h: 675 },
  farcaster: { w: 1200, h: 630 },
  ig_feed: { w: 1080, h: 1350 },
  ig_story: { w: 1080, h: 1920 },
};

const TEMPLATE_ORIG = { w: 1080, h: 1350 };
const CONTENT_BOX = { x: 79.5, y: 179.5, w: 921, h: 650, r: 62.5 };

const HEADLINES = {
  h1: "Didn’t sell.\nStill got cash.",
  h2: "Got cash.\nKept my crypto.",
  h3: "Why Offramp\nwhen I can HODL",
  h4: "Got cash.\nKept my crypto.",
} as const;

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

function ellipsize(value: string, maxChars: number) {
  const v = value.trim();
  if (v.length <= maxChars) return v;
  return `${v.slice(0, Math.max(0, maxChars - 1))}…`;
}

function computeCoverTransform(targetW: number, targetH: number) {
  const scale = Math.max(targetW / TEMPLATE_ORIG.w, targetH / TEMPLATE_ORIG.h);
  const scaledW = TEMPLATE_ORIG.w * scale;
  const scaledH = TEMPLATE_ORIG.h * scale;
  const cropX = (scaledW - targetW) / 2;
  const cropY = (scaledH - targetH) / 2;
  return { scale, cropX, cropY };
}

function mapRectToTarget(rect: { x: number; y: number; w: number; h: number }, targetW: number, targetH: number) {
  const { scale, cropX, cropY } = computeCoverTransform(targetW, targetH);
  return {
    x: rect.x * scale - cropX,
    y: rect.y * scale - cropY,
    w: rect.w * scale,
    h: rect.h * scale,
  };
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

async function readOptionalFontBase64() {
  // Try both .ttf and .otf formats, and check both /ugc/fonts/ and /fonts/ directories
  const candidates = [
    // First try public/ugc/fonts/ (preferred location)
    path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Semibold.ttf"),
    path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Bold.ttf"),
    path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Medium.ttf"),
    path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Regular.ttf"),
    path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Semibold.otf"),
    path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Bold.otf"),
    path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Medium.otf"),
    path.join(process.cwd(), "public", "ugc", "fonts", "ClashDisplay-Regular.otf"),
    // Fallback to fonts/ directory (where they currently exist)
    path.join(process.cwd(), "fonts", "ClashDisplay-Semibold.otf"),
    path.join(process.cwd(), "fonts", "ClashDisplay-Bold.otf"),
    path.join(process.cwd(), "fonts", "ClashDisplay-Medium.otf"),
    path.join(process.cwd(), "fonts", "ClashDisplay-Regular.otf"),
  ];

  for (const p of candidates) {
    try {
      const buf = await fs.readFile(p);
      return buf.toString("base64");
    } catch {
      // keep trying
    }
  }
  return null;
}

function buildOverlaySvg(args: {
  targetW: number;
  targetH: number;
  username: string;
  amount: string;
  token: string;
  referralCode: string;
  headline: string;
  fontBase64: string | null;
}) {
  const content = mapRectToTarget(CONTENT_BOX, args.targetW, args.targetH);
  const pad = Math.round(content.w * 0.06);

  const username = ellipsize(normalizeUsername(args.username), 22);
  const referral = ellipsize(args.referralCode.trim() || "REF", 14);
  const amountToken = `${args.amount.trim()} ${args.token.trim()}`.trim();

  const headlineRaw = (args.headline || HEADLINES.h3).trim();
  const headlineLines = headlineRaw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 3);
  const headlineText = headlineLines.join("\n");
  const headlineSize = fitTextSize({
    text: headlineLines.reduce((a, b) => (b.length > a.length ? b : a), ""),
    maxWidthPx: content.w - pad * 2,
    baseSizePx: Math.round(content.h * 0.16),
    minSizePx: Math.round(content.h * 0.09),
  });

  const usernameSize = Math.round(content.h * 0.06);
  const refSize = Math.round(content.h * 0.05);

  const amountSize = Math.round(content.h * 0.08);
  const amountY = content.y + content.h * 0.62;

  // QR: small, top-right of the whole design (not inside the white box).
  const qrMargin = Math.round(Math.min(args.targetW, args.targetH) * 0.03);
  const qrSize = Math.round(Math.min(args.targetW, args.targetH) * 0.075);
  const qrX = args.targetW - qrMargin - qrSize;
  const qrY = qrMargin;

  // Text anchors and positions
  const usernameX = content.x + pad;
  const usernameY = content.y + pad + usernameSize;

  const headlineX = content.x + content.w / 2;
  const headlineY = content.y + content.h * 0.38;

  const refX = content.x + content.w - pad;
  const refY = content.y + content.h - pad;

  // Support both TTF and OTF formats
  const fontFace = args.fontBase64
    ? `
@font-face {
  font-family: 'Clash Display';
  src: url('data:font/opentype;base64,${args.fontBase64}') format('opentype'),
       url('data:font/truetype;base64,${args.fontBase64}') format('truetype');
  font-weight: 600;
  font-style: normal;
}
`
    : "";

  const fontStack = `'Clash Display', ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;

  // NOTE: QR is composited separately; we just reserve space so text doesn't collide.
  return {
    svg: `
<svg xmlns="http://www.w3.org/2000/svg" width="${args.targetW}" height="${args.targetH}" viewBox="0 0 ${args.targetW} ${args.targetH}">
  <style>
    ${fontFace}
    .t { font-family: ${fontStack}; fill: #0A0244; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace; }
  </style>

  <!-- username -->
  <text x="${usernameX}" y="${usernameY}" class="t" font-size="${usernameSize}" font-weight="700">
    ${escapeXml(username)}
  </text>

  <!-- primary headline -->
  <text x="${headlineX}" y="${headlineY}" class="t" font-size="${headlineSize}" font-weight="800" text-anchor="middle" dominant-baseline="middle" style="white-space: pre-line;">
    ${escapeXml(headlineText)}
  </text>

  <!-- supporting amount + token -->
  <text x="${content.x + content.w / 2}" y="${amountY}" class="t" font-size="${amountSize}" font-weight="800" text-anchor="middle" dominant-baseline="middle">
    ${escapeXml(amountToken)}
  </text>

  <!-- referral code (bottom-right) -->
  <text x="${refX}" y="${refY}" class="t mono" font-size="${refSize}" font-weight="700" text-anchor="end" dominant-baseline="alphabetic">
    ${escapeXml(referral)}
  </text>

  <!-- hint: QR reserved area -->
  <rect x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" fill="transparent"/>
</svg>`.trim(),
    qr: { x: Math.round(qrX), y: Math.round(qrY), size: qrSize },
  };
}

async function loadTemplatePng() {
  const p = path.join(process.cwd(), "public", "ugc", "UGC - Template 02.png");
  return await fs.readFile(p);
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const sizeKey = (url.searchParams.get("size") || "ig_feed") as SizeKey;
    const size = SIZES[sizeKey];
    if (!size) {
      return new Response(`Invalid size. Use one of: ${Object.keys(SIZES).join(", ")}`, { status: 400 });
    }

    const username = url.searchParams.get("username") || "anonymous";
    const amount = url.searchParams.get("amount") || "0";
    const token = url.searchParams.get("token") || "";
    const referralCode = url.searchParams.get("ref") || "JOINHODL";
    const headlineKey = (url.searchParams.get("headline") || "h3") as keyof typeof HEADLINES;
    const headlineCustom = url.searchParams.get("headlineText");
    const headline = headlineCustom && headlineCustom.trim() ? headlineCustom : (HEADLINES[headlineKey] ?? HEADLINES.h3);
    const qrUrl = url.searchParams.get("qr") || "https://www.joinhodl.com";

    const templatePng = await loadTemplatePng();
    const fontBase64 = await readOptionalFontBase64();

    // 1) Resize+crop template to target
    const base = sharp(templatePng)
      .resize(size.w, size.h, { fit: "cover", position: "centre" })
      .png();

    // 2) Build overlay SVG (text, pills, etc)
    const overlay = buildOverlaySvg({
      targetW: size.w,
      targetH: size.h,
      username,
      amount,
      token,
      referralCode,
      headline,
      fontBase64,
    });

    // 3) Generate QR png
    const qrPng = await QRCode.toBuffer(qrUrl, {
      type: "png",
      width: overlay.qr.size,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#0A0244",
        light: "#FFFFFF",
      },
    });

    // 4) Composite overlays
    const out = await base
      .composite([
        { input: Buffer.from(overlay.svg), top: 0, left: 0 },
        { input: qrPng, top: overlay.qr.y, left: overlay.qr.x },
      ])
      .toBuffer();

    const headers = new Headers();
    headers.set("Content-Type", "image/png");
    headers.set("Cache-Control", "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800");
    headers.set("X-UGC-Template", "02");
    headers.set("X-UGC-Size", sizeKey);
    headers.set("X-UGC-Font", fontBase64 ? "clash-display" : "fallback");
    // Response typing in Next/DOM libs doesn't accept Node.js Buffer directly; Uint8Array is safe.
    return new Response(new Uint8Array(out), { status: 200, headers });
  } catch (err) {
    console.error("[ugc/template-02] error", err);
    return new Response("UGC render failed", { status: 500 });
  }
}

