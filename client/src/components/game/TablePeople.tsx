import { createContext, useContext } from "react";
import { ReportBlock } from "@/components/ReportBlock";
import { useI18n } from "@/contexts/i18n-context";
import type { ReportReason } from "@/lib/moderation";

export interface TablePeople {
  /** As outras pessoas da mesa online; bots e você ficam de fora */
  people: { id: string; name: string }[];
  blocked: ReadonlySet<string>;
  reported: ReadonlySet<string>;
  report: (playerId: string, reason: ReportReason) => void;
  block: (playerId: string) => void;
}

/** Fora de uma mesa online é null, e a engrenagem não mostra a lista. */
export const TablePeopleContext = createContext<TablePeople | null>(null);

/** Lista da engrenagem para denunciar ou bloquear alguém da mesa. */
export function TablePeopleSection() {
  const { t } = useI18n();
  const table = useContext(TablePeopleContext);
  if (!table || table.people.length === 0) return null;
  return (
    <section>
      <h3 className="mb-1 text-sm font-bold text-indigo-900">{t("moderation.tableTitle")}</h3>
      <ul className="space-y-1.5">
        {table.people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-2 rounded-xl border border-gray-200 px-3 py-1">
            <span className="min-w-0 truncate text-sm font-bold text-indigo-950">{p.name}</span>
            <ReportBlock
              name={p.name}
              reported={table.reported.has(p.id)}
              blocked={table.blocked.has(p.id)}
              onReport={(reason) => table.report(p.id, reason)}
              onBlock={() => table.block(p.id)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
