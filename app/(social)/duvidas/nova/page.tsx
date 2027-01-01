import type { Metadata } from "next";
import { QuestionForm } from "@/components/knowledge/question-form";
import { PageHeader } from "@/components/ui/page";
import { formOptions } from "@/lib/knowledge/options";

export const metadata: Metadata = { title: "Fazer uma pergunta" };

export default async function Page() {
  const { areas, audiences, suggestions } = await formOptions();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Fazer uma pergunta" description="Toda dúvida bem contada vira conhecimento para o grupo." />
      <QuestionForm areas={areas} audiences={audiences} suggestions={suggestions} />
    </div>
  );
}
