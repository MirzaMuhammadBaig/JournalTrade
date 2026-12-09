"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { ChartMeta } from "@/lib/types";
import { chartUrl } from "@/lib/filters";
import { ChartImg } from "./ChartImg";

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const STEP = 1.5;

type Props = {
  charts: ChartMeta[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
};

/**
 * Full-screen chart viewer.
 * Phones and tablets (touch): gestures only. Swipe left / right for the next chart,
 * pinch or double-tap to zoom, drag to move around, swipe down to close.
 * Computers (mouse): the same, plus ‹ › and − + ⤢ buttons, wheel zoom and keys
 * (← → to move, + − 0 to zoom, Esc to close). The timeframe tabs work everywhere,
 * and the browser / phone back button also closes the viewer (handled by the page).
 */
export function ChartViewer({ charts, index, onIndex, onClose }: Props) {
  const c = charts[index];
  const many = charts.length > 1;
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Which side the next chart slides in from: 1 = from the right (next), -1 = from the left (previous).
  const [dir, setDir] = useState<1 | -1 | 0>(0);
  const go = (i: number, d: 1 | -1) => {
    setDir(d);
    onIndex((i + charts.length) % charts.length);
  };
  const prev = () => go(index - 1, -1);
  const next = () => go(index + 1, 1);

  // Lock page scroll, focus the dialog, and give focus back to where it was on close.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, []);

  // Fetch the neighbouring charts in the background so ‹ › feels instant.
  useEffect(() => {
    if (!many) return;
    for (const i of [index - 1, index + 1]) {
      const n = charts[(i + charts.length) % charts.length];
      const img = new Image();
      img.src = chartUrl(n.id);
    }
  }, [index, charts, many]);

  // Keep Tab inside the dialog while it is open.
  function trapFocus(e: React.KeyboardEvent) {
    if (e.key !== "Tab" || !dialogRef.current) return;
    const items = dialogRef.current.querySelectorAll<HTMLElement>("button, a[href]");
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  if (!c) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${c.tf} chart, ${index + 1} of ${charts.length}`}
      onKeyDown={trapFocus}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      {/* Keyed by chart so zoom and position reset when you move to another chart. */}
      <ZoomStage
        key={c.id}
        chart={c}
        position={`${index + 1} / ${charts.length}`}
        many={many}
        enter={dir}
        onPrev={prev}
        onNext={next}
        onClose={onClose}
        closeRef={closeRef}
      />

      {many && (
        <div
          className="flex justify-center gap-2 px-4 pt-2"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          {charts.map((x, i) => (
            <button
              key={x.id}
              onClick={() => i !== index && go(i, i > index ? 1 : -1)}
              aria-current={i === index}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
                i === index ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              {x.tf}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type View = { s: number; x: number; y: number };
type Gesture =
  | { kind: "pan"; start: View; px: number; py: number }
  // Not zoomed: sideways = change chart, downwards = close. `axis` locks once the finger moves.
  | { kind: "swipe"; start: View; px: number; py: number; axis: "x" | "y" | null }
  | { kind: "pinch"; start: View; dist: number; mx: number; my: number }
  | null;

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function ZoomStage({
  chart,
  position,
  many,
  enter,
  onPrev,
  onNext,
  onClose,
  closeRef,
}: {
  chart: ChartMeta;
  position: string;
  many: boolean;
  enter: 1 | -1 | 0;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  closeRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 });
  const [smooth, setSmooth] = useState(false); // animate button / double-tap zooms, not finger movement
  const [busy, setBusy] = useState(false); // a gesture is in progress
  const [loaded, setLoaded] = useState(false);
  const [dragDown, setDragDown] = useState(0); // swipe-down-to-close progress, in px
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<Gesture>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const downAt = useRef<{ t: number; x: number; y: number } | null>(null);

  // Track the stage size so the chart always fits the screen, including on rotation.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fitted size of the chart at zoom 1, centred in the stage.
  const fit = box.w && box.h ? Math.min(box.w / chart.width, box.h / chart.height, 2) : 0;
  const bw = chart.width * fit;
  const bh = chart.height * fit;
  const bx = (box.w - bw) / 2;
  const by = (box.h - bh) / 2;

  /** Keeps the chart covering the screen when zoomed, and centred when it is smaller than the screen. */
  function clampView(v: View): View {
    const s = clampNum(v.s, MIN_ZOOM, MAX_ZOOM);
    const W = bw * s;
    const H = bh * s;
    const x = W <= box.w ? (box.w - W) / 2 - bx : clampNum(v.x, box.w - W - bx, -bx);
    const y = H <= box.h ? (box.h - H) / 2 - by : clampNum(v.y, box.h - H - by, -by);
    return { s, x, y };
  }

  /** Zoom to `target`, keeping the point (fx, fy) on the stage still under the finger / cursor. */
  function zoomTo(from: View, target: number, fx: number, fy: number): View {
    const s = clampNum(target, MIN_ZOOM, MAX_ZOOM);
    const k = s / from.s;
    return clampView({ s, x: fx - bx - k * (fx - bx - from.x), y: fy - by - k * (fy - by - from.y) });
  }

  const zoomBy = (factor: number) => {
    setSmooth(true);
    setView((v) => zoomTo(v, v.s * factor, box.w / 2, box.h / 2));
  };
  const reset = () => {
    setSmooth(true);
    setView(clampView({ s: 1, x: 0, y: 0 }));
  };

  const local = (e: { clientX: number; clientY: number }) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // Mouse wheel and trackpad pinch zoom toward the cursor. Needs a non-passive listener to stop page zoom.
  const onWheel = useEffectEvent((e: WheelEvent) => {
    e.preventDefault();
    const p = local(e);
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    setSmooth(false);
    setView((v) => zoomTo(v, v.s * factor, p.x, p.y));
  });
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => onWheel(e);
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);

  // Keyboard: arrows move between charts, + − 0 zoom, Esc closes.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowLeft" && many) onPrev();
    else if (e.key === "ArrowRight" && many) onNext();
    else if (e.key === "+" || e.key === "=") zoomBy(STEP);
    else if (e.key === "-" || e.key === "_") zoomBy(1 / STEP);
    else if (e.key === "0") reset();
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  function startGesture() {
    const pts = [...pointers.current.values()];
    if (pts.length >= 2) {
      const [a, b] = pts;
      gesture.current = { kind: "pinch", start: view, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    } else if (pts.length === 1) {
      const [a] = pts;
      gesture.current =
        view.s > 1.01
          ? { kind: "pan", start: view, px: a.x, py: a.y }
          : { kind: "swipe", start: view, px: a.x, py: a.y, axis: null };
    } else {
      gesture.current = null;
    }
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 1) downAt.current = { t: e.timeStamp, ...p };
    setSmooth(false);
    setBusy(true);
    startGesture();
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!b) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const s = clampNum(g.start.s * (dist / g.dist), MIN_ZOOM, MAX_ZOOM);
      // Keep the chart point that was under the fingers' midpoint under the moving midpoint.
      const qx = (g.mx - bx - g.start.x) / g.start.s;
      const qy = (g.my - by - g.start.y) / g.start.s;
      setView(clampView({ s, x: mx - bx - s * qx, y: my - by - s * qy }));
    } else if (g.kind === "pan") {
      setView(clampView({ s: g.start.s, x: g.start.x + (p.x - g.px), y: g.start.y + (p.y - g.py) }));
    } else {
      const dx = p.x - g.px;
      const dy = p.y - g.py;
      if (!g.axis && Math.hypot(dx, dy) > 8) g.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      // The chart follows the finger as a preview: sideways to change chart, down to close.
      if (g.axis === "x" && many) setView({ s: 1, x: g.start.x + dx, y: g.start.y });
      else if (g.axis === "y") setDragDown(Math.max(0, dy));
    }
  }

  function onPointerEnd(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    const g = gesture.current;
    pointers.current.delete(e.pointerId);

    if (pointers.current.size > 0) {
      startGesture(); // e.g. one finger lifted after a pinch: continue as a pan
      return;
    }
    setBusy(false);
    gesture.current = null;

    if (g?.kind === "swipe") {
      const dx = p.x - g.px;
      const dy = p.y - g.py;
      if (g.axis === "y" && dy > 110) {
        onClose();
        return;
      }
      if (g.axis === "x" && many && Math.abs(dx) > 60) {
        (dx < 0 ? onNext : onPrev)();
        return;
      }
      setSmooth(true);
      setDragDown(0);
      if (g.axis) setView(clampView(g.start)); // not far enough: spring back
    }

    // Double-tap / double-click toggles between fitted and 2.5× at that point.
    const d = downAt.current;
    const isTap = d && e.timeStamp - d.t < 300 && Math.hypot(p.x - d.x, p.y - d.y) < 10;
    if (!isTap) return;
    const lt = lastTap.current;
    if (lt && e.timeStamp - lt.t < 320 && Math.hypot(p.x - lt.x, p.y - lt.y) < 30) {
      lastTap.current = null;
      setSmooth(true);
      setView((v) => (v.s > 1.05 ? clampView({ s: 1, x: 0, y: 0 }) : zoomTo(v, 2.5, p.x, p.y)));
    } else {
      lastTap.current = { t: e.timeStamp, x: p.x, y: p.y };
    }
  }

  const zoomed = view.s > 1.01;
  const iconBtn = "flex h-10 w-10 items-center justify-center rounded-full text-lg hover:bg-white/15 disabled:opacity-30";

  return (
    <>
      <div
        className="flex items-center gap-1 px-3 py-2 sm:px-4"
        style={{ paddingTop: "max(0.5rem, env(safe-area-inset-top))" }}
      >
        <span className="rounded-md bg-white/15 px-2.5 py-1 text-sm font-semibold">{chart.tf}</span>
        {many && <span className="ml-1 text-xs text-white/60">{position}</span>}
        <div className="ml-auto flex items-center gap-0.5">
          <button className={`${iconBtn} pointer-coarse:hidden`} onClick={() => zoomBy(1 / STEP)} disabled={!zoomed} aria-label="Zoom out" title="Zoom out (−)">
            −
          </button>
          <span className={`w-12 text-center text-xs tabular-nums text-white/70 ${zoomed ? "" : "pointer-coarse:hidden"}`} aria-live="polite">
            {view.s.toFixed(view.s < 10 ? 1 : 0)}×
          </span>
          <button className={`${iconBtn} pointer-coarse:hidden`} onClick={() => zoomBy(STEP)} disabled={view.s >= MAX_ZOOM} aria-label="Zoom in" title="Zoom in (+)">
            +
          </button>
          <button className={`${iconBtn} text-sm pointer-coarse:hidden`} onClick={reset} disabled={!zoomed} aria-label="Fit to screen" title="Fit to screen (0)">
            ⤢
          </button>
          <a
            href={chartUrl(chart.id)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${iconBtn} text-sm`}
            aria-label="Open original image in a new tab"
            title="Open original"
          >
            ↗
          </a>
          <button ref={closeRef} className={iconBtn} onClick={onClose} aria-label="Close viewer" title="Close (Esc)">
            ✕
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className={`relative min-h-0 flex-1 select-none overflow-hidden ${zoomed ? (busy ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"}`}
        style={{ touchAction: "none", overscrollBehavior: "contain" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div className={`absolute inset-0 ${enter === 1 ? "viewer-in-next" : enter === -1 ? "viewer-in-prev" : ""}`}>
        <div
          className="absolute inset-0"
          style={{
            transform: dragDown ? `translate3d(0, ${dragDown}px, 0) scale(${Math.max(0.85, 1 - dragDown / 1500)})` : undefined,
            opacity: dragDown ? Math.max(0.35, 1 - dragDown / 320) : undefined,
            transition: dragDown ? "none" : "transform 200ms ease-out, opacity 200ms ease-out",
          }}
        >
        {fit > 0 && (
          <div
            className="absolute"
            style={{
              left: bx,
              top: by,
              width: bw,
              height: bh,
              transformOrigin: "0 0",
              transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})`,
              transition: smooth ? "transform 200ms ease-out" : "none",
              // Promote to a GPU layer only while moving, so the chart re-renders sharp once you stop.
              willChange: busy ? "transform" : "auto",
            }}
          >
            {/* Thumbnail (already cached) shows instantly; the full image fades in over it. */}
            <ChartImg src={chartUrl(chart.id, "thumb")} alt="" draggable={false} loading="eager" className="absolute inset-0 h-full w-full" />
            <ChartImg
              src={chartUrl(chart.id)}
              alt={`${chart.tf} chart`}
              draggable={false}
              loading="eager"
              onLoad={() => setLoaded(true)}
              className={`absolute inset-0 h-full w-full transition-opacity duration-200 ${loaded ? "opacity-100" : "opacity-0"}`}
            />
          </div>
        )}
        </div>
        </div>
        {!loaded && <div className="pointer-events-none absolute right-3 top-3 rounded bg-black/60 px-2 py-1 text-[11px] text-white/80">Loading full size…</div>}

        {many && (
          <>
            <button
              onClick={onPrev}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Previous chart"
              className="absolute left-2 top-1/2 flex h-12 w-12 pointer-coarse:hidden -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl backdrop-blur hover:bg-black/75 sm:left-4"
            >
              ‹
            </button>
            <button
              onClick={onNext}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label="Next chart"
              className="absolute right-2 top-1/2 flex h-12 w-12 pointer-coarse:hidden -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-2xl backdrop-blur hover:bg-black/75 sm:right-4"
            >
              ›
            </button>
          </>
        )}

        <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/50 px-2 py-1 text-[11px] text-white/70">
          {zoomed ? (
            "Drag to move · double-tap to fit"
          ) : (
            <>
              <span className="pointer-coarse:hidden">Scroll or double-click to zoom{many ? " · ← → for next chart" : ""}</span>
              <span className="hidden pointer-coarse:inline">{many ? "Swipe for next chart · " : ""}Pinch to zoom · swipe down to close</span>
            </>
          )}
        </p>
      </div>
    </>
  );
}
