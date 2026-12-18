/** Código da sala ou do convite, apelido do perfil e bilhete da fila, quando aparecem no caminho. */
const PATH_IDS = /\/(game|join|p|rooms|matchmaking)\/[^/?#\s"']+/g;
/** O id do jogador abre o assento dele na sala: nunca pode sair do aparelho. */
const QUERY_IDS = /([?&](?:player|code|token|queue)=)[^&#\s"']*/g;

/** Tira de um endereço (ou texto com endereços) o que identifica a sala e o jogador. */
export function scrubUrl(text: string): string {
  return text.replace(PATH_IDS, "/$1/:code").replace(QUERY_IDS, "$1:hidden");
}

/** O mesmo, em todos os textos de um relatório (erro, histórico de navegação, cabeçalhos). */
export function scrubDeep<T>(value: T, depth = 0): T {
  if (typeof value === "string") return scrubUrl(value) as T;
  if (!value || typeof value !== "object" || depth > 12) return value;
  if (Array.isArray(value)) return value.map((item) => scrubDeep(item, depth + 1)) as T;
  if (Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrubDeep(item, depth + 1)])) as T;
}
