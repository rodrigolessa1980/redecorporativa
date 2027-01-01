import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ArticleForm } from "@/components/knowledge/article-form";
import { PageHeader } from "@/components/ui/page";
import { inDays } from "@/lib/knowledge/labels";
import { formOptions } from "@/lib/knowledge/options";
import type { Article } from "@/lib/knowledge/types";
import { read } from "@/lib/social/data";

export const metadata: Metadata = { title: "Editar artigo" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { areas, audiences, suggestions } = await formOptions();
  const a = await read<Article | null>("get_article", { p_id: id });
  if (!a) notFound();
  if (!a.can_curate || a.state === "archived") redirect(`/conhecimento/${id}`);
  const min = inDays(1);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Editar artigo" description={a.sourced ? "A mudança vale para a base. A dúvida de origem continua como está." : undefined} />
      <ArticleForm article={a} areas={areas} audiences={audiences} suggestions={suggestions} minReview={min} review={a.next_review_on && a.next_review_on >= min ? a.next_review_on : inDays(365)} />
    </div>
  );
}
