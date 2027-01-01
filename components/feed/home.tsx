import { EventRow } from "@/components/events/row";
import { ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { Cover } from "@/components/communities/cover";
import { count } from "@/components/communities/card";
import { buttonClass } from "@/components/ui/button";
import { Avatar } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { feedPage, myProfile, read } from "@/lib/social/data";
import type { Community, EventPage, Person, Space } from "@/lib/social/types";
import { Feed } from "./feed";
import type { Me } from "./composer";

export async function composerMe(): Promise<Me> {
  const [me, profile] = await Promise.all([requireMember(), myProfile()]);
  return { user_id: me.user_id, display_name: me.display_name, avatar: profile.avatar, branch: me.branch, department: me.department };
}

const TABS = [["/inicio", "Geral"], ["/pessoal", "Vida pessoal"], ["/profissional", "Vida profissional"]] as const;
const EMPTY = {
  "/inicio": { title: "Ainda está quieto por aqui", text: "Conte algo seu acima ou entre em uma comunidade para começar." },
  "/pessoal": { title: "Nenhuma história pessoal ainda", text: "Um passeio, uma receita, uma corrida: o que você quiser dividir." },
  "/profissional": { title: "Nada profissional por enquanto", text: "Compartilhe um aprendizado, um projeto ou uma recomendação." },
};

/** Mesmo feed com três recortes. As sugestões ficam ao lado no computador e abaixo no celular. */
export async function Home({ path, space, children }: { path: (typeof TABS)[number][0]; space?: Space; children?: React.ReactNode }) {
  const session = await requireMember();
  const [me, page, side, agenda] = await Promise.all([
    composerMe(), feedPage({ space }), read<{ people: (Person & { common: string[] })[]; communities: Community[] }>("suggestions"),
    read<EventPage>("list_events", { p_limit: 3 }),
  ]);
  const admin = Object.keys(session.permissions).length > 0;
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0">
        {children}
        <Feed key={path} initial={page} query={{ space }} me={me} empty={EMPTY[path]}>
          <nav aria-label="Filtrar publicações" className="flex gap-1 border-b border-line">
            {TABS.map(([href, label]) => (
              <Link key={href} href={href} aria-current={href === path ? "page" : undefined}
                className="-mb-px inline-flex min-h-11 items-center border-b-3 border-transparent px-3 font-semibold text-soft hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-ink sm:px-4">{label}</Link>
            ))}
          </nav>
        </Feed>
      </div>
      <aside aria-label="Sugestões" className="grid grid-cols-1 content-start gap-5">
        {admin && session.aal === "aal1" && (
          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-bold"><ShieldCheck className="size-5 text-accent" aria-hidden="true" />Segunda etapa</h2>
            <p className="mt-1.5 mb-4 text-sm text-soft">Para alterar dados administrativos, confirme o código do seu aplicativo autenticador.</p>
            <Link href="/configuracoes/seguranca" className={buttonClass("quiet", "sm")}>Confirmar agora</Link>
          </section>
        )}
        {agenda.events.length > 0 && (
          <section className="card p-5" aria-labelledby="agenda">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="agenda" className="text-lg font-bold">Próximos eventos</h2>
              <Link href="/eventos" className="text-sm font-semibold text-accent hover:underline">Ver agenda</Link>
            </div>
            <ul className="mt-3 grid grid-cols-1 gap-1">{agenda.events.map((e) => <EventRow key={e.id} e={e} />)}</ul>
          </section>
        )}
        <section className="card p-5" aria-labelledby="afins">
          <h2 id="afins" className="text-lg font-bold">Pessoas com afinidades</h2>
          {side.people.length === 0
            ? <p className="mt-1.5 text-sm text-soft">Conte seus interesses e habilidades <Link href="/configuracoes/perfil#pessoal" className="font-semibold text-accent underline">no seu perfil</Link> para encontrar quem tem algo em comum com você.</p>
            : (
              <ul className="mt-3 grid gap-1">
                {side.people.map((p) => (
                  <li key={p.id}>
                    <Link href={`/perfil/${p.id}`} className="-mx-2 flex items-center gap-3 rounded-xl p-2 hover:bg-sunken">
                      <Avatar name={p.name} src={p.avatar} className="size-11" />
                      <span className="min-w-0"><span className="block font-semibold">{p.name}</span><span className="block text-sm text-soft">{p.common.join(", ")}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </section>
        {side.communities.length > 0 && (
          <section className="card p-5" aria-labelledby="sugeridas">
            <h2 id="sugeridas" className="text-lg font-bold">Comunidades para conhecer</h2>
            <ul className="mt-3 grid gap-1">
              {side.communities.map((c) => (
                <li key={c.id}>
                  <Link href={`/comunidades/${c.id}`} className="-mx-2 flex items-center gap-3 rounded-xl p-2 hover:bg-sunken">
                    <Cover community={c} className="size-11 shrink-0 rounded-xl" />
                    <span className="min-w-0"><span className="block font-semibold break-words">{c.name}</span><span className="flex items-center gap-1 text-sm text-soft"><Users className="size-3.5" aria-hidden="true" />{count(c.members)}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
