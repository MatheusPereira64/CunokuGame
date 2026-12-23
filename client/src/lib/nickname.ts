import { randomInt } from "@shared/secureRandom";
import type { Language } from "@/contexts/i18n-context";
import { saveProfile } from "./playerProfile";

/** Mesma ordem nos três idiomas: trocar o idioma traduz o apelido em vez de sortear outro. */
const ANIMALS: Record<Language, readonly string[]> = {
  pt: ["Raposa", "Lobo", "Panda", "Dragão", "Coruja", "Tigre", "Coelho", "Urso", "Falcão", "Tartaruga", "Golfinho", "Lince"],
  es: ["Zorro", "Lobo", "Panda", "Dragón", "Búho", "Tigre", "Conejo", "Oso", "Halcón", "Tortuga", "Delfín", "Lince"],
  en: ["Fox", "Wolf", "Panda", "Dragon", "Owl", "Tiger", "Rabbit", "Bear", "Falcon", "Turtle", "Dolphin", "Lynx"],
};

const animal = randomInt(ANIMALS.pt.length);
const number = 10 + randomInt(90);

/** Apelido sorteado uma vez por visita: o que aparece no campo é o que vai para a mesa. */
export function suggestedNickname(language: Language): string {
  return `${ANIMALS[language][animal]} ${number}`;
}

/** Nome digitado que os outros jogadores não podem ver. O servidor também confere. */
export { isOffensiveName } from "@shared/nameFilter";

/** Nome para entrar na partida. Sem nome digitado, usa o apelido sorteado e guarda para a próxima vez. */
export function nameOrNickname(typed: string, language: Language): string {
  const name = typed.trim();
  if (name) return name;
  const nickname = suggestedNickname(language);
  saveProfile({ displayName: nickname });
  return nickname;
}
