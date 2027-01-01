import type { Metadata } from "next";
import { NewPost } from "@/components/feed/feed";
import { composerMe } from "@/components/feed/home";
import { PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "Nova publicação" };

export default async function Page() {
  return <div className="mx-auto max-w-2xl"><PageHeader title="Nova publicação" /><NewPost me={await composerMe()} /></div>;
}
