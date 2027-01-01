import type { Metadata } from "next";
import { Feed } from "@/components/feed/feed";
import { composerMe } from "@/components/feed/home";
import { PageHeader } from "@/components/ui/page";
import { feedPage } from "@/lib/social/data";

export const metadata: Metadata = { title: "Salvos" };

export default async function Page() {
  const query = { saved: true };
  const [me, page] = await Promise.all([composerMe(), feedPage(query)]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Salvos" description="Só você vê esta lista." />
      <Feed initial={page} query={query} me={me} compose={false} empty={{ title: "Nada salvo ainda", text: "Toque no marcador de uma publicação para guardá-la aqui." }} />
    </div>
  );
}
