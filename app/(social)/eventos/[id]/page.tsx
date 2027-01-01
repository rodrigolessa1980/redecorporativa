import { BadgeCheck, CalendarArrowDown, CalendarDays, Flag, Globe2, MapPin, Pencil, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelEvent, deleteEventDraft, reportContent } from "../../actions";
import { Cover } from "@/components/communities/cover";
import { Answer } from "@/components/events/answer";
import { DateTile, goingText } from "@/components/events/row";
import { Comments } from "@/components/feed/comments";
import { composerMe } from "@/components/feed/home";
import { buttonClass } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { Select, Submit, TextArea } from "@/components/ui/form";
import { Avatar, Badge } from "@/components/ui/page";
import { read } from "@/lib/social/data";
import { hours, longDay } from "@/lib/social/dates";
import { AUDIENCE_SEEN, CATEGORIES, labelOf, REASONS } from "@/lib/social/labels";
import type { EventDetail } from "@/lib/social/types";

export const metadata: Metadata = { title: "Evento" };

const Fact = ({ Icon, children }: { Icon: typeof MapPin; children: React.ReactNode }) => (
  <li className="flex items-start gap-3"><Icon className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" /><div className="min-w-0 break-words">{children}</div></li>
);

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await composerMe();
  const e = await read<EventDetail | null>("get_event", { p_id: (await params).id });
  if (!e) notFound();
  const going = e.people.filter((p) => p.status === "going");
  const others = [["waitlist", "Lista de espera"], ["maybe", "Talvez"]] as const;
  const left = e.capacity === null ? null : Math.max(e.capacity - e.going, 0);
  const link = /^https:\/\/\S+$/.test(e.location);
  return (
    <>
      <section className="card overflow-hidden">
        <Cover community={e} bucket="events" large className="h-44 sm:h-72" />
        <div className="flex flex-wrap gap-x-6 gap-y-4 p-5 pt-0 sm:flex-nowrap sm:p-8 sm:pt-0">
          <div className="relative -mt-10 w-full sm:w-auto"><DateTile e={e} size="lg" /></div>
          <div className="min-w-0 flex-1 sm:pt-5">
            <p className="flex flex-wrap items-center gap-2 text-soft">
              {e.status === "cancelled" && <Badge tone="red">Cancelado</Badge>}{e.status === "draft" && <Badge tone="amber">Rascunho: só você vê</Badge>}{e.status === "done" && <Badge>Concluído</Badge>}
              {e.official && <Badge tone="good"><BadgeCheck className="mr-1 size-4" aria-hidden="true" />Oficial</Badge>}
              <span>{labelOf(CATEGORIES, e.category)}{e.community && <> em <Link href={`/comunidades/${e.community.id}`} className="font-semibold text-ink hover:underline">{e.community.name}</Link></>}</span>
            </p>
            <h1 className="mt-1 text-3xl font-bold break-words sm:text-4xl">{e.title}</h1>
            <p className="mt-2 text-soft">{e.official ? <>Por <span className="font-semibold text-ink">{e.company}</span></> : e.organizer
              ? <>Organizado por <Link href={`/perfil/${e.organizer.id}`} className="font-semibold text-ink hover:underline">{e.organizer.name}</Link>, {e.organizer.company}</> : "Quem organizou não está mais por aqui"}</p>
          </div>
        </div>
      </section>

      {e.status === "cancelled" && (
        <section className="mt-6 rounded-card bg-danger-soft p-5 text-danger sm:p-6" aria-labelledby="cancelado"><h2 id="cancelado" className="text-lg font-bold">Este evento foi cancelado</h2><p className="mt-1 break-words whitespace-pre-wrap">{e.cancel_reason}</p></section>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid gap-5 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
          {(e.can_answer || e.status === "scheduled" || e.status === "done") && (
            <section className="card p-5 sm:p-6" aria-labelledby="resposta">
              <h2 id="resposta" className="text-xl font-bold">{e.can_answer ? "Você vai?" : e.status === "done" ? "Já aconteceu" : e.started ? "Está acontecendo agora" : "Presenças"}</h2>
              {e.can_answer && <div className="mt-4"><Answer e={{ id: e.id, mine: e.mine, position: e.position, promoted: e.promoted, changed: e.changed, capacity: e.capacity, going: e.going, waitlist: e.waitlist }} /></div>}
              {left !== null && e.status === "scheduled" && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="flex items-baseline justify-between gap-3"><span className="font-semibold">{left === 0 ? "Vagas preenchidas" : left === 1 ? "1 vaga livre" : `${left} vagas livres`}</span><span className="text-sm text-soft">{e.going} de {e.capacity}</span></p>
                  <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (e.going / e.capacity!) * 100)}%` }} /></div>
                  {e.waitlist > 0 && <p className="mt-2 text-sm text-soft">{e.waitlist} {e.waitlist === 1 ? "pessoa" : "pessoas"} na lista de espera</p>}
                </div>
              )}
            </section>
          )}
          <section className="card p-5 sm:p-6" aria-labelledby="dados">
            <h2 id="dados" className="sr-only">Quando e onde</h2>
            <ul className="grid gap-4">
              <Fact Icon={CalendarDays}><p className="font-semibold">{longDay(e)}</p><p className="text-soft">{hours(e)}</p></Fact>
              <Fact Icon={MapPin}>{link ? <a href={e.location} target="_blank" rel="noopener noreferrer" className="font-semibold break-all text-accent underline">{e.location}</a> : <p className="font-semibold">{e.location}</p>}</Fact>
              <Fact Icon={Globe2}><p>{e.community ? (e.community.members_only ? "Só participantes da comunidade" : "Todo o grupo") : AUDIENCE_SEEN[e.audience]}</p></Fact>
            </ul>
            {e.status === "scheduled" && <a href={`/eventos/${e.id}/agenda.ics`} download className={`${buttonClass("quiet", "sm")} mt-5`}><CalendarArrowDown className="size-4.5 text-accent" aria-hidden="true" />Pôr na minha agenda</a>}
          </section>
          {(e.can_edit || e.can_cancel) ? (
            <section className="card flex flex-wrap items-start gap-2 p-5 sm:p-6" aria-labelledby="organizar">
              <h2 id="organizar" className="mb-1 w-full text-lg font-bold">Organizar</h2>
              {e.can_edit && <Link href={`/eventos/${e.id}/editar`} className={buttonClass(e.status === "draft" ? "primary" : "quiet", "sm")}><Pencil className="size-4" aria-hidden="true" />{e.status === "draft" ? "Revisar e publicar" : "Editar"}</Link>}
              {e.can_cancel && (
                <FormDialog tone="subtle" trigger="Cancelar evento" title="Cancelar evento?" action={cancelEvent} description="Não dá para desfazer. Quem respondeu vê o aviso com o motivo.">
                  <input type="hidden" name="event" value={e.id} /><TextArea label="Motivo" name="reason" minLength={5} maxLength={500} />
                  <Submit tone="danger" className="justify-self-start">Cancelar evento</Submit>
                </FormDialog>
              )}
              {e.status === "draft" && e.organizing && (
                <FormDialog tone="subtle" trigger="Excluir rascunho" title="Excluir rascunho?" action={deleteEventDraft} description="Não dá para desfazer."><input type="hidden" name="event" value={e.id} /><Submit tone="danger" className="justify-self-start">Excluir</Submit></FormDialog>
              )}
            </section>
          ) : null}
        </div>

        <div className="grid min-w-0 gap-5 lg:col-start-1 lg:row-start-1">
          <section className="card p-5 sm:p-7" aria-labelledby="descricao"><h2 id="descricao" className="text-xl font-bold">Sobre</h2><p className="mt-2 leading-relaxed break-words whitespace-pre-wrap">{e.description}</p>
            {e.rules && <><h3 className="mt-6 text-lg font-bold">Combinados</h3><p className="mt-1.5 leading-relaxed break-words whitespace-pre-wrap">{e.rules}</p></>}
          </section>
          {e.status !== "draft" && (
            <section className="card p-5 sm:p-7" aria-labelledby="participantes">
              <h2 id="participantes" className="flex items-center gap-2 text-xl font-bold"><Users className="size-5 text-accent" aria-hidden="true" />{e.status === "done" ? (e.going === 1 ? "1 pessoa confirmou" : `${e.going} pessoas confirmaram`) : goingText(e.going)}</h2>
              {going.length > 0 && <People label="Quem vai" people={going} />}
              {others.map(([status, label]) => {
                const people = e.people.filter((p) => p.status === status);
                return people.length > 0 && <div key={status} className="mt-5 border-t border-line pt-4"><h3 className="font-bold">{label} <span className="font-normal text-soft">(só quem organiza vê)</span></h3><People label={label} people={people} /></div>;
              })}
              {e.can_answer && <p className="mt-4 text-sm text-soft">Quem confirma aparece aqui para todos que podem ver o evento.</p>}
            </section>
          )}
          {e.status !== "draft" && (
            <section className="card p-5 sm:p-7" aria-labelledby="conversa"><h2 id="conversa" className="mb-4 text-xl font-bold">Conversa</h2><Comments on="event" post={e.id} me={me} canReply={e.status !== "cancelled"} /></section>
          )}
          {!e.organizing && (
            <div><FormDialog trigger={<><Flag className="size-4" aria-hidden="true" />Denunciar evento</>} title="Denunciar evento" action={reportContent} description="Sua identidade fica restrita a quem faz a moderação.">
              <input type="hidden" name="type" value="event" /><input type="hidden" name="id" value={e.id} />
              <Select label="O que aconteceu" name="reason" options={REASONS} /><TextArea label="Detalhes" name="details" optional maxLength={500} />
              <Submit className="justify-self-start">Enviar denúncia</Submit>
            </FormDialog></div>
          )}
        </div>
      </div>
    </>
  );
}

function People({ label, people }: { label: string; people: EventDetail["people"] }) {
  return (
    <ul aria-label={label} className="mt-3 grid max-h-96 gap-x-6 gap-y-1 overflow-y-auto sm:grid-cols-2">
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-3 py-1.5">
          <Avatar name={p.name} src={p.avatar} className="size-10 text-sm" />
          <span className="min-w-0"><Link href={`/perfil/${p.id}`} className="font-semibold break-words hover:underline">{p.name}</Link><span className="block text-sm text-soft">{p.company}</span></span>
        </li>
      ))}
    </ul>
  );
}
