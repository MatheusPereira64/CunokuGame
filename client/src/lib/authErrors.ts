/** Código de erro da conta, como o servidor manda → texto na tela. */
const AUTH_ERRORS: Record<string, string> = {
  nickname_taken: "rank.error.nicknameTaken",
  invalid_credentials: "rank.error.credentials",
  name_not_allowed: "moderation.nameNotAllowed",
  account_suspended: "moderation.suspended",
  invalid_nickname: "rank.error.nickname",
  invalid_email: "rank.error.email",
  invalid_password: "rank.error.password",
  email_taken: "rank.error.emailTaken",
  email_already_linked: "rank.error.emailLinked",
  invalid_code: "reset.error.code",
  mail_unavailable: "reset.error.unavailable",
  admin_account: "deleteAccount.error.admin",
  unauthorized: "rank.sessionExpired",
};

export function authErrorKey(code: string): string {
  return AUTH_ERRORS[code] ?? "rank.error.generic";
}
