"use client";

import type { TextareaHTMLAttributes } from "react";

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onChange: (v: string) => void;
};

/** A textarea that grows with its content, so long notes never get clipped. */
export function GrowTextarea({ value, onChange, className, ...rest }: Props) {
  // Mirror the placeholder when empty so a long hint is never clipped on narrow screens.
  const mirror = value || rest.placeholder || "";
  return (
    <div className={`grow-wrap ${className ?? ""}`} data-value={mirror}>
      <textarea rows={1} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />
    </div>
  );
}
