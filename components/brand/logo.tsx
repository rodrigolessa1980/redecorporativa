import { useId } from "react";

/** Símbolo da marca, redesenhado em vetor: anel aberto, pessoas ligadas e a onda. Nítido em qualquer tamanho e fundo. */
export function Mark({ className = "size-9" }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--c-cyan)" /><stop offset="1" stopColor="var(--c-blue)" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="var(--c-deep)" />
      <g transform="translate(2.4 2.4) scale(.88)">
        <path d="M18.6 3.2v5.1A11.9 11.9 0 0 0 18.6 31.7v5.1A17 17 0 0 1 18.6 3.2Z" fill={`url(#${id})`}/>
        <path d="M21.4 3.2a17 17 0 0 1 11.5 5.9l-3.9 3.3a11.9 11.9 0 0 0-7.6-4.1ZM21.4 36.8a17 17 0 0 0 9.9-4.3l-3.4-3.8a11.9 11.9 0 0 1-6.5 3Z" fill="var(--c-silver)"/>
        <path d="M12.2 23.4c1.7 4.8 6.8 4.3 11 1.1 4.3-3.3 9.7-4 12.3 1.3-4-2-7-.7-10.5 2-5.3 4.1-12 2.8-12.8-4.400Z" fill={`url(#${id})`}/>
        <path d="m15.5 17.5 4.5-3.8 5 3.2" fill="none" stroke="var(--c-cyan)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx="15.4" cy="17.6" r="2.2" fill="var(--c-cyan)"/>
        <circle cx="20" cy="13.5" r="1.8" fill="var(--c-cyan)"/>
        <circle cx="25.2" cy="17" r="2.2" fill="var(--c-cyan)"/>
      </g>
    </svg>
  );
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark className={inverted ? "size-10" : "size-9"} />
      <span className={`font-display text-lg font-bold tracking-tight ${inverted ? "text-white" : "text-ink"}`}>
        FLOW <span className={inverted ? "text-cyan" : "text-accent"}>Connect</span>
      </span>
    </span>
  );
}
