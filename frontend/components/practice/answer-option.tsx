import type { CorrectOption } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  option: CorrectOption;
  text: string;
  selected: boolean;
  disabled?: boolean;
  state?: "correct" | "incorrect" | "neutral";
  onSelect: (option: CorrectOption) => void;
};

export function AnswerOption({ option, text, selected, disabled, state = "neutral", onSelect }: Props) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(option)}
      className={cn(
        "flex min-h-14 w-full items-center gap-3 rounded-md border p-4 text-left transition-colors",
        selected ? "border-primary bg-primary/5" : "border-border bg-card hover:bg-muted",
        state === "correct" && "border-emerald-500 bg-emerald-50",
        state === "incorrect" && "border-primary bg-primary/5",
      )}
      aria-pressed={selected}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-sm font-bold">{option}</span>
      <span className="text-sm font-medium sm:text-base">{text}</span>
    </button>
  );
}
