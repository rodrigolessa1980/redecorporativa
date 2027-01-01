import type { ArticleState, KnowledgeCategory, Stage } from "./types";

type Tone = "good" | "amber" | "red" | "gray";
export const TOPICS: { value: KnowledgeCategory; label: string }[] = [
  { value: "systems", label: "Sistemas e planilhas" }, { value: "processes", label: "Processos" }, { value: "production", label: "Produção" },
  { value: "logistics", label: "Logística" }, { value: "maintenance", label: "Manutenção" }, { value: "safety", label: "Segurança do trabalho" },
  { value: "quality", label: "Qualidade" }, { value: "customers", label: "Clientes" }, { value: "finance", label: "Financeiro" },
  { value: "people", label: "Pessoas e rotina" }, { value: "other", label: "Outros" },
];
export const STAGE: Record<Stage, { label: string; tone: Tone }> = {
  open: { label: "Aberta", tone: "amber" }, discussing: { label: "Em discussão", tone: "amber" }, in_review: { label: "Em análise", tone: "gray" },
  solved: { label: "Resolvida", tone: "good" }, archived: { label: "Arquivada", tone: "gray" },
};
export const ARTICLE: Record<ArticleState, { label: string; tone: Tone }> = {
  current: { label: "Em dia", tone: "good" }, review: { label: "Em revisão", tone: "amber" }, outdated: { label: "Desatualizado", tone: "red" }, archived: { label: "Arquivado", tone: "gray" },
};
export const isOpen = (stage: Stage) => stage === "open" || stage === "discussing" || stage === "in_review";

const date = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
/** Datas sem hora, como "2027-06-01", não podem escorregar um dia pelo fuso. */
export const longDate = (value: string) => date.format(new Date(value.length === 10 ? `${value}T12:00:00-03:00` : value));
export const fileSize = (n: number) => (n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1_000_000).toFixed(1).replace(".", ",")} MB`);
/** Dia no formato de campo de data, a contar de hoje. */
export const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
