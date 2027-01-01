import type { Metadata } from "next";
import { Home } from "@/components/feed/home";
import { PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "Vida pessoal" };

export default function Page() {
  return <Home path="/pessoal" space="personal"><PageHeader title="Vida pessoal" description="O que acontece fora do expediente, contado por quem quis contar." /></Home>;
}
