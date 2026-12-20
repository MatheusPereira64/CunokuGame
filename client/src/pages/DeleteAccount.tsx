import { useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/Button";
import { ContactLine, InfoPage, infoLinkClass } from "@/components/InfoPage";
import { PasswordResetForm } from "@/components/PasswordResetForm";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/contexts/i18n-context";
import { authErrorKey } from "@/lib/authErrors";
import { deleteRankAccount, fetchPasswordResetAvailable, fetchRankMe, isRankLoggedIn, type PublicRankProfile } from "@/lib/rankAuth";

/**
 * Exclusão da conta (/excluir-conta). Serve ao app e também a quem já desinstalou:
 * sem sessão neste aparelho, o e-mail e a senha bastam.
 */
export default function DeleteAccount() {
  const { t } = useI18n();
  const [profile, setProfile] = useState<PublicRankProfile | null>(null);
  const [loading, setLoading] = useState(isRankLoggedIn);
  const [deleted, setDeleted] = useState(false);
  const [canReset, setCanReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    void fetchPasswordResetAvailable().then(setCanReset);
    if (!isRankLoggedIn()) return;
    void fetchRankMe()
      .then(setProfile)
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  if (deleted) {
    return (
      <InfoPage title={t("deleteAccount.doneTitle")}>
        <p className="flex items-start gap-2" role="status">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden /> {t("deleteAccount.done")}
        </p>
      </InfoPage>
    );
  }

  return (
    <InfoPage title={t("deleteAccount.title")}>
      <p>{t("deleteAccount.intro")}</p>
      <h2 className="mt-4 font-bold text-indigo-900">{t("deleteAccount.erasedTitle")}</h2>
      <ul className="mt-1 list-disc space-y-1 pl-5">
        {["account", "results", "social", "push"].map((item) => (
          <li key={item}>{t(`deleteAccount.erased.${item}`)}</li>
        ))}
      </ul>
      <p className="mt-3">
        {t("deleteAccount.kept")} <Link href="/privacidade" className={infoLinkClass}>{t("privacy.title")}</Link>.
      </p>

      <div className="mt-5 rounded-xl border-2 border-red-200 bg-red-50/60 p-4">
        {loading && <p className="text-center text-gray-600">{t("competition.loading")}</p>}
        {!loading && resetting && (
          <PasswordResetForm
            initialEmail={profile?.email ?? ""}
            onCancel={() => setResetting(false)}
            onDone={(rp) => {
              setProfile(rp);
              setResetting(false);
            }}
          />
        )}
        {!loading && !resetting && (
          <DeleteForm profile={profile} onDeleted={() => setDeleted(true)} onForgot={canReset ? () => setResetting(true) : undefined} />
        )}
      </div>
      <div className="mt-4 text-xs text-gray-600">
        <ContactLine />
      </div>
    </InfoPage>
  );
}

function DeleteForm({ profile, onDeleted, onForgot }: { profile: PublicRankProfile | null; onDeleted: () => void; onForgot?: () => void }) {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Conta antiga, sem e-mail nem senha: confirma com o nome de usuário */
  const legacy = profile !== null && !profile.email;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await deleteRankAccount(legacy ? { nickname: secret } : profile ? { password: secret } : { email, password: secret });
      onDeleted();
    } catch (err: any) {
      const code = String(err?.message || "");
      setError(t(legacy && code === "invalid_credentials" ? "deleteAccount.error.nickname" : authErrorKey(code)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      {profile ? (
        <p className="break-words">
          {t("deleteAccount.signedInAs")} <strong>{profile.nickname ? `@${profile.nickname}` : profile.displayName || profile.email}</strong>
        </p>
      ) : (
        <>
          <p>{t("deleteAccount.signedOut")}</p>
          <div className="space-y-1.5">
            <Label htmlFor="deleteEmail">{t("rank.email")}</Label>
            <Input
              id="deleteEmail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              className="bg-white"
            />
          </div>
        </>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="deleteSecret">{t(legacy ? "deleteAccount.typeNickname" : "rank.password")}</Label>
        <Input
          id="deleteSecret"
          type={legacy ? "text" : "password"}
          required
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          autoComplete={legacy ? "off" : "current-password"}
          autoCapitalize="none"
          maxLength={legacy ? 17 : 128}
          className="bg-white"
        />
        {!legacy && onForgot && (
          <button type="button" className={`${infoLinkClass} min-h-11 text-xs`} onClick={onForgot}>{t("reset.forgot")}</button>
        )}
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
        <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="h-5 w-5 shrink-0 accent-red-600" />
        <span>{t("deleteAccount.understood")}</span>
      </label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" isLoading={busy} disabled={!understood || !secret}>
        {t("deleteAccount.submit")}
      </Button>
    </form>
  );
}
