import type { Audience, Person } from "@/lib/social/types";

export type KnowledgeCategory =
  | "systems" | "processes" | "production" | "logistics" | "maintenance" | "safety" | "quality" | "customers" | "finance" | "people" | "other";
export type Stage = "open" | "discussing" | "in_review" | "solved" | "archived";
export type ArticleState = "current" | "review" | "outdated" | "archived";
export type Area = { company_id: string; company: string; department_id: string | null; department: string | null };
export type Attachment = { id: string; name: string; mime: string; size?: number; width?: number | null; height?: number | null; alt?: string | null };
export type Step = { from: string | null; to: string; note: string | null; at: string; actor: Person | null };
export type Results<T> = { items: T[]; more: boolean };

/** author nulo: a pessoa saiu da empresa ou há um bloqueio entre vocês. */
export type QuestionItem = {
  id: string; title: string; excerpt: string; category: KnowledgeCategory; tags: string[]; stage: Stage; audience: Audience; created_at: string;
  author: Person | null; mine: boolean; area: Area | null; answers: number;
};
export type Answer = {
  id: string; parent_id: string | null; kind: "solution" | "experience"; body: string; created_at: string; edited: boolean; author: Person | null; mine: boolean;
  accepted: boolean; supports: number; supported: boolean; files: Attachment[];
};
export type Question = QuestionItem & {
  problem: string; context: string | null; edited: boolean; assignee: Person | null; files: Attachment[]; can_handle: boolean; can_delete: boolean; audience_locked: boolean;
  history: Step[]; article: { id: string; state: ArticleState; fresh: boolean } | null; replies: Answer[];
};
export type ArticleItem = {
  id: string; title: string; excerpt: string; category: KnowledgeCategory; tags: string[]; state: ArticleState; overdue: boolean; version: number;
  author: Person | null; area: Area; reviewed_at: string; next_review_on: string | null; created_at: string; updated_at: string; audience: Audience;
};
export type Article = ArticleItem & {
  problem: string; solution: string; can_curate: boolean; about: Area | null; question: { id: string; title: string; stage: Stage } | null; sourced: boolean; source_open: boolean;
  files: Attachment[]; people: Person[]; versions: { version: number; note: string | null; at: string; editor: Person | null }[]; history: Step[];
};
export type Similar = { type: "article" | "question"; id: string; title: string; stage: string };
