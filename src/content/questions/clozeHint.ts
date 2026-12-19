const BLANK = "___";

/**
 * A hint that gives context without giving the answer: the example sentence with
 * the target word blanked out. Safe in both directions, since it never shows the
 * English word (Pick the Word) nor the Turkish meaning (Meaning Match).
 */
export function clozeHint(word: string, sentence: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’]");
  const pattern = new RegExp(`(?<![A-Za-z])${escaped}(?:s|es|ed|d|ing)?(?![A-Za-z])`, "gi");
  const blanked = sentence.replace(pattern, BLANK);
  if (blanked !== sentence) return `Örnek cümle: “${blanked}”`;
  const parts = word.trim().split(/\s+/).length;
  return parts > 1 ? `İpucu: ${parts} kelimelik bir kalıp.` : `İpucu: kelime ${word.length} harfli.`;
}
