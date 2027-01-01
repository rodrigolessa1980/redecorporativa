import { Lock } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/page";
import { CATEGORIES, labelOf } from "@/lib/social/labels";
import type { Community } from "@/lib/social/types";
import { Cover } from "./cover";
import { JoinButton } from "./forms";

export const count = (n: number) => `${n} ${n === 1 ? "participante" : "participantes"}`;

export function CommunityCard({ c }: { c: Community }) {
  return (
    <li className="card relative flex flex-col overflow-hidden">
      <Cover community={c} className="h-28" />
      <div className="flex flex-1 flex-col p-5">
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-soft">{labelOf(CATEGORIES, c.category)}<span aria-hidden="true">·</span>{count(c.members)}{c.members_only && <><span aria-hidden="true">·</span><Lock className="size-3.5" aria-hidden="true" />Só participantes leem</>}</p>
        <h2 className="mt-1 text-xl leading-tight font-bold break-words"><Link href={`/comunidades/${c.id}`} className="after:absolute after:inset-0 hover:underline">{c.name}</Link></h2>
        <p className="mt-1.5 line-clamp-2 text-soft">{c.description}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
          <span className="flex -space-x-1.5">{c.faces.map((f) => <Avatar key={f.id} name={f.name} src={f.avatar} className="size-8 text-[0.7rem] ring-2 ring-surface" />)}</span>
          <span className="relative">{c.role ? <span className="text-sm font-semibold text-accent">{c.role === "admin" ? "Você cuida" : "Participando"}</span> : <JoinButton id={c.id} name={c.name} joined={false} />}</span>
        </div>
      </div>
    </li>
  );
}
