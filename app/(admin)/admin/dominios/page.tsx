import type { Metadata } from "next";
import { Field, Select, StatusSelect, Submit } from "@/components/ui/form";
import { FormDialog } from "@/components/ui/dialog";
import { Badge, Empty, List, PageHeader, Row } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { type Company, getStructure, orgWide } from "@/lib/structure";
import { createClient } from "@/lib/supabase/server";
import { saveDomain } from "../actions";

export const metadata: Metadata = { title: "Domínios" };
type Domain = { id: string; domain: string; company_id: string | null; status: string };

function Fields({ item, companies, wide }: { item?: Domain; companies: Company[]; wide: boolean }) {
  return (
    <>
      <Field label="Domínio" name="domain" defaultValue={item?.domain} readOnly={Boolean(item)} placeholder="empresa.com.br" autoCapitalize="none" spellCheck={false}
        hint={item ? undefined : "A parte depois do @. Subdomínios precisam de um cadastro próprio."} />
      <Select label="Empresa vinculada" name="company" optional={wide} empty={wide ? "Todas as empresas" : "Escolha"} defaultValue={item?.company_id ?? ""}
        options={companies.map((c) => ({ value: c.id, label: c.name }))} />
      <StatusSelect value={item?.status} />
      <Submit>Salvar domínio</Submit>
    </>
  );
}

export default async function Page() {
  const me = await requirePermission("domains.manage");
  const db = await createClient();
  const [{ companies }, { data, error }] = await Promise.all([getStructure(), db.from("allowed_domains").select("id, domain, company_id, status").order("domain")]);
  if (error) throw new Error("Falha ao carregar os domínios");
  const wide = orgWide(me, "domains.manage");
  return (
    <>
      <PageHeader title="Domínios" description="Só e-mails destes domínios exatos podem se cadastrar. Desativar um domínio bloqueia também quem já tem conta nele.">
        <FormDialog tone="primary" size="md" trigger="Autorizar domínio" title="Autorizar domínio" action={saveDomain}><Fields companies={companies} wide={wide} /></FormDialog>
      </PageHeader>
      {data.length === 0 ? <Empty title="Nenhum domínio autorizado" /> : (
        <List label="Domínios">
          {data.map((d) => (
            <Row key={d.id} title={`@${d.domain}`} meta={companies.find((c) => c.id === d.company_id)?.name ?? "Todas as empresas"}
              badges={d.status === "active" ? <Badge tone="green">Ativo</Badge> : <Badge>Inativo</Badge>}>
              <FormDialog trigger="Editar" label={`Editar ${d.domain}`} title="Editar domínio" action={saveDomain}><Fields item={d} companies={companies} wide={wide} /></FormDialog>
            </Row>
          ))}
        </List>
      )}
    </>
  );
}
