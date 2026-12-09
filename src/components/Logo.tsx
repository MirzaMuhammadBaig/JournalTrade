/**
 * The app mark: three rising candlesticks on a blue-to-violet tile.
 * Same artwork as app/icon.svg (browser tab) and the generated PNG icons.
 * Rendered once in the header, so the fixed gradient ids cannot clash.
 */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <span className="logo-glow" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Trade Journal" className="relative block">
        <defs>
          <linearGradient id="tj-logo-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3b82f6" />
            <stop offset="0.55" stopColor="#6366f1" />
            <stop offset="1" stopColor="#a855f7" />
          </linearGradient>
          <radialGradient id="tj-logo-shine" cx="0.25" cy="0.15" r="0.85">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.38" />
            <stop offset="0.6" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="64" height="64" rx="15" fill="url(#tj-logo-bg)" />
        <rect width="64" height="64" rx="15" fill="url(#tj-logo-shine)" />
        <g stroke="#ffffff" strokeWidth="3" strokeLinecap="round">
          <line x1="18" y1="29" x2="18" y2="34" />
          <line x1="18" y1="46" x2="18" y2="51" />
          <line x1="32" y1="21" x2="32" y2="45" />
          <line x1="46" y1="13" x2="46" y2="37" />
        </g>
        <rect x="13" y="34" width="10" height="12" rx="2.5" fill="#ffffff" fillOpacity="0.6" />
        <rect x="27" y="26" width="10" height="13" rx="2.5" fill="#ffffff" />
        <rect x="41" y="18" width="10" height="13" rx="2.5" fill="#ffffff" />
      </svg>
    </span>
  );
}
