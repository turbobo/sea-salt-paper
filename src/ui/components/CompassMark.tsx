export function CompassMark() {
  return (
    <svg
      className="compass"
      width="118"
      height="118"
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="60" cy="60" r="44" stroke="currentColor" strokeWidth="1" />
      <circle cx="60" cy="60" r="30" stroke="currentColor" strokeWidth="0.8" strokeDasharray="2 4" />
      <path d="M60 8 L60 112 M8 60 L112 60" stroke="currentColor" strokeWidth="0.8" />
      <path d="M60 32 L68 60 L60 88 L52 60 Z" fill="currentColor" opacity="0.45" />
      <circle cx="60" cy="60" r="3" fill="currentColor" />
    </svg>
  );
}
