import { Download, FileSpreadsheet, FileText, Presentation } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/page";
import { fileSize } from "@/lib/knowledge/labels";
import type { Attachment } from "@/lib/knowledge/types";
import type { Person } from "@/lib/social/types";

const URL_IN_TEXT = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g;
/** Texto como a pessoa escreveu, com os endereços clicáveis. */
export function Prose({ children, className = "" }: { children: string; className?: string }) {
  return (
    <p className={`leading-relaxed break-words whitespace-pre-wrap ${className}`}>
      {children.split(URL_IN_TEXT).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-accent underline">{part}</a> : part))}
    </p>
  );
}

const Icon = ({ mime }: { mime: string }) => {
  const I = /sheet|csv/.test(mime) ? FileSpreadsheet : mime.includes("presentation") ? Presentation : FileText;
  return <I className="size-5 shrink-0 text-accent" aria-hidden="true" />;
};
export function Attachments({ files }: { files: Attachment[] }) {
  const photos = files.filter((f) => f.mime === "image/webp"), docs = files.filter((f) => f.mime !== "image/webp");
  if (!files.length) return null;
  return (
    <div className="grid gap-3">
      {photos.length > 0 && (
        <ul aria-label="Imagens" className="flex flex-wrap gap-3">
          {photos.map((f, i) => (
            <li key={f.id} className="max-w-full">
              <a href={`/anexo/${f.id}`} target="_blank" className="block overflow-hidden rounded-2xl border border-line bg-sunken">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/anexo/${f.id}`} alt={f.alt || `Imagem ${i + 1}, abrir em tamanho real`} width={f.width ?? undefined} height={f.height ?? undefined} loading="lazy" className="max-h-72 w-auto object-contain" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {docs.length > 0 && (
        <ul aria-label="Anexos" className="flex flex-wrap gap-2">
          {docs.map((f) => (
            <li key={f.id} className="max-w-full">
              <a href={`/anexo/${f.id}`} download={f.name} className="flex min-h-12 items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-2 hover:bg-sunken">
                <Icon mime={f.mime} /><span className="min-w-0"><span className="block font-semibold break-all">{f.name}</span>{f.size && <span className="block text-sm text-soft">{fileSize(f.size)}</span>}</span>
                <Download className="size-4 shrink-0 text-soft" aria-label="Baixar" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Quem escreveu. Sem nome quando a pessoa saiu da empresa ou há bloqueio. */
export function Byline({ person, children, small = false }: { person: Person | null; children?: React.ReactNode; small?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={person?.name ?? "Colega"} src={person?.avatar} className={small ? "size-9 text-xs" : "size-11"} />
      <div className="min-w-0 leading-snug">
        {person ? <Link href={`/perfil/${person.id}`} className="font-semibold break-words hover:underline">{person.name}</Link> : <span className="font-semibold">Colega</span>}
        <p className="text-sm text-soft">{[person?.job_title ?? person?.company].filter(Boolean).join("")}{children}</p>
      </div>
    </div>
  );
}

export function Tags({ tags, base }: { tags: string[]; base: string }) {
  if (!tags.length) return null;
  return (
    <ul aria-label="Assuntos" className="flex flex-wrap gap-1.5">
      {tags.map((t) => <li key={t}><Link href={`${base}${encodeURIComponent(t)}`} className="relative inline-flex min-h-7 items-center rounded-full bg-sunken px-3 text-sm font-medium text-soft hover:bg-tint hover:text-accent">{t}</Link></li>)}
    </ul>
  );
}
