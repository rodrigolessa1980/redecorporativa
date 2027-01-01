import type { Metadata } from "next";
import { ActionForm, Submit } from "@/components/ui/form";
import { requireStep } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { acceptTerms, signOut } from "../../actions";

export const metadata: Metadata = { title: "Termos" };

type Terms = { id: string; version: number; title: string; body: string };

export default async function Page() {
  await requireStep("/cadastro/termos");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_pending_terms");
  if (error) throw new Error("Falha ao carregar os termos");
  return (
    <>
      <h1 className="text-4xl font-bold">Antes de entrar</h1>
      <p className="mt-3 mb-8 text-soft">Leia como o FLOW Connect funciona e como cuida dos seus dados. Participar das atividades sociais é sempre opcional.</p>
      <ActionForm action={acceptTerms} className="grid gap-7">
        {(data as Terms[]).map((t) => (
          <section key={t.id} aria-labelledby={t.id}>
            <h2 id={t.id} className="text-xl font-bold">{t.title} <span className="font-sans text-sm font-normal text-soft">versão {t.version}</span></h2>
            <div tabIndex={0} role="region" aria-label={t.title}
              className="mt-3 max-h-56 overflow-y-auto rounded-2xl border border-line bg-surface p-5 text-sm leading-relaxed whitespace-pre-line">{t.body}</div>
            <input type="hidden" name="terms" value={t.id} />
            <label className="mt-2 flex min-h-12 items-center gap-3">
              <input type="checkbox" name="accept" value={t.id} required className="size-5 shrink-0" />
              <span>Li e aceito: {t.title.toLowerCase()}</span>
            </label>
          </section>
        ))}
        <Submit className="w-full">Aceitar e continuar</Submit>
      </ActionForm>
      <form action={signOut} className="mt-4"><button className="py-2 text-sm font-semibold underline underline-offset-4">Agora não, sair</button></form>
    </>
  );
}
