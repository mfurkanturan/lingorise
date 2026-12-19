const BLANK = "___";

const IRREGULAR: Record<string, string> = {
  be: "is|am|are|was|were|been|being",
  catch: "caught|catching",
  change: "changed|changing",
  charge: "charged|charging",
  have: "has|had|having",
  make: "made|making",
  spend: "spent|spending",
  take: "took|taken|taking",
  save: "saved|saving",
  invite: "invited|inviting",
  recycle: "recycled|recycling",
};
const DETERMINERS = new Set(["a", "an", "the", "my", "your", "someone", "something"]);

function tokenPattern(token: string): string {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’]");
  const irregular = IRREGULAR[token.toLowerCase()];
  return `(?:${escaped}(?:s|es|ed|d|ing)?${irregular ? `|${irregular}` : ""})`;
}

/** Matches the word or phrase, letting a determiner be swapped or a word slip in. */
function targetPattern(word: string): RegExp {
  const tokens = word.trim().split(/\s+/);
  const core = tokens.filter((token) => !DETERMINERS.has(token.toLowerCase()));
  const body = core.map(tokenPattern).join("(?:[\\s,]+[A-Za-z’'-]+){0,2}?[\\s-]+");
  return new RegExp(`(?<![A-Za-z])${body}(?![A-Za-z])`, "gi");
}

/**
 * A hint that gives context without giving the answer: the example sentence with
 * the target word blanked out. Safe in both directions, since it never shows the
 * English word (Pick the Word) nor the Turkish meaning (Meaning Match).
 */
export function clozeHint(word: string, sentence: string): string {
  const blanked = sentence.replace(targetPattern(word), BLANK);
  if (blanked !== sentence) return `Örnek cümle: “${blanked}”`;
  const parts = word.trim().split(/\s+/).length;
  return parts > 1 ? `İpucu: ${parts} kelimelik bir kalıp.` : `İpucu: kelime ${word.length} harfli.`;
}
