import type { Metadata } from "next";
import { ArticleForm } from "@/components/knowledge/article-form";
import { PageHeader } from "@/components/ui/page";
import { requirePermission } from "@/lib/auth/session";
import { inDays } from "@/lib/knowledge/labels";
import { formOptions } from "@/lib/knowledge/options";

export const metadata: Metadata = { title: "Novo artigo" };

export default async function Page() {
  await requirePermission("knowledge.curate");
  const { areas, audiences, suggestions } = await formOptions();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Novo artigo" description="Para o que todo mundo pergunta e ainda não está escrito." />
      <ArticleForm areas={areas} audiences={audiences.filter((a) => a.value !== "connections")} suggestions={suggestions} minReview={inDays(1)} review={inDays(365)} />
    </div>
  );
}
