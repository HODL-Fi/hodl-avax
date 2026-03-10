import * as React from "react";
import { Suspense } from "react";
import UgcPreviewClient from "./UgcPreviewClient";

export const dynamic = "force-dynamic";

export default function UgcPreviewPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh px-4 py-6 text-left">
          <div className="mx-auto w-full max-w-[980px] text-[14px] text-gray-600">Loading UGC preview…</div>
        </div>
      }
    >
      <UgcPreviewClient />
    </Suspense>
  );
}

