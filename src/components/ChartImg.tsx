/* Plain <img> on purpose: charts are already compressed and served with
   year-long cache headers, so Next's image optimiser would only add cost. */
import type { ImgHTMLAttributes } from "react";

export function ChartImg(props: ImgHTMLAttributes<HTMLImageElement>) {
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img loading="lazy" decoding="async" {...props} />;
}
