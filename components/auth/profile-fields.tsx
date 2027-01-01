import { Field, TextArea } from "@/components/ui/form";
import type { SessionContext } from "@/lib/auth/session";

export function ProfileFields({ me }: { me: SessionContext }) {
  return (
    <>
      <Field label="Nome que aparece para os colegas" name="display_name" defaultValue={me.display_name} maxLength={80} minLength={2} autoComplete="name" />
      <Field label="Apelido" name="nickname" optional defaultValue={me.nickname ?? ""} maxLength={40} autoComplete="nickname" />
      <TextArea label="Sobre você" name="bio" optional defaultValue={me.bio ?? ""} maxLength={280} hint="Até 280 caracteres. Conte o que quiser, ou nada." />
    </>
  );
}
