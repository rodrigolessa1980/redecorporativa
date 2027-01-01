import { calendarFile } from "@/lib/social/dates";
import type { EventDetail } from "@/lib/social/types";
import { createClient } from "@/lib/supabase/server";

/** O arquivo sai com a sessão de quem pede: só baixa quem pode ver o evento. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = await createClient();
  const { data } = await db.rpc("get_event", { p_id: (await params).id });
  const event = data as EventDetail | null;
  if (!event || event.status === "draft") return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(calendarFile(event), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="evento.ics"', "cache-control": "private, no-store" },
  });
}
