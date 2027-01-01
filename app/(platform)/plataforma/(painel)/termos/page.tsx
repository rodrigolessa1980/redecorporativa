import type { Metadata } from "next";
import { ActionForm, Submit, TextArea } from "@/components/ui/form";
import { Badge, PageHeader } from "@/components/ui/page";
import { requirePlatform } from "@/lib/auth/session";
import { platform, type StandardTerms } from "@/lib/platform";
import { formatDate } from "@/lib/structure";
import { saveStandardTerms } from "../../actions";

export const metadata: Metadata = { title: "Termos padrão" };
const LABEL = { terms_of_use: "Termos de utilização", privacy_policy: "Política de privacidade" };

export default async function Page() {
  await requirePlatform();
  const terms = await platform<StandardTerms[]>("platform_terms");
  return (
    <>
      <PageHeader title="Termos padrão" description="Cada cliente novo começa com uma cópia destes textos e pode publicar os próprios depois. Mudar aqui não altera quem já é cliente." />
      <div className="grid gap-6 lg:grid-cols-2">
        {terms.map((t) => (
          <section key={t.kind} className="card p-6 sm:p-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">{LABEL[t.kind]}</h2>
              {t.reviewed_at ? <Badge>Salvo em {formatDate(t.reviewed_at)}</Badge> : <Badge tone="amber">Minuta sem revisão</Badge>}
            </div>
            <ActionForm action={saveStandardTerms}>
              <input type="hidden" name="kind" value={t.kind} />
              <TextArea label={`Texto: ${LABEL[t.kind].toLowerCase()}`} name="body" defaultValue={t.body} rows={14} minLength={20} maxLength={60000} />
              <Submit className="justify-self-start">Salvar texto</Submit>
            </ActionForm>
          </section>
        ))}
      </div>
    </>
  );
}
