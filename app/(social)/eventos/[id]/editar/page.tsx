import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventEditor } from "@/components/events/editor";
import { PageHeader } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { read } from "@/lib/social/data";
import type { EventDetail } from "@/lib/social/types";

export const metadata: Metadata = { title: "Editar evento" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireMember();
  const event = await read<EventDetail | null>("get_event", { p_id: (await params).id });
  if (!event?.can_edit) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Editar evento" description={event.status === "draft" ? "Só você vê este rascunho." : "Se o horário ou o local mudar, quem já respondeu vê um aviso para confirmar de novo."} />
      <EventEditor event={event} />
    </div>
  );
}
