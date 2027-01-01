/** The two sung bands in miniature: the high note over the low note, with one syllable in each. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="0" y="0" width="32" height="16" fill="#a3195b" />
      <rect x="0" y="16" width="32" height="16" fill="#23408e" />
      <rect x="5" y="21" width="9" height="5" fill="#fff" />
      <rect x="18" y="6" width="9" height="5" fill="#fff" />
    </svg>
  );
}
