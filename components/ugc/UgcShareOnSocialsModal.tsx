"use client";

import React from "react";
import Modal from "@/components/ui/Modal";
import useGetUserProfile from "@/hooks/user/useGetUserProfile";
import Image from "next/image";

type SizeKey = "x" | "farcaster" | "ig_feed" | "ig_story";
type ActionKey = "deposit" | "withdraw" | "repayment" | "borrow";

const SIZE_LABELS: Record<SizeKey, string> = {
  x: "X / Twitter (1200×675)",
  farcaster: "Farcaster (1200×630)",
  ig_feed: "IG Feed (1080×1350)",
  ig_story: "IG Story (1080×1920)",
};

const COPY_POOLS: Partial<Record<ActionKey, string[]>> = {
  deposit: ["Crypto locked. Upside intact.", "Collateral deposited.", "Put my crypto to work.", "Locked in without selling.", "Position secured."],
  withdraw: ["Collateral withdrawn.", "Crypto unlocked.", "Funds released.", "Back in my wallet.", "Position restored."],
  repayment: ["Loan repaid.", "Debt cleared.", "Back in control.", "Position settled.", "All paid up.", "Obligation cleared.", "Loan closed.", "Repayment complete.", "Square again.", "Handled. No stress."],
  borrow: ["Didn’t sell. Still got cash.", "Liquidity without liquidation.", "Cash unlocked. Crypto untouched.", "No sell. Still liquid.", "Crypto-backed. Cash unlocked."],
};

function pickRandom<T>(arr: T[]) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function formatCopy(raw: string) {
  let s = raw.replace(/\s+/g, " ").trim();
  if (!s) return "HODL.";
  if (!/[.!?…]$/.test(s)) s = `${s}.`;
  s = s.replace(/^([a-z])/, (m) => m.toUpperCase());
  return s;
}

function buildUgcUrl(params: {
  size: SizeKey;
  action: ActionKey;
  username: string;
  qr: string;
  copyText: string;
  bg: string; // "" | "0" | "1"
  r: string;
}) {
  const qs = new URLSearchParams();
  qs.set("size", params.size);
  qs.set("action", params.action);
  qs.set("username", params.username);
  qs.set("qr", params.qr);
  qs.set("copyText", params.copyText);
  if (params.bg) qs.set("bg", params.bg);
  qs.set("r", params.r);
  return `/api/ugc/custom?${qs.toString()}`;
}

function toAbsoluteUrl(path: string) {
  if (typeof window === "undefined") return path;
  return new URL(path, window.location.origin).toString();
}

function downloadBlob(blob: Blob, filename: string) {
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
}

async function downloadImage(url: string, filename: string) {
  // Prefer fetching blob so browsers reliably download even for dynamic endpoints.
  const res = await fetch(url, { cache: "no-store" });
  const blob = await res.blob();
  downloadBlob(blob, filename);
}

async function shareOrDownloadBlob(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type || "image/png" });
  if (typeof navigator !== "undefined" && typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "HODL UGC" });
      return;
    } catch {
      // user cancelled or share failed -> download fallback
    }
  }
  downloadBlob(blob, filename);
}

async function shareOrDownloadImage(url: string, filename: string) {
  // Best effort:
  // - On mobile browsers that support Web Share w/ files, this opens the native share sheet (user can pick Instagram).
  // - Otherwise we fall back to download.
  const res = await fetch(url, { cache: "no-store" });
  const blob = await res.blob();
  await shareOrDownloadBlob(blob, filename);
}

