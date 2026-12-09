"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { CHART_TFS, type ChartMeta, type ChartTf } from "@/lib/types";
import { compressImage, type CompressedImage } from "@/lib/image";
import { chartUrl, formatBytes } from "@/lib/filters";
import { ChartImg } from "./ChartImg";

/** Pending chart edits, applied when the trade is saved. */
export type ChartChange = { kind: "add"; img: CompressedImage; previewUrl: string } | { kind: "remove" };
export type ChartChanges = Partial<Record<ChartTf, ChartChange>>;

type Props = {
  existing: ChartMeta[];
  changes: ChartChanges;
  onChange: (tf: ChartTf, change: ChartChange | undefined) => void;
};

/**
 * One slot per timeframe. Add a screenshot by tapping a slot (file / gallery
 * picker), dropping a file on it, or pasting from the clipboard: a pasted image
 * fills the slot you last tapped, otherwise the first empty one.
 */
export function ChartSlots({ existing, changes, onChange }: Props) {
  const [busy, setBusy] = useState<Partial<Record<ChartTf, boolean>>>({});
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<ChartTf | null>(null);
  const inputs = useRef<Partial<Record<ChartTf, HTMLInputElement | null>>>({});

  const existingFor = (tf: ChartTf) => existing.find((c) => c.tf === tf);
  const hasImage = (tf: ChartTf) => {
    const ch = changes[tf];
    return ch?.kind === "add" || (!!existingFor(tf) && ch?.kind !== "remove");
  };

  async function accept(tf: ChartTf, file: File | Blob) {
    setError(null);
    setBusy((b) => ({ ...b, [tf]: true }));
    try {
      const img = await compressImage(file);
      const prev = changes[tf];
      if (prev?.kind === "add") URL.revokeObjectURL(prev.previewUrl);
      onChange(tf, { kind: "add", img, previewUrl: URL.createObjectURL(img.thumb) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy((b) => ({ ...b, [tf]: false }));
    }
  }

  function remove(tf: ChartTf) {
    const prev = changes[tf];
    if (prev?.kind === "add") URL.revokeObjectURL(prev.previewUrl);
    onChange(tf, existingFor(tf) ? { kind: "remove" } : undefined);
  }

  // Paste a screenshot from the clipboard (e.g. after Win+Shift+S / Cmd+Ctrl+Shift+4).
  // Only image-only clipboards are taken, so pasting text into a box still works normally.
  const onPastedImage = useEffectEvent((file: File) => {
    const tf = active ?? CHART_TFS.find((x) => !hasImage(x));
    if (!tf) {
      setError("All four chart slots are filled. Tap a slot first to replace it.");
      return;
    }
    void accept(tf, file);
  });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const cd = e.clipboardData;
      if (!cd || cd.getData("text/plain")) return;
      const file = Array.from(cd.files).find((f) => f.type.startsWith("image/"));
      if (!file) return;
      e.preventDefault();
      onPastedImage(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {CHART_TFS.map((tf) => {
          const ch = changes[tf];
          const ex = existingFor(tf);
          const src = ch?.kind === "add" ? ch.previewUrl : ex && ch?.kind !== "remove" ? chartUrl(ex.id, "thumb") : null;
          const isActive = active === tf;
          return (
            <div
              key={tf}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = Array.from(e.dataTransfer.files).find((x) => x.type.startsWith("image/"));
                if (f) void accept(tf, f);
              }}
              className={`relative overflow-hidden rounded-lg border bg-background ${
                isActive ? "border-accent ring-2 ring-accent-soft" : "border-border"
              } ${src ? "" : "border-dashed"}`}
            >
              <div className="flex items-center justify-between px-2.5 pt-2 text-xs">
                <span className="font-semibold">{tf}</span>
                {ch?.kind === "add" && <span className="text-[10px] text-accent">new · {formatBytes(ch.img.full.size)}</span>}
                {ch?.kind === "remove" && <span className="text-[10px] text-sl">removed on save</span>}
              </div>

              <button
                type="button"
                onClick={() => {
                  setActive(tf);
                  inputs.current[tf]?.click();
                }}
                className="block w-full p-2 text-left"
                aria-label={src ? `Replace ${tf} chart` : `Add ${tf} chart`}
              >
                <div className="flex aspect-video items-center justify-center overflow-hidden rounded-md bg-card">
                  {busy[tf] ? (
                    <span className="text-xs text-muted">Compressing…</span>
                  ) : src ? (
                    <ChartImg src={src} alt={`${tf} chart`} className="h-full w-full object-cover" />
                  ) : (
                    <span className="px-2 text-center text-xs leading-snug text-muted">
                      <span className="block text-lg leading-none text-accent">+</span>
                      Add {tf} chart
                    </span>
                  )}
                </div>
              </button>

              {(src || ch?.kind === "remove") && (
                <div className="flex gap-1 px-2 pb-2">
                  {ch?.kind === "remove" ? (
                    <button type="button" onClick={() => onChange(tf, undefined)} className="flex-1 rounded px-2 py-1.5 text-xs text-accent hover:bg-accent-soft">
                      Undo
                    </button>
                  ) : (
                    <button type="button" onClick={() => remove(tf)} className="flex-1 rounded px-2 py-1.5 text-xs text-sl hover:bg-sl/10">
                      Remove
                    </button>
                  )}
                </div>
              )}

              <input
                ref={(el) => {
                  inputs.current[tf] = el;
                }}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = ""; // allow choosing the same file again
                  if (f) void accept(tf, f);
                }}
              />
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-muted">
        Tap a slot to choose an image. On a computer you can also drop a file on a slot, or paste a screenshot with Ctrl+V. Images are compressed before upload.
      </p>
      {error && <p className="mt-2 text-xs text-sl">{error}</p>}
    </div>
  );
}
