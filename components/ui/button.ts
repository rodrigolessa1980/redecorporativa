export type ButtonTone = "primary" | "quiet" | "danger" | "subtle" | "light";

const TONES: Record<ButtonTone, string> = {
  primary: "bg-action text-on-action hover:bg-action-hover",
  quiet: "border border-line bg-surface text-ink hover:bg-sunken",
  danger: "bg-danger-soft text-danger hover:brightness-95",
  subtle: "text-danger hover:bg-danger-soft",
  light: "bg-white text-[#0b4f5c] hover:bg-[#d5f5ea]",
};

export const buttonClass = (tone: ButtonTone = "primary", size: "md" | "sm" = "md") =>
  `inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors disabled:opacity-60 ${
    size === "md" ? "min-h-12 px-6" : "min-h-10 px-4 text-sm"} ${TONES[tone]}`;
