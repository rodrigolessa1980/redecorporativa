import type { Metadata } from "next";
import { Unblock } from "@/components/profile/profile-menu";
import { ActionForm, Select, Submit } from "@/components/ui/form";
import { List, PageHeader, Row } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { myProfile, read } from "@/lib/social/data";
import { audienceOptions } from "@/lib/social/labels";
import { savePrivacy } from "../../actions";

export const metadata: Metadata = { title: "Privacidade" };

export default async function Page() {
  const me = await requireMember();
  const [p, blocks] = await Promise.all([myProfile(), read<{ id: string; name: string }[]>("my_blocks")]);
  const audiences = audienceOptions(me);
  return (
    <>
      <PageHeader title="Privacidade" description="Nome, foto, biografia, empresa, setor e cargo aparecem para todo o grupo. O resto é escolha sua." />
      <div className="grid gap-6">
        <section className="card p-6 sm:p-8">
          <ActionForm action={savePrivacy} className="grid max-w-xl gap-6">
            <Select label="Quem vê minha vida profissional" name="professional" defaultValue={p.privacy.professional} options={audiences} hint="Habilidades, formação, tempo de casa e disposição para ajudar." />
            <Select label="Quem vê minha vida pessoal" name="personal" defaultValue={p.privacy.personal} options={audiences} hint="Esportes, hobbies e outros interesses. O que você reserva também sai da busca." />
            <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" name="show_email" defaultChecked={p.privacy.show_email} className="size-5" /><span className="font-medium">Mostrar meu e-mail corporativo no perfil</span></label>
            <Submit className="justify-self-start">Salvar privacidade</Submit>
          </ActionForm>
          <p className="mt-6 max-w-xl text-sm text-soft">Conexões são pessoas que você segue e que também seguem você.</p>
        </section>
        <section>
          <h2 className="mb-3 text-xl font-bold">Pessoas bloqueadas</h2>
          {blocks.length === 0 ? <p className="text-soft">Você não bloqueou ninguém.</p>
            : <List label="Pessoas bloqueadas">{blocks.map((b) => <Row key={b.id} title={b.name}><Unblock id={b.id} name={b.name} /></Row>)}</List>}
        </section>
      </div>
    </>
  );
}
