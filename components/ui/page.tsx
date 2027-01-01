export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 text-soft">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card px-6 py-14 text-center">
      <p className="font-display text-xl font-bold">{title}</p>
      {children && <p className="mx-auto mt-2 max-w-md text-soft">{children}</p>}
    </div>
  );
}

const TONES = { green: "bg-mint text-green", amber: "bg-amber-soft text-amber", red: "bg-danger-soft text-danger", gray: "bg-sunken text-soft" };

export function Badge({ tone = "gray", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}>{children}</span>;
}

export const EntityBadge = ({ status }: { status: string }) =>
  status === "active" ? <Badge tone="green">Ativa</Badge> : <Badge>Inativa</Badge>;

/** Lista em cartão: vira blocos no celular, sem rolagem lateral. */
export function List({ children, label }: { children: React.ReactNode; label: string }) {
  return <ul aria-label={label} className="card divide-y divide-line overflow-hidden">{children}</ul>;
}

export function Row({ title, meta, badges, children }: {
  title: React.ReactNode; meta?: React.ReactNode; badges?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 sm:px-6">
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-semibold break-words">{title}</p>
        {meta && <p className="mt-0.5 text-sm break-words text-soft">{meta}</p>}
      </div>
      {badges && <div className="flex flex-wrap gap-1.5">{badges}</div>}
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </li>
  );
}

export const initials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
};

export function Avatar({ name, className = "size-10 text-sm" }: { name: string; className?: string }) {
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-mint font-display font-bold text-green ${className}`}>
      {initials(name)}
    </span>
  );
}
