import type { Metadata } from "next";
import { signOutEverywhere } from "@/app/(social)/configuracoes/seguranca/actions";
import { buttonClass } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { Field, Submit } from "@/components/ui/form";
import { Badge, List, PageHeader, Row } from "@/components/ui/page";
import { requirePlatform } from "@/lib/auth/session";
import { type Owner, platform } from "@/lib/platform";
import { saveOwner } from "../../actions";

export const metadata: Metadata = { title: "Equipe da plataforma" };

export default async function Page() {
  await requirePlatform();
  const team = await platform<Owner[]>("platform_team");
  return (
    <>
      <PageHeader title="Equipe" description="Quem pode cadastrar, suspender e reativar clientes. Este papel não abre o conteúdo de nenhum deles.">
        <FormDialog trigger="Autorizar pessoa" title="Autorizar pessoa" description="Ela entra com este e-mail e configura a verificação em duas etapas no primeiro acesso." action={saveOwner} tone="primary" size="md">
          <input type="hidden" name="status" value="active" />
          <Field label="Nome" name="name" maxLength={160} autoComplete="off" />
          <Field label="E-mail" name="email" type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} />
          <Submit>Autorizar</Submit>
        </FormDialog>
      </PageHeader>
      <List label="Equipe">
        {team.map((p) => {
          const on = p.status === "active";
          return (
            <Row key={p.id} title={p.name} meta={p.email} badges={p.me ? <Badge tone="good">Você</Badge> : !on && <Badge>Sem acesso</Badge>}>
              {!p.me && (
                <FormDialog trigger={on ? "Retirar acesso" : "Devolver acesso"} label={`${on ? "Retirar" : "Devolver"} acesso de ${p.name}`} title={`${on ? "Retirar" : "Devolver"} acesso de ${p.name}`}
                  description={on ? "A pessoa deixa de administrar os clientes na hora." : "A pessoa volta a administrar todos os clientes."} tone={on ? "subtle" : "quiet"} action={saveOwner}>
                  <input type="hidden" name="email" value={p.email} /><input type="hidden" name="name" value={p.name} /><input type="hidden" name="status" value={on ? "inactive" : "active"} />
                  <Submit tone={on ? "danger" : "primary"}>{on ? "Retirar acesso" : "Devolver acesso"}</Submit>
                </FormDialog>
              )}
            </Row>
          );
        })}
      </List>
      <section className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-soft">Perdeu o celular ou usou um computador compartilhado? Encerre o seu acesso em todos os aparelhos.</p>
        <form action={signOutEverywhere}><button className={buttonClass("quiet")}>Sair de todos os aparelhos</button></form>
      </section>
    </>
  );
}
