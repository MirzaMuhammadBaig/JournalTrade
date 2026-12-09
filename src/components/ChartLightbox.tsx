"use client";

import { useEffect, useRef } from "react";
import type { ChartMeta } from "@/lib/types";
import { chartUrl } from "@/lib/filters";
import { ChartImg } from "./ChartImg";

type Props = {
  charts: ChartMeta[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
};

/** Full-screen chart viewer: arrow keys / swipe to move between timeframes, Esc to close. */
export function ChartLightbox({ charts, index, onIndex, onClose }: Props) {
  const c = charts[index];
  const touchX = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const prev = () => onIndex((index - 1 + charts.length) % charts.length);
  const next = () => onIndex((index + 1) % charts.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") onIndex((index - 1 + charts.length) % charts.length);
      else if (e.key === "ArrowRight") onIndex((index + 1) % charts.length);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [index, charts.length, onClose, onIndex]);

  useEffect(() => closeRef.current?.focus(), []);

  if (!c) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${c.tf} chart`}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
      onClick={onClose}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null || charts.length < 2) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
      }}
    >
      <div
        className="flex items-center gap-2 px-4 py-3"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="rounded bg-white/15 px-2 py-0.5 text-sm font-semibold">{c.tf}</span>
        <span className="text-xs text-white/60">
          {index + 1} / {charts.length}
        </span>
        <a
          href={chartUrl(c.id)}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto rounded px-2 py-1.5 text-xs text-white/80 hover:bg-white/10"
        >
          Open original
        </a>
        <button ref={closeRef} onClick={onClose} className="rounded px-3 py-1.5 text-sm hover:bg-white/10" aria-label="Close">
          ✕
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4">
        <ChartImg
          key={c.id}
          src={chartUrl(c.id)}
          alt={`${c.tf} chart`}
          width={c.width}
          height={c.height}
          loading="eager"
          className="max-h-full max-w-full object-contain"
          onClick={(e) => e.stopPropagation()}
        />
        {charts.length > 1 && (
          <>
            <button
              aria-label="Previous chart"
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              className="absolute left-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-xl hover:bg-white/20 sm:flex"
            >
              ‹
            </button>
            <button
              aria-label="Next chart"
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              className="absolute right-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-xl hover:bg-white/20 sm:flex"
            >
              ›
            </button>
          </>
        )}
      </div>

      {charts.length > 1 && (
        <div
          className="flex justify-center gap-2 px-4 pb-4"
          style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
          onClick={(e) => e.stopPropagation()}
        >
          {charts.map((x, i) => (
            <button
              key={x.id}
              onClick={() => onIndex(i)}
              className={`rounded px-3 py-1.5 text-xs font-medium ${i === index ? "bg-white text-black" : "bg-white/10 hover:bg-white/20"}`}
            >
              {x.tf}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
