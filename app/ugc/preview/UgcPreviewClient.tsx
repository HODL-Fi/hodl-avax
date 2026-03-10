"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";

type SizeKey = "x" | "farcaster" | "ig_feed" | "ig_story";
type ActionKey = "borrow" | "deposit" | "withdraw" | "repayment";

const SIZE_LABELS: Record<SizeKey, string> = {
  x: "X / Twitter (1200×675)",
  farcaster: "Farcaster (1200×630)",
  ig_feed: "IG Feed (1080×1350)",
  ig_story: "IG Story (1080×1920)",
};

const ACTION_LABELS: Record<ActionKey, string> = {
  borrow: "Borrow",
  deposit: "Deposit collateral",
  withdraw: "Withdraw collateral",
  repayment: "Repayment",
};

const COPY_POOLS: Record<ActionKey, string[]> = {
  borrow: [
    "Didn’t sell. Still got cash.",
    "Got cash without selling crypto",
    "Borrowed against my crypto",
    "Liquidity NOT liquidation",
    "Cash unlocked. Crypto untouched.",
    "Used crypto. Kept my position.",
    "No sell. Still liquid.",
    "Borrowed. Bags Secured",
    "Cash access. No market exit",
    "Crypto Locked. Cash unlocked",
  ],
  deposit: ["Crypto locked. Upside intact.", "Collateral deposited", "Put my crypto to work", "Locked in without selling", "Position secured"],
  withdraw: ["Collateral withdrawn", "Crypto unlocked", "Funds released", "Back in my wallet", "Position restored"],
  repayment: [
    "Loan repaid",
    "Debt cleared",
    "Back in control",
    "Position settled",
    "All paid up",
    "Obligation cleared",
    "Loan closed",
    "Repayment complete",
    "Square again",
    "Handled. No stress.",
  ],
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

function getParam(sp: URLSearchParams, key: string, fallback: string) {
  const v = sp.get(key);
  if (v == null || v.trim() === "") return fallback;
  return v;
}

function buildUgcUrl(params: {
  size: SizeKey;
  action: ActionKey;
  username: string;
  qr: string;
  copyText: string;
  bg?: string;
  r: string;
}) {
  const qs = new URLSearchParams();
  qs.set("size", params.size);
  qs.set("action", params.action);
  qs.set("username", params.username);
  qs.set("qr", params.qr);
  qs.set("copyText", params.copyText);
  if (params.bg != null && params.bg !== "") qs.set("bg", params.bg);
  qs.set("r", params.r);
  return `/api/ugc/custom?${qs.toString()}`;
}

export default function UgcPreviewClient() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initial = React.useMemo(() => {
    const size = (searchParams.get("size") as SizeKey) || "ig_feed";
    const action = (searchParams.get("action") as ActionKey) || "borrow";
    const normalizedAction: ActionKey = (Object.keys(ACTION_LABELS) as ActionKey[]).includes(action) ? action : "borrow";
    return {
      size: (Object.keys(SIZE_LABELS) as SizeKey[]).includes(size) ? size : "ig_feed",
      action: normalizedAction,
      username: getParam(searchParams, "username", "timothy"),
      qr: getParam(searchParams, "qr", "https://www.joinhodl.com"),
      copyText: getParam(searchParams, "copyText", formatCopy(pickRandom(COPY_POOLS[normalizedAction]))),
      bg: getParam(searchParams, "bg", ""),
      r: getParam(searchParams, "r", String(Date.now())),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [size, setSize] = React.useState<SizeKey>(initial.size);
  const [action, setAction] = React.useState<ActionKey>(initial.action);
  const [username, setUsername] = React.useState(initial.username);
  const [qr, setQr] = React.useState(initial.qr);
  const [copyText, setCopyText] = React.useState(initial.copyText);
  const [bg, setBg] = React.useState(initial.bg);
  const [r, setR] = React.useState(initial.r);

  const ugcUrl = React.useMemo(
    () =>
      buildUgcUrl({
        size,
        action,
        username,
        qr,
        copyText,
        bg,
        r,
      }),
    [size, action, username, qr, copyText, bg, r]
  );

  React.useEffect(() => {
    const qs = new URLSearchParams();
    qs.set("size", size);
    qs.set("action", action);
    qs.set("username", username);
    qs.set("qr", qr);
    qs.set("copyText", copyText);
    if (bg) qs.set("bg", bg);
    qs.set("r", r);
    router.replace(`/ugc/preview?${qs.toString()}`, { scroll: false });
  }, [router, size, action, username, qr, copyText, bg, r]);

  return (
    <div className="min-h-dvh px-4 py-6 text-left">
      <div className="mx-auto w-full max-w-[980px]">
        <div className="flex flex-col gap-2">
          <div className="text-[22px] font-semibold">UGC Preview</div>
          <div className="text-[12px] text-gray-600">We’re using `public/ugc/bg-layer/*` + custom layout.</div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[360px_1fr]">
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <div className="grid gap-3">
              <label className="grid gap-1 text-[12px] text-gray-700">
                Size
                <select
                  className="h-10 rounded-lg border border-gray-200 px-3 text-[14px] outline-none focus:border-gray-400"
                  value={size}
                  onChange={(e) => setSize(e.target.value as SizeKey)}
                >
                  {Object.entries(SIZE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-[12px] text-gray-700">
                Action (copy pool)
                <select
                  className="h-10 rounded-lg border border-gray-200 px-3 text-[14px] outline-none focus:border-gray-400"
                  value={action}
                  onChange={(e) => {
                    const next = e.target.value as ActionKey;
                    setAction(next);
                    setCopyText(formatCopy(pickRandom(COPY_POOLS[next])));
                    setBg(Math.random() < 0.5 ? "0" : "1");
                    setR(String(Date.now()));
                  }}
                >
                  {Object.entries(ACTION_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-[12px] text-gray-700">
                Username
                <input
                  className="h-10 rounded-lg border border-gray-200 px-3 text-[14px] outline-none focus:border-gray-400"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="timothy"
                />
              </label>

              <label className="grid gap-1 text-[12px] text-gray-700">
                Copy text (auto-formatted)
                <textarea
                  className="min-h-[92px] rounded-lg border border-gray-200 px-3 py-2 text-[14px] outline-none focus:border-gray-400"
                  value={copyText}
                  onChange={(e) => setCopyText(formatCopy(e.target.value))}
                  placeholder="Didn’t sell. Still got cash."
                />
              </label>

              <label className="grid gap-1 text-[12px] text-gray-700">
                QR URL
                <input
                  className="h-10 rounded-lg border border-gray-200 px-3 text-[14px] outline-none focus:border-gray-400"
                  value={qr}
                  onChange={(e) => setQr(e.target.value)}
                  placeholder="https://www.joinhodl.com"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="w-full rounded-[14px] border border-gray-300 bg-white px-4 py-3 text-center text-[14px] font-medium text-gray-800"
                  onClick={() => {
                    setCopyText(formatCopy(pickRandom(COPY_POOLS[action])));
                    setR(String(Date.now()));
                  }}
                >
                  Reroll copy
                </button>
                <button
                  type="button"
                  className="w-full rounded-[14px] border border-gray-300 bg-white px-4 py-3 text-center text-[14px] font-medium text-gray-800"
                  onClick={() => {
                    setBg(bg === "0" ? "1" : "0");
                    setR(String(Date.now()));
                  }}
                >
                  Toggle bg
                </button>
              </div>

              <div className="mt-2 grid gap-2">
                <a
                  href={ugcUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full rounded-[14px] bg-[#2200FF] px-4 py-3 text-center text-[14px] font-medium text-white"
                >
                  Open image
                </a>
                <a
                  href={ugcUrl}
                  download={`ugc-${action}-${size}.png`}
                  className="w-full rounded-[14px] border border-gray-300 bg-white px-4 py-3 text-center text-[14px] font-medium text-gray-800"
                >
                  Download PNG
                </a>
                <div className="rounded-lg bg-gray-50 p-2 text-[12px] text-gray-700 break-all">{ugcUrl}</div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <div className="text-[12px] text-gray-600">Live preview</div>
            <div className="mt-3 grid place-items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={ugcUrl}
                alt="UGC preview"
                className="max-h-[80dvh] w-auto max-w-full rounded-xl border border-gray-100 bg-white"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

