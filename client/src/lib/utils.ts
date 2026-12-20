import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function fit<T>(flag: boolean | undefined, whenTrue: T, whenFalse: T): T {
  return flag ? whenTrue : whenFalse;
}

/** Botão de ícone na mesa do celular: 36 px à vista e pelo menos 42×44 px para o dedo, ocupando a folga entre eles.
 * Em telas de até 600 px de largura ficam com 28 px, senão o aviso da vez não cabe ao lado. */
export const COMPACT_ICON_BUTTON = "relative h-9 w-9 p-0 max-[600px]:h-7 max-[600px]:w-7 after:absolute after:-inset-1.5 after:content-['']";
/** O mesmo para um grupo de botões prontos. */
export const COMPACT_ICON_GROUP =
  "gap-1.5 [&_button]:relative [&_button]:h-9 [&_button]:w-9 [&_button]:p-0 max-[600px]:[&_button]:h-7 max-[600px]:[&_button]:w-7 [&_button]:after:absolute [&_button]:after:-inset-1.5 [&_button]:after:content-['']";
