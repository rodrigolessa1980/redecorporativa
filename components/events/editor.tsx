import { requireMember } from "@/lib/auth/session";
import { read } from "@/lib/social/data";
import { today } from "@/lib/social/dates";
import { audienceOptions } from "@/lib/social/labels";
import type { Community, EventDetail } from "@/lib/social/types";
import { EventForm } from "./form";

export async function EventEditor({ event, community }: { event?: EventDetail; community?: string }) {
  const [me, mine] = await Promise.all([requireMember(), read<Community[]>("list_communities", { p_mine: true, p_limit: 100 })]);
  const communities = mine.map(({ id, name }) => ({ id, name }));
  if (event?.community && !communities.some((c) => c.id === event.community!.id)) communities.push(event.community);
  const audiences = audienceOptions(me).filter((a) => a.value !== "only_me");
  const scope = me.permissions["events.manage"];
  const officialAudiences = scope === undefined ? [] : audiences.filter((a) => a.value !== "connections" && (a.value !== "organization" || scope));
  return (
    <EventForm request={crypto.randomUUID()} event={event} audiences={audiences} officialAudiences={officialAudiences} communities={communities}
      community={communities.find((c) => c.id === community)?.id} minDate={today()} />
  );
}
