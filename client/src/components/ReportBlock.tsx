import { useState } from "react";
import { Ban, Flag } from "lucide-react";
import { REPORT_REASONS, type ReportReason } from "@shared/reportReasons";
import { useI18n } from "@/contexts/i18n-context";

const actionClass =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50";

/** Botões de denunciar (com o motivo) e bloquear (com confirmação) uma pessoa. */
export function ReportBlock({ name, busy = false, reported, blocked, onReport, onBlock }: {
  name: string;
  busy?: boolean;
  reported: boolean;
  blocked: boolean;
  onReport: (reason: ReportReason) => void;
  onBlock: () => void;
}) {
  const { t } = useI18n();
  const [step, setStep] = useState<"idle" | "reason" | "block">("idle");

  if (step === "reason" && !reported) {
    return (
      <fieldset className="w-full">
        <legend className="mb-1 text-xs font-semibold text-gray-700">{t("moderation.why")}</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {REPORT_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              disabled={busy}
              className="min-h-11 rounded-lg border border-gray-300 bg-white px-2 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
              onClick={() => {
                onReport(reason);
                setStep("idle");
              }}
            >
              {t(`moderation.reason.${reason}`)}
            </button>
          ))}
        </div>
        <button type="button" className={`${actionClass} text-gray-600`} onClick={() => setStep("idle")}>
          {t("friendsAcc.cancel")}
        </button>
      </fieldset>
    );
  }
  if (step === "block" && !blocked) {
    return (
      <div className="w-full">
        <p className="text-xs text-gray-700">{t("moderation.blockHint")}</p>
        <button
          type="button"
          disabled={busy}
          className={`${actionClass} text-red-700`}
          onClick={() => {
            onBlock();
            setStep("idle");
          }}
        >
          {t("moderation.confirmBlock")}
        </button>
        <button type="button" className={`${actionClass} text-gray-600`} onClick={() => setStep("idle")}>
          {t("friendsAcc.cancel")}
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-1">
      <button
        type="button"
        disabled={reported || busy}
        className={`${actionClass} text-gray-700`}
        aria-label={t("moderation.reportName", { name })}
        onClick={() => setStep("reason")}
      >
        <Flag className="h-3.5 w-3.5" aria-hidden /> {t(reported ? "moderation.reported" : "moderation.report")}
      </button>
      <button
        type="button"
        disabled={blocked || busy}
        className={`${actionClass} text-red-700`}
        aria-label={t("moderation.blockName", { name })}
        onClick={() => setStep("block")}
      >
        <Ban className="h-3.5 w-3.5" aria-hidden /> {t(blocked ? "moderation.blocked" : "moderation.block")}
      </button>
    </div>
  );
}
