"use client";

const VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** 1-10 rating as a row of tap targets. Tapping the selected value again clears it. */
export function RatingPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string; // "" or "1".."10"
  onChange: (v: string) => void;
}) {
  const n = value ? Number(value) : 0;
  return (
    <div>
      {/* Not the .label class: its display:block would override flex here. */}
      <div className="mb-1 flex items-baseline justify-between gap-2 text-xs font-medium text-muted">
        <span>{label}</span>
        <span className={n ? "font-semibold text-accent" : "font-normal"}>{n ? `${n}/10` : "not rated"}</span>
      </div>
      <div className="grid grid-cols-10 gap-1" role="radiogroup" aria-label={label}>
        {VALUES.map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={v === n}
            onClick={() => onChange(v === n ? "" : String(v))}
            className={`h-10 rounded-md border text-sm font-medium transition-colors ${
              v === n
                ? "border-accent bg-accent text-white"
                : v < n
                  ? "border-transparent bg-accent-soft text-accent"
                  : "border-border bg-card text-muted hover:text-foreground"
            }`}
          >
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}
