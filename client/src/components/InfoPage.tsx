import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { useI18n, type Language } from "@/contexts/i18n-context";
import { GITHUB_OWNER, GITHUB_REPO } from "@/lib/appVersion";
import { CONTACT_EMAIL } from "@/lib/contact";

const LANGUAGES: Language[] = ["pt", "es", "en"];
const linkClass = "font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-900";

/** Página de texto aberta por link direto (política, exclusão de conta): voltar, idioma e cartão branco. */
export function InfoPage({ title, children }: { title: string; children: ReactNode }) {
  const { t, language, setLanguage } = useI18n();
  return (
    <div className="flex min-h-[100dvh] items-start justify-center px-4 pb-10 pt-4">
      <main className="w-full max-w-2xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 pr-3 text-sm font-semibold text-indigo-800 hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden /> {t("profilePage.play")}
          </Link>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
            aria-label={t("privacy.language")}
            className="h-11 rounded-lg border border-indigo-200 bg-white px-2 text-sm text-indigo-900"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>{t(`lang.${lang}`)}</option>
            ))}
          </select>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-white p-4 text-sm leading-relaxed text-gray-700 shadow-xl sm:p-6">
          <h1 className="mb-2 font-display text-2xl text-indigo-900">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}

/** Como falar com quem mantém o jogo. Sem e-mail definido, a página pública de pedidos no GitHub. */
export function ContactLine({ topic = "privacy" }: { topic?: "privacy" | "support" }) {
  const { t } = useI18n();
  if (CONTACT_EMAIL) {
    return (
      <p>
        {t(`${topic}.contactEmail`)}{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>{CONTACT_EMAIL}</a>
      </p>
    );
  }
  return (
    <p>
      {t(`${topic}.contactGithub`)}{" "}
      <a href={`https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/issues/new${topic === "support" ? "/choose" : "?template=privacy_request.yml"}`} target="_blank" rel="noreferrer" className={linkClass}>
        GitHub
      </a>
    </p>
  );
}

export { linkClass as infoLinkClass };
