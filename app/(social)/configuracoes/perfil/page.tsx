import type { Metadata } from "next";
import Link from "next/link";
import { saveProfile } from "@/app/(auth)/actions";
import { ProfileFields } from "@/components/auth/profile-fields";
import { ItemsEditor, PhotoPicker, TagInput } from "@/components/profile/editors";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, Select, Submit, TextArea } from "@/components/ui/form";
import { Avatar, PageHeader } from "@/components/ui/page";
import { ThemeChoice } from "@/components/ui/theme-choice";
import { requireMember } from "@/lib/auth/session";
import { myProfile, read } from "@/lib/social/data";
import { audienceOptions, INTERESTS } from "@/lib/social/labels";
import type { Interest } from "@/lib/social/types";
import { savePersonal, saveProfessional, setAvatar } from "../../actions";

export const metadata: Metadata = { title: "Editar perfil" };

export default async function Page() {
  const me = await requireMember();
  const [p, known] = await Promise.all([myProfile(), read<{ skills: string[]; interests: Interest[] }>("tag_suggestions")]);
  const audiences = audienceOptions(me);
  const work = p.professional!, interests = p.personal!.interests;
  return (
    <>
      <PageHeader title="Editar perfil" description="Só o nome é necessário. Cargo, empresa e setor são mantidos pelo RH."><Link href={`/perfil/${me.user_id}`} className={buttonClass("quiet")}>Ver meu perfil</Link></PageHeader>
      <div className="grid gap-6">
        <section className="card p-6 sm:p-8">
          <div className="mb-7 flex flex-wrap items-center gap-5"><Avatar name={p.name} src={p.avatar} className="size-24 text-3xl" /><PhotoPicker action={setAvatar} has={Boolean(p.avatar)} label="foto" /></div>
          <ActionForm action={saveProfile} className="grid max-w-xl gap-5">
            <ProfileFields me={me} />
            <Submit className="justify-self-start">Salvar perfil</Submit>
          </ActionForm>
        </section>
        <section id="profissional" className="card scroll-mt-20 p-6 sm:p-8">
          <h2 className="text-xl font-bold">Vida profissional</h2>
          <p className="mt-1 mb-6 text-soft">O que você sabe ajuda colegas de outras áreas a encontrar você.</p>
          <ActionForm action={saveProfessional} className="grid max-w-2xl gap-6">
            <TagInput label="Habilidades" name="skills" initial={work.skills} suggestions={known.skills} hint="Digite e aperte Enter. Exemplo: Power BI, manutenção, logística." />
            <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" name="can_help" defaultChecked={work.can_help} className="size-5" /><span className="font-medium">Posso ajudar colegas, quando der</span></label>
            <TextArea label="Assuntos em que posso ajudar" name="help_topics" optional defaultValue={work.help_topics ?? ""} maxLength={280} rows={2} />
            <ItemsEditor initial={work.items} />
            <Select label="Quem vê esta parte" name="visibility" defaultValue={p.privacy.professional} options={audiences} className="sm:max-w-xs" />
            <Submit className="justify-self-start">Salvar vida profissional</Submit>
          </ActionForm>
        </section>
        <section id="pessoal" className="card scroll-mt-20 p-6 sm:p-8">
          <h2 className="text-xl font-bold">Vida pessoal</h2>
          <p className="mt-1 mb-6 text-soft">Tudo opcional. Evite dados de saúde, religião, política ou da sua família.</p>
          <ActionForm action={savePersonal} className="grid gap-6">
            <div className="grid gap-5 md:grid-cols-2">
              {INTERESTS.map((k) => <TagInput key={k.value} label={k.label} name={`interest_${k.value}`} hint={`Exemplo: ${k.example}`} max={10}
                initial={interests.filter((i) => i.kind === k.value).map((i) => i.name)} suggestions={known.interests.filter((i) => i.kind === k.value).map((i) => i.name)} />)}
            </div>
            <Select label="Quem vê esta parte" name="visibility" defaultValue={p.privacy.personal} options={audiences} className="sm:max-w-xs" />
            <Submit className="justify-self-start">Salvar vida pessoal</Submit>
          </ActionForm>
        </section>
        <section className="card p-6 sm:p-8">
          <h2 className="mb-4 text-xl font-bold">Aparência</h2>
          <ThemeChoice />
        </section>
      </div>
    </>
  );
}
