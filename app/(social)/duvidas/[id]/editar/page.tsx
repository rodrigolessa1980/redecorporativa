import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { QuestionForm } from "@/components/knowledge/question-form";
import { PageHeader } from "@/components/ui/page";
import { isOpen } from "@/lib/knowledge/labels";
import { formOptions } from "@/lib/knowledge/options";
import type { Question } from "@/lib/knowledge/types";
import { read } from "@/lib/social/data";

export const metadata: Metadata = { title: "Editar dúvida" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { areas, audiences, suggestions } = await formOptions();
  const q = await read<Question | null>("get_question", { p_id: id });
  if (!q) notFound();
  if (!q.mine || !isOpen(q.stage)) redirect(`/duvidas/${id}`);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Editar dúvida" />
      <QuestionForm question={q} areas={areas} audiences={audiences} suggestions={suggestions} />
    </div>
  );
}
