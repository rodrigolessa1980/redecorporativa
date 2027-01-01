import { Building2, CalendarHeart, GraduationCap, HandHelping, Lock, Mail, MapPin, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FlowArt } from "@/components/brand/flow-art";
import { Feed } from "@/components/feed/feed";
import { composerMe } from "@/components/feed/home";
import { FollowButton } from "@/components/profile/people";
import { ProfileMenu } from "@/components/profile/profile-menu";
import { buttonClass } from "@/components/ui/button";
import { Avatar } from "@/components/ui/page";
import { feedPage, read } from "@/lib/social/data";
import { INTERESTS, ITEMS, labelOf, tenure } from "@/lib/social/labels";
import type { Profile } from "@/lib/social/types";

export const metadata: Metadata = { title: "Perfil" };

const Tags = ({ label, items }: { label: string; items: string[] }) => items.length === 0 ? null : (
  <div>
    <h3 className="text-sm font-semibold text-soft">{label}</h3>
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {items.map((t) => <li key={t}><Link href={`/pessoas?q=${encodeURIComponent(t)}`} className="inline-flex min-h-8 items-center rounded-full bg-tint px-3 text-sm font-semibold text-accent hover:underline">{t}</Link></li>)}
    </ul>
  </div>
);
const Reserved = () => <p className="flex items-center gap-2 text-soft"><Lock className="size-4" aria-hidden="true" />Esta parte é reservada.</p>;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await composerMe();
  const { id } = await params;
  const p = await read<Profile | null>("get_profile", { p_user: id });
  if (!p) notFound();
  const query = { author: id };
  const posts = await feedPage(query);
  const first = (p.nickname || p.name).split(" ")[0];
  const work = p.professional, life = p.personal;
  const edit = (hash: string) => p.mine && <Link href={`/configuracoes/perfil#${hash}`} className={buttonClass("quiet", "sm")}>Preencher</Link>;
  return (
    <>
      <section className="card overflow-hidden">
        <div className="relative isolate h-32 overflow-hidden bg-deep sm:h-44"><FlowArt className="absolute inset-y-0 right-0 -z-10 h-full w-full sm:w-3/5 sm:[mask-image:linear-gradient(to_right,transparent,black_60%)]" /></div>
        <div className="px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Avatar name={p.name} src={p.avatar} className="relative -mt-14 size-28 text-4xl ring-4 ring-surface sm:-mt-16 sm:size-32" />
            <div className="flex items-start gap-2">
              {p.mine
                ? <Link href="/configuracoes/perfil" className={buttonClass("quiet")}><Pencil className="size-4" aria-hidden="true" />Editar perfil</Link>
                : <><FollowButton id={p.id} name={p.name} following={p.following} size="md" /><ProfileMenu id={p.id} name={p.name} /></>}
            </div>
          </div>
          <h1 className="mt-4 text-3xl font-bold break-words sm:text-4xl">{p.name}</h1>
          {p.nickname && <p className="mt-1 text-soft">Pode chamar de {p.nickname}</p>}
          {p.job_title && <p className="mt-1 text-lg">{p.job_title}</p>}
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-soft *:flex *:items-center *:gap-1.5">
            <li><Building2 className="size-4" aria-hidden="true" />{[p.company, p.department].filter(Boolean).join(" · ")}</li>
            {(p.branch || p.city) && <li><MapPin className="size-4" aria-hidden="true" />{[p.branch, p.city && `${p.city}${p.state ? `, ${p.state}` : ""}`].filter(Boolean).join(" em ")}</li>}
            {work?.hired_on && <li><CalendarHeart className="size-4" aria-hidden="true" />{tenure(work.hired_on)}</li>}
            {p.email && <li><Mail className="size-4" aria-hidden="true" /><a href={`mailto:${p.email}`} className="break-all underline-offset-2 hover:underline">{p.email}</a>{p.mine && <span className="text-sm">(só você vê, se não escolher mostrar)</span>}</li>}
          </ul>
          {!p.mine && p.following && p.follows_me && <p className="mt-3 text-sm font-semibold text-accent">Vocês são conexões</p>}
          {p.bio && <p className="mt-5 max-w-2xl text-lg leading-relaxed whitespace-pre-wrap">{p.bio}</p>}
        </div>
      </section>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <section className="card grid content-start gap-5 p-5 sm:p-6" aria-labelledby="trabalho">
            <h2 id="trabalho" className="text-xl font-bold">Vida profissional</h2>
            {!work ? <Reserved /> : (
              <>
                {work.can_help && (
                  <p className="flex gap-3 rounded-2xl bg-tint p-4"><HandHelping className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
                    <span><span className="font-semibold">{p.mine ? "Você se dispõe" : `${first} se dispõe`} a ajudar</span>{work.help_topics && <span className="mt-0.5 block">{work.help_topics}</span>}</span></p>
                )}
                <Tags label="Habilidades" items={work.skills} />
                {work.items.length > 0 && (
                  <ul className="grid gap-3.5">
                    {work.items.map((i, n) => (
                      <li key={n} className="flex gap-3"><GraduationCap className="mt-0.5 size-5 shrink-0 text-soft" aria-hidden="true" />
                        <span><span className="block font-semibold">{i.title}</span><span className="text-sm text-soft">{[labelOf(ITEMS, i.kind), i.place, i.year].filter(Boolean).join(" · ")}</span></span></li>
                    ))}
                  </ul>
                )}
                {!work.can_help && !work.skills.length && !work.items.length && <><p className="text-soft">{p.mine ? "Conte o que você sabe fazer. É assim que colegas encontram você." : `${first} ainda não contou.`}</p>{edit("profissional")}</>}
              </>
            )}
          </section>
          <section className="card grid content-start gap-5 p-5 sm:p-6" aria-labelledby="vida">
            <h2 id="vida" className="text-xl font-bold">Vida pessoal</h2>
            {!life ? <Reserved /> : life.interests.length === 0
              ? <><p className="text-soft">{p.mine ? "Esportes, hobbies, jogos: conte só o que quiser." : `${first} ainda não contou.`}</p>{edit("pessoal")}</>
              : INTERESTS.map((k) => <Tags key={k.value} label={k.label} items={life.interests.filter((i) => i.kind === k.value).map((i) => i.name)} />)}
          </section>
        </div>
        <section aria-labelledby="publicacoes" className="min-w-0">
          <h2 id="publicacoes" className="mb-4 text-xl font-bold">Publicações</h2>
          <Feed key={id} initial={posts} query={query} me={me} compose={p.mine}
            empty={{ title: p.mine ? "Você ainda não publicou" : `${first} ainda não publicou`, text: p.mine ? "Quando quiser, conte algo acima." : "Ou publicou só para outras pessoas." }} />
        </section>
      </div>
    </>
  );
}
