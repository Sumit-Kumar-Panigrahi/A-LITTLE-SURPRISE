interface IconProps {
  size?: number;
  className?: string;
}

export function ArrowIcon({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4 12h15M13.5 6.5 19 12l-5.5 5.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ReplayIcon({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5.2 9.1A7.6 7.6 0 1 1 4.8 14" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M4.6 4.8v4.6h4.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function StarDiamond({ size = 10, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" className={className} aria-hidden="true">
      <path d="M6 0.6c.45 3.1 2.3 4.95 5.4 5.4-3.1.45-4.95 2.3-5.4 5.4C5.55 8.3 3.7 6.45.6 6 3.7 5.55 5.55 3.7 6 .6Z" fill="currentColor" />
    </svg>
  );
}
