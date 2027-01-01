"use client";

import { Check, LoaderCircle, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { followUser } from "@/app/(social)/actions";
import { buttonClass } from "@/components/ui/button";
import { Avatar } from "@/components/ui/page";
import type { DirectoryPerson } from "@/lib/social/types";

export function FollowButton({ id, name, following: initial, size = "sm" }: { id: string; name: string; following: boolean; size?: "sm" | "md" }) {
  const [following, setFollowing] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <span className="grid gap-1">
      <button type="button" aria-pressed={following} aria-label={`Seguir ${name}`} disabled={pending} className={buttonClass(following ? "quiet" : "primary", size)}
        onClick={() => start(async () => {
          const r = await followUser(id, !following).catch(() => ({ error: "Sem conexão." }));
          if (r.error) setError(r.error); else { setError(undefined); setFollowing(!following); }
        })}>
        {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : following ? <Check className="size-4" aria-hidden="true" /> : <UserPlus className="size-4" aria-hidden="true" />}
        {following ? "Seguindo" : "Seguir"}
      </button>
      {error && <span role="alert" className="text-sm text-danger">{error}</span>}
    </span>
  );
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** As habilidades e afinidades que combinam com a busca vêm primeiro e destacadas. */
export function PersonCard({ person, query }: { person: DirectoryPerson; query: string }) {
  const words = fold(query).split(/[^a-z0-9+#.]+/).filter((w) => w.length > 2);
  const tags = [...person.skills, ...person.interests.map((i) => i.name)].map((name) => ({ name, hit: words.some((w) => fold(name).includes(w)) }))
    .sort((a, b) => Number(b.hit) - Number(a.hit));
  return (
    <li className="card relative flex flex-col p-5">
      <div className="flex items-start gap-3.5">
        <Avatar name={person.name} src={person.avatar} className="size-14 text-lg" />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-bold break-words"><Link href={`/perfil/${person.id}`} className="after:absolute after:inset-0 after:rounded-card hover:underline">{person.name}</Link></h2>
          {person.job_title && <p className="mt-0.5 text-sm">{person.job_title}</p>}
          <p className="text-sm text-soft">{[person.company, person.department].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      {tags.length > 0 && (
        <ul aria-label="Habilidades e afinidades" className="mt-4 flex flex-wrap gap-1.5">
          {tags.slice(0, 5).map((t) => <li key={t.name} className={`rounded-full px-2.5 py-1 text-sm ${t.hit ? "bg-tint font-semibold text-accent" : "bg-sunken text-soft"}`}>{t.name}</li>)}
          {tags.length > 5 && <li className="px-1 py-1 text-sm text-soft">e mais {tags.length - 5}</li>}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
        <span className="text-sm font-semibold text-accent">{person.can_help ? "Pode ajudar" : ""}</span>
        {person.mine ? <span className="text-sm text-soft">Você</span> : <span className="relative"><FollowButton id={person.id} name={person.name} following={person.following} /></span>}
      </div>
    </li>
  );
}
