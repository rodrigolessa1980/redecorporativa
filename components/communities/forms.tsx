"use client";

import { Check, LoaderCircle, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { joinCommunity, saveCommunity } from "@/app/(social)/actions";
import { buttonClass } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { Field, Select, Submit, TextArea } from "@/components/ui/form";
import { CATEGORIES } from "@/lib/social/labels";
import type { CommunityDetail } from "@/lib/social/types";

export function JoinButton({ id, name, joined, size = "sm" }: { id: string; name: string; joined: boolean; size?: "sm" | "md" }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <span className="grid gap-1.5">
      <button type="button" disabled={pending} aria-label={joined ? `Sair de ${name}` : `Participar de ${name}`} className={`${buttonClass(joined ? "quiet" : "primary", size)} justify-self-start`}
        onClick={() => start(async () => setError((await joinCommunity(id, !joined).catch(() => ({ error: "Sem conexão. Tente de novo." }))).error))}>
        {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : joined ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
        {joined ? "Participando" : "Participar"}
      </button>
      {error && <span role="alert" className="max-w-sm text-sm text-danger">{error}</span>}
    </span>
  );
}

export function CommunityForm({ community, trigger, tone = "quiet" }: { community?: CommunityDetail; trigger: React.ReactNode; tone?: "primary" | "quiet" }) {
  return (
    <FormDialog trigger={trigger} tone={tone} size={community ? "sm" : "md"} title={community ? "Editar comunidade" : "Nova comunidade"} action={saveCommunity}
      description={community ? undefined : "Qualquer colega pode entrar e sair quando quiser. Você começa como responsável."}>
      {community && <input type="hidden" name="id" value={community.id} />}
      <Field label="Nome" name="name" defaultValue={community?.name} minLength={3} maxLength={60} />
      <Select label="Categoria" name="category" defaultValue={community?.category} options={CATEGORIES} />
      <TextArea label="Descrição" name="description" defaultValue={community?.description} minLength={10} maxLength={400} hint="O que as pessoas vão encontrar aqui." />
      <TextArea label="Combinados" name="rules" optional defaultValue={community?.rules ?? ""} maxLength={2000} />
      <label className="flex cursor-pointer gap-3 rounded-2xl bg-sunken p-4">
        <input type="checkbox" name="members_only" defaultChecked={community?.members_only} className="mt-1 size-5 shrink-0" />
        <span><span className="font-semibold">Só participantes leem as publicações</span><span className="mt-0.5 block text-sm text-soft">A entrada continua livre. Depois da primeira publicação, não dá para abrir o que foi escrito só para o grupo.</span></span>
      </label>
      <Submit className="justify-self-start">{community ? "Salvar" : "Criar comunidade"}</Submit>
    </FormDialog>
  );
}
