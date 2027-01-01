import type { Metadata } from "next";
import { Field, Submit, TextArea } from "@/components/ui/form";
import { FormDialog } from "@/components/ui/dialog";
import { Badge, PageHeader } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { formatDate } from "@/lib/structure";
import { createClient } from "@/lib/supabase/server";
import { publishTerms } from "../actions";

export const metadata: Metadata = { title: "Termos" };
type Terms = { id: string; kind: string; version: number; title: string; body: string; published_at: string };

export default async function Page() {
  await requirePermission("terms.manage");
  const db = await createClient();
  const { data, error } = await db.from("terms_versions").select("id, kind, version, title, body, published_at").order("version", { ascending: false }).returns<Terms[]>();
  if (error) throw new Error("Falha ao carregar os termos");
  return (
    <>
      <PageHeader title="Termos" description="Ao publicar uma versão, todos precisam aceitá-la de novo no próximo acesso, inclusive você. Peça revisão jurídica antes." />
      <div className="grid gap-6">
        {["terms_of_use", "privacy_policy"].map((kind) => {
          const [current, ...old] = data.filter((t) => t.kind === kind);
          if (!current) return null;
          return (
            <section key={kind} className="card p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">{current.title}</h2>
                  <p className="mt-1 text-sm text-soft">Versão {current.version}, publicada em {formatDate(current.published_at)}</p>
                </div>
                <FormDialog trigger="Publicar nova versão" label={`Publicar nova versão: ${current.title}`} title="Nova versão" action={publishTerms}>
                  <input type="hidden" name="kind" value={kind} />
                  <Field label="Título" name="title" defaultValue={current.title} maxLength={160} />
                  <TextArea label="Texto" name="body" defaultValue={current.body} rows={12} minLength={20} maxLength={60000} />
                  <Submit>Publicar para todos</Submit>
                </FormDialog>
              </div>
              <div tabIndex={0} role="region" aria-label={current.title} className="mt-5 max-h-64 overflow-y-auto rounded-2xl bg-sunken p-5 text-sm leading-relaxed whitespace-pre-line">{current.body}</div>
              {old.length > 0 && <p className="mt-4 flex flex-wrap gap-2">{old.map((t) => <Badge key={t.id}>Versão {t.version} · {formatDate(t.published_at)}</Badge>)}</p>}
            </section>
          );
        })}
      </div>
    </>
  );
}
