import type { Metadata } from "next";
import { Home } from "@/components/feed/home";
import { PageHeader } from "@/components/ui/page";

export const metadata: Metadata = { title: "Vida profissional" };

export default function Page() {
  return <Home path="/profissional" space="professional"><PageHeader title="Vida profissional" description="Aprendizados, projetos e conquistas de quem trabalha no grupo." /></Home>;
}
