import { Link } from "wouter";
import { ContactLine, InfoPage, infoLinkClass } from "@/components/InfoPage";
import { POLICY_DATE, PRIVACY_POLICY } from "@/content/privacyPolicy";
import { useI18n } from "@/contexts/i18n-context";

/** Política de privacidade (/privacidade): o texto vem junto com o jogo, então abre até sem internet. */
export default function Privacy() {
  const { t, language } = useI18n();
  const policy = PRIVACY_POLICY[language];
  const [year, month, day] = POLICY_DATE.split("-");
  const date = language === "en" ? POLICY_DATE : `${day}/${month}/${year}`;
  return (
    <InfoPage title={t("privacy.title")}>
      <p className="mb-4 text-xs text-gray-500">{t("privacy.updated", { date })}</p>
      <p>{policy.intro}</p>
      {policy.sections.map((section) => (
        <section key={section.title} className="mt-5 space-y-2">
          <h2 className="text-base font-bold text-indigo-900">{section.title}</h2>
          {section.body.map((block) =>
            typeof block === "string" ? (
              <p key={block}>{block}</p>
            ) : (
              <ul key={block[0]} className="list-disc space-y-1 pl-5">
                {block.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ),
          )}
        </section>
      ))}
      <section className="mt-5 space-y-2">
        <h2 className="text-base font-bold text-indigo-900">{t("privacy.contact")}</h2>
        <ContactLine />
      </section>
      <p className="mt-6 border-t border-gray-100 pt-4">
        <Link href="/excluir-conta" className={infoLinkClass}>{t("deleteAccount.title")}</Link>
      </p>
    </InfoPage>
  );
}
