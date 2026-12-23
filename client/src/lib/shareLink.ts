import { Capacitor } from "@capacitor/core";
import { copyToClipboard } from "@/lib/clipboard";

/** Manda texto e link pela janela de compartilhar do aparelho; sem ela, copia os dois. */
export async function shareLink(text: string, url: string): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  if (Capacitor.isNativePlatform()) {
    try {
      const { Share } = await import("@capacitor/share");
      await Share.share({ title: "Cunoku", text, url });
      return "shared";
    } catch {
      return "cancelled";
    }
  }
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "Cunoku", text, url });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
    }
  }
  return (await copyToClipboard(`${text}\n${url}`)) ? "copied" : "failed";
}
