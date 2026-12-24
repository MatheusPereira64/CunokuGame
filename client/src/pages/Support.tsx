import { Link } from "wouter";
import { ContactLine, InfoPage, infoLinkClass } from "@/components/InfoPage";
import { useI18n } from "@/contexts/i18n-context";

/** Músicas com licença aberta que pede crédito (docs/AUDIO_ORIGEM.md). */
const MUSIC_CREDITS = [
  { title: "Shenyang", artist: "Kevin MacLeod (incompetech.com)", url: "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600066" },
  { title: "Chinatown (Healing)", artist: "PeriTune", url: "https://peritune.com/blog/2017/06/22/chinatown/" },
];
const CC_BY = "https://creativecommons.org/licenses/by/4.0/";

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
      <h2 className="mt-5 text-base font-bold text-indigo-900">{t("support.musicTitle")}</h2>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {MUSIC_CREDITS.map(({ title, artist, url }) => (
          <li key={title}>
            <a href={url} target="_blank" rel="noreferrer" className={infoLinkClass}>{title}</a>, {artist}.{" "}
            <a href={CC_BY} target="_blank" rel="noreferrer" className={infoLinkClass}>CC BY 4.0</a> ({t("support.musicChanges")}).
          </li>
        ))}
      </ul>
      <p className="mt-6 flex flex-wrap gap-x-4 gap-y-2 border-t border-gray-100 pt-4">
        <Link href="/privacidade" className={infoLinkClass}>{t("privacy.title")}</Link>
        <Link href="/excluir-conta" className={infoLinkClass}>{t("deleteAccount.title")}</Link>
      </p>
    </InfoPage>
  );
}
