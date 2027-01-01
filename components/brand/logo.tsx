/** Duas correntes que se encontram: a marca do FLOW Connect. */
export function Mark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#0b4f5c" />
      <path d="M8 26c7 0 7-12 14-12s5 6 10 6" fill="none" stroke="#45d6ac" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M8 15c6 0 8 11 15 11" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="31" cy="27" r="3" fill="#fff" />
    </svg>
  );
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark />
      <span className={`font-display text-lg font-bold tracking-tight ${inverted ? "text-white" : "text-ink"}`}>
        FLOW <span className={inverted ? "text-[#7fe9cb]" : "text-green"}>Connect</span>
      </span>
    </span>
  );
}
