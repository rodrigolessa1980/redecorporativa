import type { Metadata } from "next";
import Link from "next/link";
import { decideReport } from "@/app/(social)/actions";
import { Attachments } from "@/components/knowledge/text";
import { FormDialog } from "@/components/ui/dialog";
import { Submit, TextArea } from "@/components/ui/form";
import { Badge, Empty, PageHeader } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { read } from "@/lib/social/data";
import { labelOf, mediaUrl, REASONS } from "@/lib/social/labels";
import type { Report } from "@/lib/social/types";
import { formatDate } from "@/lib/structure";

export const metadata: Metadata = { title: "Denúncias" };
const TARGET = { post: "Publicação", comment: "Comentário", community: "Comunidade", profile: "Perfil", event: "Evento", question: "Dúvida", answer: "Resposta", article: "Artigo" };
const REMOVE = {
  post: "A publicação deixa de aparecer para todos, inclusive para quem publicou.", comment: "O comentário deixa de aparecer para todos, com as respostas.",
  question: "A dúvida deixa de aparecer para todos, com as respostas e o artigo feito a partir dela.",
  answer: "A resposta deixa de aparecer. Se era a solução aceita, a dúvida volta à discussão e o artigo sai da base.",
  article: "O artigo sai da base de conhecimento. A dúvida de origem continua.",
  event: "O evento deixa de aparecer para todos, com as respostas e os comentários.",
  community: "A comunidade é arquivada e deixa de aparecer.", profile: "Saem a foto, o apelido, a biografia e os assuntos de ajuda. O nome e os dados do RH ficam.",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  await requirePermission("content.moderate");
  const open = (await searchParams).situacao !== "decididas";
  const reports = await read<Report[]>("moderation_queue", { p_open: open });
  const tab = "inline-flex min-h-11 items-center rounded-full px-4 font-semibold text-soft hover:bg-sunken aria-[current=page]:bg-action aria-[current=page]:text-on-action";
  return (
    <>
      <PageHeader title="Denúncias" description="Você não vê casos em que é parte. Assédio, saúde e conflitos individuais devem seguir também pelo canal reservado da empresa." />
      <nav aria-label="Filtrar por situação" className="mb-5 flex gap-1.5">
        <Link href="?" aria-current={open ? "page" : undefined} className={tab}>Abertas</Link>
        <Link href="?situacao=decididas" aria-current={open ? undefined : "page"} className={tab}>Decididas</Link>
      </nav>
      {reports.length === 0 ? <Empty title={open ? "Nenhuma denúncia aberta" : "Nenhuma decisão registrada"} /> : (
        <ul aria-label="Denúncias" className="grid gap-4">
          {reports.map((r) => (
            <li key={r.id} className="card grid gap-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="amber">{labelOf(REASONS, r.reason)}</Badge><Badge>{TARGET[r.target_type]}</Badge>
                {r.status === "resolved" && <Badge tone="red">Conteúdo retirado</Badge>}{r.status === "dismissed" && <Badge tone="good">Conteúdo mantido</Badge>}
                <span className="text-sm text-soft">{formatDate(r.created_at)}</span>
              </div>
              <p className="text-sm text-soft">De {r.owner}, denunciado por {r.reporter}</p>
              <blockquote className="rounded-2xl bg-sunken px-4 py-3 break-words whitespace-pre-wrap">{r.evidence}</blockquote>
              {r.media.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Fotos">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {r.media.map((m, i) => <li key={m}><img src={mediaUrl(r.target_type === "event" ? "events" : "posts", m)} alt={`Foto ${i + 1} do conteúdo denunciado`} className="size-28 rounded-xl object-cover" /></li>)}
                </ul>
              )}
              {r.files.length > 0 && <Attachments files={r.files} />}
              {r.details && <p><span className="font-semibold">Detalhes:</span> {r.details}</p>}
              {r.justification && <p><span className="font-semibold">Decisão:</span> {r.justification}</p>}
              {open && (
                <div className="flex flex-wrap gap-2">
                  {(["remove", "keep"] as const).map((d) => (
                    <FormDialog key={d} tone={d === "remove" ? "danger" : "quiet"} trigger={d === "remove" ? "Retirar conteúdo" : "Manter conteúdo"} action={decideReport}
                      title={d === "remove" ? "Retirar conteúdo" : "Manter conteúdo"} description={`${d === "remove" ? REMOVE[r.target_type] : "O conteúdo continua como está."} A decisão vale para todas as denúncias abertas sobre ele.`}>
                      <input type="hidden" name="id" value={r.id} /><input type="hidden" name="decision" value={d} />
                      <TextArea label="Justificativa" name="justification" minLength={5} maxLength={500} hint="Fica registrada na auditoria." />
                      <Submit tone={d === "remove" ? "danger" : "primary"} className="justify-self-start">{d === "remove" ? "Retirar" : "Manter"}</Submit>
                    </FormDialog>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
