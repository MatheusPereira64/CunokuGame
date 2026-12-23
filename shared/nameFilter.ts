/**
 * Filtro de nomes ofensivos: nome na mesa, @usuário, nome de exibição e nome de clube.
 * Vale em português, espanhol e inglês, com truques comuns (letras trocadas por números, repetidas ou separadas).
 *
 * Nenhuma lista pega tudo: o que passar vai para as denúncias. Na dúvida, prefira a lista de palavras
 * inteiras, que não barra nomes comuns (Fagner, Nazaré, Reputação).
 */

/** Procuradas em qualquer parte do nome, mesmo coladas em outras: só entram as que não aparecem em palavras comuns. */
const ANYWHERE = [
  // Português
  "caralho", "buceta", "boceta", "xoxota", "piroca", "punheta", "porra", "fodase", "foder", "foda",
  "arrombad", "cuzao", "cuzinho", "vagabunda", "vadia", "viadinho", "viadao", "traveco", "sapatao",
  "filhodaputa", "filhadaputa", "putaria", "putinha", "putona", "boquete", "siririca", "estupr", "pedofil",
  "macacopreto", "pretoimundo", "retardad", "mongoloide",
  // Espanhol
  "mierda", "pendej", "maricon", "hijodeputa", "hijueputa", "chingatumadre", "polla", "zorra",
  "gilipollas", "follar", "culiao", "violador",
  // Inglês
  "fuck", "bitch", "nigger", "nigga", "faggot", "cunt", "whore", "slut", "pussy", "asshole",
  "dickhead", "motherfuck", "blowjob", "retard", "tranny", "childporn", "porn", "pedophil",
  // Ódio e violência
  "hitler", "nazista", "nazismo", "neonazi", "heilhitler", "siegheil", "kkklan", "kukluxklan", "holocaust",
] as const;

/** Só como palavra inteira: dentro de outras são inofensivas ("puta" em "disputa", "cu" em "Cunoku"). */
const WHOLE_WORD = new Set([
  "cu", "puta", "puto", "putas", "putos", "viado", "viados", "veado", "bicha", "pica", "rola", "pinto", "xereca", "xana", "merda", "bosta",
  "fdp", "vsf", "vtnc", "pqp", "tnc", "corno", "otario", "nazi", "nazis", "racista", "pedo", "penis", "vagina",
  "cona", "cono", "verga", "marica", "sudaca", "culo", "joto",
  "shit", "cock", "dick", "cum", "fag", "fags", "rape", "rapist", "nazista", "kkk", "sex", "sexo", "anal", "tits", "boobs", "kys",
]);

/** Nomes que contêm um dos termos de cima e são inofensivos. */
const INNOCENT = ["scunthorpe", "retardante", "retardatario", "pollack", "pollak", "vadiagem", "apollacion", "apolla"];

const LOOKALIKES: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g",
  "@": "a", "$": "s", "!": "i", "|": "i", "€": "e", "+": "t",
};

function plain(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

const unmask = (text: string) => text.replace(/[013457894@$!|€+]/g, (c) => LOOKALIKES[c] ?? c);

/** "caraaalho" → "caralho"; "porrra" → "pora". O termo passa pelo mesmo corte antes de comparar. */
const squeeze = (text: string) => text.replace(/(.)\1+/g, "$1");

const ANYWHERE_SQUEEZED = ANYWHERE.map(squeeze);
const INNOCENT_SQUEEZED = INNOCENT.map(squeeze);

// Pelo construtor porque o alvo do TS não aceita a flag u no literal
const CAMEL_CASE = new RegExp("([\\p{Ll}\\d])(\\p{Lu})", "gu");

/** Pedaços do nome: separados por espaço, _ - . ' ou por maiúscula no meio ("FilhoDaPuta"). */
function words(raw: string): string[] {
  return plain(raw.replace(CAMEL_CASE, "$1 $2"))
    .split(/[^a-z0-9@$!|€+]+/)
    .filter(Boolean);
}

function isWholeWordBlocked(word: string): boolean {
  if (WHOLE_WORD.has(word)) return true;
  // "puta123": números de enfeite no começo ou no fim não escondem a palavra
  if (WHOLE_WORD.has(word.replace(/^\d+|\d+$/g, ""))) return true;
  const letters = unmask(word);
  return /[a-z]/.test(word) && (WHOLE_WORD.has(letters) || WHOLE_WORD.has(squeeze(letters)));
}

/** true quando o nome não pode aparecer para outros jogadores. */
export function isOffensiveName(raw: string): boolean {
  const parts = words(raw);
  if (parts.some(isWholeWordBlocked)) return true;
  // "p u t a", "f.d.p": letras soltas juntas valem como uma palavra só
  const spelled = parts.every((w) => w.length === 1) ? parts.join("") : "";
  if (spelled.length > 1 && isWholeWordBlocked(spelled)) return true;

  let joined = squeeze(unmask(parts.join("")));
  for (const ok of INNOCENT_SQUEEZED) joined = joined.split(ok).join(" ");
  return ANYWHERE_SQUEEZED.some((term) => joined.includes(term));
}

/** Nome para mostrar na mesa: o próprio, ou vazio quando é ofensivo (quem chama põe um nome neutro). */
export function allowedName(raw: unknown, maxLength = 24): string {
  const name = String(raw ?? "").trim().slice(0, maxLength);
  return isOffensiveName(name) ? "" : name;
}
