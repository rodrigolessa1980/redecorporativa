import type { Metadata } from "next";
import { EventEditor } from "@/components/events/editor";
import { PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "Criar evento" };

export default async function Page({ searchParams }: { searchParams: Promise<{ comunidade?: string }> }) {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Criar evento" description="Você pode salvar um rascunho e publicar quando estiver tudo certo." />
      <EventEditor community={(await searchParams).comunidade} />
    </div>
  );
}
