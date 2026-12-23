import { Link } from "wouter";
import { ContactLine, InfoPage, infoLinkClass } from "@/components/InfoPage";
import { useI18n } from "@/contexts/i18n-context";

/** Suporte (/suporte): endereço de ajuda pedido pelas lojas, com o contato e como denunciar. */
export default function Support() {
  const { t } = useI18n();
  return (
    <InfoPage title={t("support.title")}>
      <ContactLine topic="support" />
      <h2 className="mt-5 text-base font-bold text-indigo-900">{t("support.reportTitle")}</h2>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {["table", "profile", "club"].map((item) => (
          <li key={item}>{t(`support.report.${item}`)}</li>
        ))}
      </ul>
      <p className="mt-2">{t("support.afterReport")}</p>
      <h2 className="mt-5 text-base font-bold text-indigo-900">{t("support.suspendedTitle")}</h2>
      <p className="mt-1">{t("support.suspended")}</p>
      <h2 className="mt-5 text-base font-bold text-indigo-900">{t("support.familyTitle")}</h2>
      <p className="mt-1">{t("support.family")}</p>
      <p className="mt-6 flex flex-wrap gap-x-4 gap-y-2 border-t border-gray-100 pt-4">
        <Link href="/privacidade" className={infoLinkClass}>{t("privacy.title")}</Link>
        <Link href="/excluir-conta" className={infoLinkClass}>{t("deleteAccount.title")}</Link>
      </p>
    </InfoPage>
  );
}
