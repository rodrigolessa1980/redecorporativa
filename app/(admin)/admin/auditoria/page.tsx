import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Empty, List, PageHeader, Row } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { formatDate } from "@/lib/structure";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Auditoria" };

const ACTIONS: Record<string, string> = {
  "organization.created": "Organização criada", "organization.updated": "Organização alterada",
  "company.created": "Empresa criada", "company.updated": "Empresa alterada", "branch.created": "Filial criada", "branch.updated": "Filial alterada",
  "department.created": "Departamento criado", "department.updated": "Departamento alterado", "domain.configured": "Domínio configurado",
  "roster.created": "Colaborador adicionado à lista", "roster.updated": "Colaborador alterado na lista", "roster.active": "Vínculo reativado", "roster.inactive": "Vínculo inativado",
  "member.activated": "Conta ativada pelo vínculo", "member.approved": "Vínculo aprovado", "member.active": "Conta reativada",
  "member.suspended": "Conta suspensa", "member.terminated": "Conta encerrada", "role.assigned": "Papel atribuído", "role.revoked": "Papel retirado",
  "role.created": "Papel criado", "role.updated": "Papel alterado", "terms.published": "Termos publicados",
  "event.published": "Evento oficial publicado", "event.updated": "Evento oficial alterado", "event.cancelled": "Evento cancelado",
  "article.published": "Artigo publicado", "article.updated": "Artigo alterado", "article.current": "Artigo conferido", "article.outdated": "Artigo marcado como desatualizado",
  "article.archived": "Artigo arquivado",
};
type Log = { id: number; action: string; actor_label: string; target_label: string | null; details: { reason?: string; role?: string; status?: string; version?: number }; created_at: string };
const PAGE = 50;

export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  await requirePermission("audit.read");
  const { antes } = await searchParams;
  const db = await createClient();
  let query = db.from("audit_logs").select("id, action, actor_label, target_label, details, created_at").order("id", { ascending: false }).limit(PAGE + 1);
  if (antes && /^\d{1,18}$/.test(antes)) query = query.lt("id", antes);
  const { data, error } = await query.returns<Log[]>();
  if (error) throw new Error("Falha ao carregar a auditoria");
  const logs = data.slice(0, PAGE);
  const extra = ({ details: d }: Log) => [d.role, d.status === "inactive" ? "inativa" : null, d.version ? `versão ${d.version}` : null].filter(Boolean).join(", ");
  return (
    <>
      <PageHeader title="Auditoria" description="Cada ação administrativa, com autor e motivo. Ninguém altera nem apaga estes registros pela plataforma." />
      {logs.length === 0 ? <Empty title="Nenhum registro ainda" /> : (
        <List label="Registros">
          {logs.map((l) => (
            <Row key={l.id} title={<>{ACTIONS[l.action] ?? l.action}{l.target_label && <span className="font-normal">: {l.target_label}</span>}{extra(l) && <span className="font-normal text-soft"> ({extra(l)})</span>}</>}
              meta={<>por {l.actor_label}{l.details.reason && <><br />Motivo: {l.details.reason}</>}</>}>
              <time dateTime={l.created_at} className="text-sm text-soft">{formatDate(l.created_at)}</time>
            </Row>
          ))}
        </List>
      )}
      {data.length > PAGE && <Link className={`${buttonClass("quiet")} mt-5`} href={`?antes=${logs[PAGE - 1].id}`}>Registros anteriores</Link>}
    </>
  );
}
