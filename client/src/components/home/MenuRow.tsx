import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface MenuRowProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  /** Texto curto à direita, como o progresso do álbum */
  detail?: ReactNode;
  compact?: boolean;
}

/** Linha de lista que abre uma janela: usada nas abas do menu inicial e na engrenagem. */
export const MenuRow = forwardRef<HTMLButtonElement, MenuRowProps>(function MenuRow(
  { icon: Icon, label, detail, compact = false, className, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "flex w-full items-center gap-3 rounded-xl border border-indigo-100 bg-white/95 text-left shadow-sm transition-colors",
        "hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:bg-indigo-100",
        compact ? "min-h-11 px-3 py-2" : "min-h-14 px-4 py-3",
        className,
      )}
      {...props}
    >
      <Icon className={cn("shrink-0 text-indigo-700", compact ? "h-4 w-4" : "h-5 w-5")} aria-hidden />
      <span className={cn("min-w-0 flex-1 truncate font-semibold text-indigo-950", compact ? "text-sm" : "text-base")}>{label}</span>
      {detail != null && <span className="shrink-0 text-xs font-medium text-gray-500">{detail}</span>}
      <ChevronRight className="h-4 w-4 shrink-0 text-indigo-300" aria-hidden />
    </button>
  );
});
