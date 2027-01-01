import type { Audience, Category, InterestKind, ItemKind, PostKind, Reaction, Space } from "./types";

type Option<T extends string> = { value: T; label: string };

export const AUDIENCE: Record<Audience, string> = {
  organization: "Todo o grupo", company: "Minha empresa", branch: "Minha filial", department: "Meu departamento",
  connections: "Minhas conexões", only_me: "Somente eu", community: "Comunidade",
};
/** Filial e departamento só aparecem para quem tem esses dados na lista oficial. */
export function audienceOptions(me: { branch: string | null; department: string | null }): Option<Audience>[] {
  return (["organization", "company", "branch", "department", "connections", "only_me"] as const)
    .filter((a) => (a !== "branch" || me.branch) && (a !== "department" || me.department))
    .map((value) => ({ value, label: AUDIENCE[value] }));
}
/** Como a audiência aparece para quem lê a publicação de outra pessoa. */
export const AUDIENCE_SEEN: Record<Audience, string> = {
  organization: "Todo o grupo", company: "Só a empresa", branch: "Só a filial", department: "Só o departamento",
  connections: "Só conexões", only_me: "Somente eu", community: "Comunidade",
};

export const SPACES: Option<Space>[] = [{ value: "personal", label: "Vida pessoal" }, { value: "professional", label: "Vida profissional" }];
export const KINDS: Option<PostKind>[] = [
  { value: "post", label: "Publicação" }, { value: "achievement", label: "Conquista" }, { value: "recommendation", label: "Recomendação" },
];
export const REACTIONS: { value: Reaction; label: string; emoji: string }[] = [
  { value: "like", label: "Curtir", emoji: "👍" }, { value: "love", label: "Amei", emoji: "❤️" }, { value: "celebrate", label: "Parabéns", emoji: "👏" },
  { value: "support", label: "Conte comigo", emoji: "🤝" }, { value: "learned", label: "Aprendi", emoji: "💡" },
];
export const INTERESTS: (Option<InterestKind> & { example: string })[] = [
  { value: "sport", label: "Esportes", example: "Corrida, futebol" }, { value: "hobby", label: "Hobbies", example: "Fotografia, culinária" },
  { value: "game", label: "Jogos", example: "Xadrez, Free Fire" }, { value: "music", label: "Música", example: "Samba, rock" },
  { value: "travel", label: "Viagens", example: "Serra, praia" }, { value: "other", label: "Outros interesses", example: "Voluntariado, leitura" },
];
export const ITEMS: Option<ItemKind>[] = [
  { value: "education", label: "Formação" }, { value: "course", label: "Curso" }, { value: "certification", label: "Certificação" },
  { value: "experience", label: "Experiência" }, { value: "project", label: "Projeto" },
];
export const CATEGORIES: Option<Category>[] = [
  { value: "sport", label: "Esporte" }, { value: "outdoors", label: "Ar livre" }, { value: "games", label: "Jogos" }, { value: "food", label: "Culinária" },
  { value: "travel", label: "Viagens" }, { value: "pets", label: "Animais de estimação" }, { value: "arts", label: "Arte e fotografia" },
  { value: "reading", label: "Leitura" }, { value: "technology", label: "Tecnologia" }, { value: "career", label: "Trabalho e carreira" },
  { value: "volunteering", label: "Voluntariado" }, { value: "other", label: "Outros" },
];
export const REASONS = [
  { value: "disrespect", label: "Desrespeito" }, { value: "harassment", label: "Assédio" }, { value: "discrimination", label: "Discriminação" },
  { value: "inappropriate", label: "Conteúdo inadequado" }, { value: "exposure", label: "Exposição indevida de alguém" },
  { value: "confidential", label: "Informação confidencial" }, { value: "spam", label: "Spam" }, { value: "rules", label: "Outra violação das regras" },
];
export const labelOf = (list: { value: string; label: string }[], value: string) => list.find((x) => x.value === value)?.label ?? value;

const ZONE = "America/Sao_Paulo";
const day = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: ZONE });
const dayYear = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: ZONE });
export function since(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 1440) return `há ${Math.floor(minutes / 60)} h`;
  return (minutes < 1440 * 300 ? day : dayYear).format(new Date(iso));
}
export function tenure(hired: string, now = new Date()): string {
  const start = new Date(`${hired}T12:00:00Z`);
  const months = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + now.getUTCMonth() - start.getUTCMonth() - (now.getUTCDate() < start.getUTCDate() ? 1 : 0);
  if (months < 1) return "Chegou há pouco";
  const n = months < 12 ? months : Math.floor(months / 12);
  return `${n} ${months < 12 ? (n === 1 ? "mês" : "meses") : n === 1 ? "ano" : "anos"} de casa`;
}
export const mediaUrl = (bucket: "avatars" | "posts" | "communities" | "events", path: string) => `/midia/${bucket}/${path}`;
