import { useState, type FormEvent } from "react";
import { Button } from "@/components/Button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/contexts/i18n-context";
import { authErrorKey } from "@/lib/authErrors";
import { requestRankPasswordReset, resetRankPassword, type PublicRankProfile } from "@/lib/rankAuth";

interface PasswordResetFormProps {
  initialEmail: string;
  onDone: (profile: PublicRankProfile) => void;
  onCancel: () => void;
}

/** Senha esquecida: pede o código por e-mail e cria a senha nova, já entrando na conta. */
export function PasswordResetForm({ initialEmail, onDone, onCancel }: PasswordResetFormProps) {
  const { t, language } = useI18n();
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (sent) onDone(await resetRankPassword({ email, code, password }));
      else {
        await requestRankPasswordReset(email, language);
        setSent(true);
      }
    } catch (err: any) {
      setError(t(authErrorKey(String(err?.message || ""))));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3">
      <p className="text-sm text-gray-700" role="status">{sent ? t("reset.sent", { email: email.trim() }) : t("reset.intro")}</p>
      {!sent && (
        <div className="space-y-1.5">
          <Label htmlFor="resetEmail">{t("rank.email")}</Label>
          <Input
            id="resetEmail"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("rank.emailPlaceholder")}
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
          />
        </div>
      )}
      {sent && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="resetCode">{t("reset.code")}</Label>
            <Input
              id="resetCode"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              className="font-mono text-lg tracking-[0.3em]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="resetPassword">{t("reset.newPassword")}</Label>
            <Input
              id="resetPassword"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("rank.passwordPlaceholder")}
              autoComplete="new-password"
              maxLength={128}
            />
          </div>
        </>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" isLoading={busy} disabled={sent && (code.length < 6 || !password)}>
        {sent ? t("reset.save") : t("reset.send")}
      </Button>
      {sent && (
        <Button type="button" variant="ghost" className="w-full text-sm" disabled={busy} onClick={() => { setSent(false); setCode(""); setError(null); }}>
          {t("reset.again")}
        </Button>
      )}
      <Button type="button" variant="ghost" className="w-full text-sm" onClick={onCancel}>
        {t("reset.back")}
      </Button>
    </form>
  );
}