export default function UgcShareOnSocialsModal({
  open,
  onClose,
  action,
}: {
  open: boolean;
  onClose: () => void;
  action: ActionKey;
}) {
  const { data: profile } = useGetUserProfile();
  const [infoOpen, setInfoOpen] = React.useState(false);

  const [seed] = React.useState(() => {
    const pool = COPY_POOLS[action] ?? ["HODL."];
    return {
      r: String(Date.now()),
      bg: Math.random() < 0.5 ? "0" : "1",
      copyText: formatCopy(pickRandom(pool)),
    };
  });

  const username = React.useMemo(() => {
    const u = (profile?.username || profile?.name || "anonymous").toString().trim();
    return u || "anonymous";
  }, [profile?.name, profile?.username]);

  const qr = "https://www.joinhodl.com";

  const urls = React.useMemo(() => {
    const out: Record<SizeKey, string> = {
      x: buildUgcUrl({ size: "x", action, username, qr, copyText: seed.copyText, bg: seed.bg, r: seed.r }),
      farcaster: buildUgcUrl({ size: "farcaster", action, username, qr, copyText: seed.copyText, bg: seed.bg, r: seed.r }),
      ig_feed: buildUgcUrl({ size: "ig_feed", action, username, qr, copyText: seed.copyText, bg: seed.bg, r: seed.r }),
      ig_story: buildUgcUrl({ size: "ig_story", action, username, qr, copyText: seed.copyText, bg: seed.bg, r: seed.r }),
    };
    return out;
  }, [action, username, seed.bg, seed.copyText, seed.r]);

  // In-memory image cache so switching sizes doesn't re-fetch/re-render from the network.
  // Keyed by URL; stores a blob URL for fast swapping.
  const imgCacheRef = React.useRef(new Map<string, { blob: Blob; objectUrl: string }>());
  const lastUrlSetRef = React.useRef<string>("");
  const [prefetching, setPrefetching] = React.useState(false);

  const [selectedSize, setSelectedSize] = React.useState<SizeKey>("x");
  React.useEffect(() => {
    if (!open) return;
    // Reset size each time this modal opens.
    setSelectedSize("x");
  }, [open]);

  const selectedSrc = urls[selectedSize];
  const [imgLoading, setImgLoading] = React.useState(true);

  // Prefetch all 4 sizes once per unique URL-set (seed/username/action/bg).
  React.useEffect(() => {
    if (!open) return;

    const all = [urls.x, urls.farcaster, urls.ig_feed, urls.ig_story].filter(Boolean);
    const urlSetKey = all.join("|");
    if (lastUrlSetRef.current === urlSetKey) return;
    lastUrlSetRef.current = urlSetKey;

    // Cleanup cache entries not in this new set to avoid leaking blob URLs.
    const keep = new Set(all);
    for (const [url, entry] of imgCacheRef.current.entries()) {
      if (!keep.has(url)) {
        try {
          URL.revokeObjectURL(entry.objectUrl);
        } catch {
          // ignore
        }
        imgCacheRef.current.delete(url);
      }
    }

    let cancelled = false;
    setPrefetching(true);
    Promise.allSettled(
      all.map(async (url) => {
        if (imgCacheRef.current.has(url)) return;
        const res = await fetch(url, { cache: "no-store" });
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        imgCacheRef.current.set(url, { blob, objectUrl });
      })
    ).finally(() => {
      if (cancelled) return;
      setPrefetching(false);
      // If selected is cached, stop showing loading immediately.
      if (imgCacheRef.current.has(selectedSrc)) setImgLoading(false);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, urls.x, urls.farcaster, urls.ig_feed, urls.ig_story]);

  React.useEffect(() => {
    if (!open) return;
    // If we already cached this size, don't show loading.
    setImgLoading(!imgCacheRef.current.has(selectedSrc));
  }, [open, selectedSrc]);

  function openTwitter() {
    const size: SizeKey = "x";
    const url = urls[size];
    const filename = `ugc-${action}-${size}.png`;
    const cached = imgCacheRef.current.get(url);
    if (cached?.blob) {
      downloadBlob(cached.blob, filename);
      return;
    }
    void downloadImage(url, filename);
  }

  function openFarcaster() {
    const size: SizeKey = "farcaster";
    const url = urls[size];
    const filename = `ugc-${action}-${size}.png`;
    const cached = imgCacheRef.current.get(url);
    if (cached?.blob) {
      downloadBlob(cached.blob, filename);
      return;
    }
    void downloadImage(url, filename);
  }

  const canUseTwitterButton = selectedSize === "x";
  const canUseFarcasterButton = selectedSize === "farcaster";
  const canUseInstagramButton = selectedSize === "ig_feed" || selectedSize === "ig_story";

  return (
    <Modal open={open} onClose={onClose} zIndex={70}>
      <div className="space-y-3">
        <div className="relative z-20 flex items-start justify-between">
          <div className="text-[18px] font-semibold">Share on socials</div>
          <div className="relative flex items-center gap-1">
            <button
              type="button"
              aria-label="Info"
              onClick={() => setInfoOpen((v) => !v)}
              className="rounded-full p-2 text-gray-600 hover:bg-gray-100 cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="rounded-full p-2 text-gray-600 hover:bg-gray-100 cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>

            {infoOpen ? (
              <div
                role="tooltip"
                className="absolute right-0 top-full mt-2 z-50 w-[280px] rounded-xl border border-gray-200 bg-white p-3 text-[12px] text-gray-700 shadow-lg"
              >
                <div className="font-semibold text-gray-900">How sharing works</div>
                <div className="mt-1 space-y-1">
                  <div>
                    - <span className="font-medium">X</span>: downloads the X-sized image.
                  </div>
                  <div>
                    - <span className="font-medium">Farcaster</span>: downloads the Farcaster-sized image.
                  </div>
                  <div>
                    - <span className="font-medium">Instagram</span>: downloads for either feed or story.
                  </div>
                  <div>
                    - <span className="font-medium">Download icon</span>: downloads the currently selected size.
                  </div>
                </div>
                <button
                  type="button"
                  className="mt-2 inline-flex rounded-lg bg-gray-100 px-2 py-1 text-[12px] font-medium text-gray-800"
                  onClick={() => setInfoOpen(false)}
                >
                  Got it
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* UGC preview (compact) */}
        <div className="rounded-2xl border border-gray-200 bg-white p-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2">
            {(Object.keys(SIZE_LABELS) as SizeKey[]).map((k) => {
              const active = k === selectedSize;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSelectedSize(k)}
                  className={`flex-shrink-0 rounded-full px-3 py-1 text-[12px] font-medium ${
                    active ? "bg-[#2200FF] text-white" : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {k === "x" ? "X" : k === "farcaster" ? "Farcaster" : k === "ig_feed" ? "IG Feed" : "IG Story"}
                </button>
              );
            })}
          </div>

          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={imgCacheRef.current.get(selectedSrc)?.objectUrl ?? selectedSrc}
              src={imgCacheRef.current.get(selectedSrc)?.objectUrl ?? selectedSrc}
              alt="UGC"
              className="h-[180px] w-full rounded-xl border border-gray-100 object-cover"
              onLoad={() => setImgLoading(false)}
              onError={() => setImgLoading(false)}
            />
            {imgLoading ? (
              <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/70 backdrop-blur-sm">
                <div className="flex items-center gap-2 text-[12px] font-medium text-gray-700">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-300 border-t-gray-800" />
                  Loading…
                </div>
              </div>
            ) : null}
            <button
              type="button"
              aria-label="Download image"
              disabled={imgLoading}
              onClick={async () => {
                const entry = imgCacheRef.current.get(selectedSrc);
                const filename = `ugc-${action}-${selectedSize}.png`;
                if (entry?.blob) return downloadBlob(entry.blob, filename);
                await downloadImage(selectedSrc, filename);
              }}
              className={`absolute bottom-2 right-2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-gray-900 shadow-md backdrop-blur border border-gray-200 ${
                imgLoading ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
              }`}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            </button>
          </div>
          <div className="mt-2 text-[11px] text-gray-600 whitespace-pre-line">
            {`@${username}\n${seed.copyText}`}
          </div>
        </div>

        {/* Social buttons (compact w/ icons) */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={openTwitter}
            aria-label="Share to X / Twitter"
            disabled={!canUseTwitterButton}
            className={`flex items-center justify-center rounded-[14px] bg-white border border-gray-200 px-3 py-3 ${
              canUseTwitterButton ? "cursor-pointer" : "opacity-40 cursor-not-allowed"
            }`}
          >
            <Image src="/socials/twitter.png" alt="X" width={18} height={18} />
          </button>
          <button
            type="button"
            onClick={openFarcaster}
            aria-label="Share to Farcaster"
            className="flex items-center justify-center rounded-[14px] bg-white px-3 py-3 text-gray-900 border border-gray-200"
            disabled={!canUseFarcasterButton}
            aria-disabled={!canUseFarcasterButton}
            style={canUseFarcasterButton ? undefined : ({ opacity: 0.4, cursor: "not-allowed" } as React.CSSProperties)}
          >
            <Image src="/socials/farcaster.svg" alt="Farcaster" width={18} height={18} />
          </button>
          <button
            type="button"
            onClick={async () => {
              // There is no reliable "post to Instagram" web URL.
              // Best we can do is open the native share sheet (on supported mobile browsers),
              // otherwise download the correct IG asset.
              const size: SizeKey = selectedSize;
              const url = urls[size];
              const filename = `ugc-${action}-${size}.png`;
              const cached = imgCacheRef.current.get(url);
              if (cached?.blob) {
                await shareOrDownloadBlob(cached.blob, filename);
                return;
              }
              await shareOrDownloadImage(url, filename);
            }}
            aria-label="Share to Instagram"
            disabled={!canUseInstagramButton}
            aria-disabled={!canUseInstagramButton}
            className={`flex items-center justify-center rounded-[14px] bg-white px-3 py-3 text-gray-900 border border-gray-200 ${
              canUseInstagramButton ? "cursor-pointer" : "opacity-40 cursor-not-allowed"
            }`}
          >
            <Image src="/socials/instagram.png" alt="Instagram" width={18} height={18} />
          </button>
        </div>

        {prefetching ? (
          <div className="text-[11px] text-gray-500">Caching sizes…</div>
        ) : null}

        <button type="button" className="w-full rounded-[14px] bg-gray-200 px-4 py-3 text-[14px] font-medium cursor-pointer" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}

