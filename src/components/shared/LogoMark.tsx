/**
 * The WeLinc mark alone (two slanted bars and the slanted L), copied from VRMS's `LogoMark`
 * (the portal's mark) for the sidebar footer strip (spec bms/0031). Filled with `currentColor`.
 */
export default function LogoMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 330 185" className={`w-auto ${className}`} fill="currentColor" aria-hidden="true">
      <polygon points="82,0 144,0 66,183 4,183" />
      <polygon points="177,0 240,0 162,183 100,183" />
      <polygon points="265,0 328,0 268,140 328,140 328,183 187,183" />
    </svg>
  );
}
