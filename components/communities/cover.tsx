import { BookOpen, Briefcase, Cpu, Flame, Gamepad2, HeartHandshake, Palette, PawPrint, Plane, Shapes, Trees, Trophy } from "lucide-react";
import { mediaUrl } from "@/lib/social/labels";
import type { Category } from "@/lib/social/types";

// Cada categoria tem cor e símbolo próprios, para reconhecer de longe mesmo sem foto.
const LOOK: Record<Category, { from: string; to: string; Icon: typeof Trophy }> = {
  sport: { from: "#0b57d6", to: "#12b6e8", Icon: Trophy }, outdoors: { from: "#0f6b52", to: "#36b37e", Icon: Trees },
  games: { from: "#4c2fb8", to: "#9a6bff", Icon: Gamepad2 }, food: { from: "#a3370c", to: "#f08a3c", Icon: Flame },
  travel: { from: "#0d6f8f", to: "#3fc3d9", Icon: Plane }, pets: { from: "#8a4b14", to: "#d99a4e", Icon: PawPrint },
  arts: { from: "#96265f", to: "#e86aa6", Icon: Palette }, reading: { from: "#2f4a7d", to: "#7c9bd6", Icon: BookOpen },
  technology: { from: "#07122b", to: "#1673ff", Icon: Cpu }, career: { from: "#243b6b", to: "#4f7fd9", Icon: Briefcase },
  volunteering: { from: "#a32a3f", to: "#f07a86", Icon: HeartHandshake }, other: { from: "#33415c", to: "#7488ad", Icon: Shapes },
};
export const categoryColor = (c: Category) => LOOK[c].from;

export function Cover({ community, bucket = "communities", large = false, className = "" }: { community: { category: Category; cover: string | null }; bucket?: "communities" | "events"; large?: boolean; className?: string }) {
  const { from, to, Icon } = LOOK[community.category];
  if (community.cover) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={mediaUrl(bucket, community.cover)} alt="" loading="lazy" decoding="async" className={`w-full bg-sunken object-cover ${className}`} />;
  }
  return (
    <div aria-hidden="true" className={`relative overflow-hidden ${className}`} style={{ background: `linear-gradient(115deg, ${from}, ${to})` }}>
      <svg viewBox="0 0 400 140" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        {[0, 1, 2].map((i) => <path key={i} d={`M-10 ${40 + i * 34}C90 ${10 + i * 34} 150 ${110 + i * 20} 250 ${70 + i * 26}S360 ${20 + i * 30} 410 ${50 + i * 30}`} fill="none" stroke="#fff" strokeOpacity={0.28 - i * 0.07} strokeWidth="1.5" />)}
      </svg>
      <Icon className={`absolute -rotate-12 text-white/25 ${large ? "-right-6 -bottom-8 size-48 md:size-72" : "-right-3 -bottom-5 size-32"}`} strokeWidth={1.25} />
    </div>
  );
}
