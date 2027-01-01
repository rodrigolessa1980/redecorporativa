"use client";

import Link from "next/link";
import { saveArticle } from "@/app/(social)/duvidas/actions";
import { TagInput } from "@/components/profile/editors";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, Field, Select, Submit, TextArea } from "@/components/ui/form";
import { TOPICS } from "@/lib/knowledge/labels";
import type { Article } from "@/lib/knowledge/types";
import { areaValue } from "./question-form";

type Options = { value: string; label: string }[];

export function ArticleForm({ article, audiences, areas, suggestions, minReview, review }: {
  article?: Article; audiences: Options; areas: Options; suggestions: string[]; minReview: string; review: string;
}) {
  return (
    <ActionForm action={saveArticle} className="card grid gap-6 p-5 sm:p-8">
      {article && <><input type="hidden" name="id" value={article.id} /><input type="hidden" name="version" value={article.version} /></>}
      <Field label="Título" name="title" defaultValue={article?.title} minLength={10} maxLength={160} placeholder="Como pedir acesso ao sistema de estoque" />
      <TextArea label="Problema que resolve" name="problem" defaultValue={article?.problem} minLength={20} maxLength={8000} rows={3} />
      <TextArea label="Solução" name="solution" defaultValue={article?.solution} minLength={2} maxLength={20000} rows={9} hint="Escreva em passos curtos. Endereços que começam com https viram links." />
      <div className="grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
        <Select label="Categoria" name="category" defaultValue={article?.category ?? ""} empty="Escolha" options={TOPICS} />
        <Select label="Área relacionada" name="area" optional defaultValue={areaValue(article?.about ?? null)} empty="Nenhuma em especial" options={areas} />
        <TagInput label="Assuntos" name="tags" initial={article?.tags ?? []} suggestions={suggestions} max={8} hint="Enter ou vírgula adiciona. Até 8." />
        {!article && <Select label="Quem pode ver" name="audience" options={audiences} hint="Não muda depois de publicado." />}
        <Field label="Próxima revisão" name="next_review" type="date" optional min={minReview} defaultValue={review} hint="Depois desta data, o artigo avisa que precisa ser conferido." />
        {article && <Field label="O que mudou" name="note" optional maxLength={300} hint="Aparece na lista de versões." />}
      </div>
      <div className="flex flex-wrap gap-2">
        <Submit>{article ? "Salvar nova versão" : "Publicar artigo"}</Submit>
        <Link href={article ? `/conhecimento/${article.id}` : "/conhecimento"} className={buttonClass("quiet")}>Cancelar</Link>
      </div>
    </ActionForm>
  );
}
