import type { Metadata } from "next";
import { EnrollFactor } from "@/components/auth/enroll-factor";
import { ActionForm, Field, Submit } from "@/components/ui/form";
import { Badge, PageHeader } from "@/components/ui/page";
import { buttonClass } from "@/components/ui/button";
import { requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { signOutEverywhere, verifyFactor } from "./actions";

export const metadata: Metadata = { title: "Segurança" };

export default async function Page() {
  const me = await requireMember();
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const factor = data?.totp[0];
  return (
    <>
      <PageHeader title="Segurança" description="Seu acesso usa um código por e-mail. A segunda etapa protege também quem administra dados de outras pessoas." />
      <div className="grid gap-6">
        <section className="card p-6 sm:p-8">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold">Verificação em duas etapas</h2>
            {me.aal === "aal2" ? <Badge tone="green">Confirmada nesta sessão</Badge> : factor ? <Badge tone="amber">Falta confirmar</Badge> : <Badge>Não configurada</Badge>}
          </div>
          {me.aal === "aal2" && <p className="text-soft">Tudo certo. Em cada novo acesso, confirme o código do seu aplicativo antes de alterar dados administrativos.</p>}
          {me.aal !== "aal2" && factor && (
            <ActionForm action={verifyFactor} className="grid max-w-sm gap-5">
              <input type="hidden" name="factor" value={factor.id} />
              <Field label="Código do aplicativo autenticador" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} />
              <Submit className="justify-self-start">Confirmar</Submit>
            </ActionForm>
          )}
          {me.aal !== "aal2" && !factor && <EnrollFactor />}
        </section>
        <section className="card p-6 sm:p-8">
          <h2 className="text-xl font-bold">Sessões abertas</h2>
          <p className="mt-2 mb-5 text-soft">Perdeu o celular ou usou um computador compartilhado? Encerre o acesso em todos os aparelhos.</p>
          <form action={signOutEverywhere}><button className={buttonClass("quiet")}>Sair de todos os aparelhos</button></form>
        </section>
      </div>
    </>
  );
}
