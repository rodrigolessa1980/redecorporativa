import { CalendarPlus, Flag, Lock, Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveCommunity, reportContent, setCommunityRole, setCover } from "../../actions";
import { count } from "@/components/communities/card";
import { Cover } from "@/components/communities/cover";
import { CommunityForm, JoinButton } from "@/components/communities/forms";
import { EventRow } from "@/components/events/row";
import { Feed } from "@/components/feed/feed";
import { composerMe } from "@/components/feed/home";
import { PhotoPicker } from "@/components/profile/editors";
import { buttonClass } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { Select, Submit, TextArea } from "@/components/ui/form";
import { Avatar, Badge, Empty } from "@/components/ui/page";
import { feedPage, read } from "@/lib/social/data";
import { CATEGORIES, labelOf, REASONS } from "@/lib/social/labels";
import type { CommunityDetail, EventPage } from "@/lib/social/types";

export const metadata: Metadata = { title: "Comunidade" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await composerMe();
  const { id } = await params;
  const c = await read<CommunityDetail | null>("get_community", { p_id: id });
  if (!c) notFound();
  const query = { community: id };
  const [posts, agenda] = c.readable ? await Promise.all([feedPage(query), read<EventPage>("list_events", { p_community: id, p_limit: 4 })]) : [null, null];
  const admin = c.role === "admin";
  return (
    <>
      <section className="card overflow-hidden">
        <Cover community={c} className="h-36 sm:h-52" />
        <div className="flex flex-wrap items-start justify-between gap-5 p-5 sm:p-8">
          <div className="max-w-2xl min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-soft">{labelOf(CATEGORIES, c.category)} · {count(c.members)}{c.members_only && <Badge><Lock className="mr-1 size-3.5" aria-hidden="true" />Só participantes leem</Badge>}</p>
            <h1 className="mt-1 text-3xl font-bold break-words sm:text-4xl">{c.name}</h1>
            <p className="mt-3 text-lg leading-relaxed whitespace-pre-wrap">{c.description}</p>
          </div>
          <JoinButton id={c.id} name={c.name} joined={Boolean(c.role)} size="md" />
        </div>
      </section>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <section aria-label="Conversas" className="min-w-0">
          {posts
            ? <Feed key={`${id}-${c.role}`} initial={posts} query={query} me={me} community={{ id, name: c.name, members_only: c.members_only }} compose={Boolean(c.role)}
                empty={{ title: "A conversa começa com alguém", text: c.role ? "Apresente-se ou proponha um assunto." : "Participe para publicar aqui." }} />
            : <Empty title="A conversa é de quem participa">Entre na comunidade para ler e publicar. Você pode sair quando quiser.</Empty>}
        </section>
        <div className="grid grid-cols-1 gap-5">
          {agenda && (agenda.events.length > 0 || c.role) && (
            <section className="card p-5" aria-labelledby="encontros">
              <h2 id="encontros" className="text-lg font-bold">Próximos encontros</h2>
              {agenda.events.length > 0
                ? <ul className="mt-3 grid grid-cols-1 gap-1">{agenda.events.map((e) => <EventRow key={e.id} e={e} />)}</ul>
                : <p className="mt-1.5 text-sm text-soft">Nada marcado ainda. Que tal propor uma data?</p>}
              {c.role && <Link href={`/eventos/novo?comunidade=${id}`} className={`${buttonClass("quiet", "sm")} mt-4`}><CalendarPlus className="size-4 text-accent" aria-hidden="true" />Marcar encontro</Link>}
            </section>
          )}
          {c.rules && <section className="card p-5"><h2 className="text-lg font-bold">Combinados</h2><p className="mt-2 leading-relaxed whitespace-pre-wrap">{c.rules}</p></section>}
          <section className="card p-5" aria-labelledby="participantes">
            <h2 id="participantes" className="text-lg font-bold">Participantes</h2>
            <ul className="mt-3 grid max-h-96 gap-1 overflow-y-auto">
              {c.people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-1.5">
                  <Avatar name={p.name} src={p.avatar} className="size-10 text-sm" />
                  <span className="min-w-0 flex-1"><Link href={`/perfil/${p.id}`} className="font-semibold break-words hover:underline">{p.name}</Link><span className="block text-sm text-soft">{p.role === "admin" ? "Responsável" : p.company}</span></span>
                  {admin && (
                    <FormDialog trigger={<Settings2 className="size-4" aria-hidden="true" />} label={`Função de ${p.name}`} title={`Função de ${p.name}`} action={setCommunityRole}
                      description="Responsáveis editam a comunidade e escolhem outros responsáveis.">
                      <input type="hidden" name="community" value={id} /><input type="hidden" name="user" value={p.id} />
                      <Select label="Função" name="role" defaultValue={p.role} options={[{ value: "member", label: "Participante" }, { value: "admin", label: "Responsável" }]} />
                      <Submit className="justify-self-start">Salvar</Submit>
                    </FormDialog>
                  )}
                </li>
              ))}
            </ul>
          </section>
          {admin ? (
            <section className="card grid justify-items-start gap-3 p-5" aria-labelledby="cuidar">
              <h2 id="cuidar" className="text-lg font-bold">Cuidar da comunidade</h2>
              <CommunityForm community={c} trigger="Editar informações" />
              <PhotoPicker action={setCover} has={Boolean(c.cover)} label="capa" fields={{ community: id }} />
              <FormDialog tone="subtle" trigger="Arquivar" title="Arquivar comunidade?" action={archiveCommunity} description="Ela e as publicações deixam de aparecer para todos. Nada é apagado, mas só quem opera o sistema pode trazer de volta.">
                <input type="hidden" name="community" value={id} /><Submit tone="danger" className="justify-self-start">Arquivar</Submit>
              </FormDialog>
            </section>
          ) : (
            <FormDialog trigger={<><Flag className="size-4" aria-hidden="true" />Denunciar comunidade</>} title="Denunciar comunidade" action={reportContent} description="Sua identidade fica restrita a quem faz a moderação.">
              <input type="hidden" name="type" value="community" /><input type="hidden" name="id" value={id} />
              <Select label="O que aconteceu" name="reason" options={REASONS} />
              <TextArea label="Detalhes" name="details" optional maxLength={500} />
              <Submit className="justify-self-start">Enviar denúncia</Submit>
            </FormDialog>
          )}
        </div>
      </div>
    </>
  );
}
