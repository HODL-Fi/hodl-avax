"use client";

import React from "react";
import Image from "next/image";

type InfoTooltipProps = {
  content: string | React.ReactNode;
  className?: string;
};

export default function InfoTooltip({ content, className = "" }: InfoTooltipProps) {
  const [isOpen, setIsOpen] = React.useState(false);

  return (
    <div className={`relative inline-flex ${className}`}>
      <button
        type="button"
        aria-label="More information"
        className="inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-gray-100 cursor-pointer transition-colors"
        onMouseEnter={() => setIsOpen(true)}
        onMouseLeave={() => setIsOpen(false)}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Image src="/icons/info.svg" alt="Info" width={14} height={14} />
      </button>
      {isOpen && (
        <div
          role="tooltip"
          className="absolute left-1/2 top-full z-50 mt-2 w-[240px] -translate-x-1/2 rounded-xl border border-gray-200 bg-white p-3 text-[12px] text-gray-700 shadow-lg"
          onMouseEnter={() => setIsOpen(true)}
          onMouseLeave={() => setIsOpen(false)}
        >
          {typeof content === "string" ? (
            <div>{content}</div>
          ) : (
            content
          )}
        </div>
      )}
    </div>
  );
}
