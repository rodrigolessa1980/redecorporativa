import type { Metadata } from "next";
import { ActionForm, Field, Submit } from "@/components/ui/form";
import { requireStep } from "@/lib/auth/session";
import { recheck, requestMembership, signOut } from "../actions";

export const metadata: Metadata = { title: "Situação do acesso" };

const COPY: Record<string, { title: string; text: string }> = {
  pending: {
    title: "Falta confirmar seu vínculo",
    text: "Seu e-mail está certo, mas ele ainda não aparece na lista de colaboradores ativos. Envie seus dados para quem administra os acessos conferir.",
  },
  suspended: { title: "Seu acesso está suspenso", text: "Enquanto isso, nenhum conteúdo fica disponível. Fale com o RH da sua empresa para entender a situação." },
  terminated: { title: "Seu acesso foi encerrado", text: "Seu vínculo consta como encerrado. Se isso não estiver certo, fale com o RH da sua empresa." },
  blocked: { title: "Seu acesso está indisponível", text: "O cadastro da sua empresa, domínio ou vínculo não está ativo. Fale com o RH ou com quem administra os acessos." },
};

export default async function Page() {
  const access = await requireStep("/pendente");
  const copy = COPY[access.state] ?? COPY.blocked;
  return (
    <>
      <h1 className="text-4xl font-bold">{copy.title}</h1>
      <p className="mt-3 mb-8 text-soft">{copy.text}</p>
      {access.state === "pending" && (
        <div className="mb-6 grid gap-6">
          {access.request_sent
            ? <p className="rounded-2xl bg-tint px-5 py-4">Seus dados já foram enviados. Assim que o vínculo for confirmado, você entra por aqui.</p>
            : (
              <ActionForm action={requestMembership}>
                <Field label="Nome completo" name="full_name" autoComplete="name" maxLength={160} />
                <Field label="Matrícula" name="registration" optional maxLength={40} />
                <Submit className="w-full">Enviar para análise</Submit>
              </ActionForm>
            )}
          <ActionForm action={recheck} className="grid gap-3"><Submit tone="quiet" className="w-full">Verificar de novo</Submit></ActionForm>
        </div>
      )}
      <form action={signOut}><button className="py-2 text-sm font-semibold underline underline-offset-4">Sair</button></form>
    </>
  );
}
