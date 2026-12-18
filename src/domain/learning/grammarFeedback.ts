import type { LessonText } from "../models/lessons";

export function grammarHint(input: string, fallback: LessonText): LessonText {
  const text = input.toLowerCase().replace(/[’‘]/g, "'").trim();
  if (/^does\s+\w+\s+(walks|watches|goes|likes)\b/.test(text))
    return { tr: "Does ile soruya doğru başladın. Ana fiili yalın kullan: walks → walk, watches → watch.", en: "Does is the right start. Use the base verb after the subject: walks → walk, watches → watch." };
  if (/\b(did|didn't)\b.*\b(went|visited|bought)\b/.test(text))
    return { tr: "Geçmiş zamanı did taşıyor. Ana fiili yalın biçimine getir: went → go, visited → visit.", en: "Did already carries the past tense. Change the main verb back: went → go, visited → visit." };
  if (/\b(you|they|we) is\b|\bis (you|they|we)\b/.test(text))
    return { tr: "You, we ve they ile are kullan. Soru soruyorsan are öznenin önüne geçer.", en: "Use are with you, we and they. In a question, move are before the subject." };
  if (/\bi (am )?would likes?\b/.test(text) && /\bam would|would likes\b/.test(text))
    return { tr: "Siparişi I would like ile kur. Would önüne am, like sonuna -s ekleme.", en: "Use I would like. Leave out am before would and keep like in its base form." };
  if (/\bmore \w+ier\b|\bmore (slower|faster)\b/.test(text))
    return { tr: "Karşılaştırma eki zaten “daha” anlamını veriyor. More kelimesini kaldır.", en: "The comparative ending already carries the comparison. Remove more." };
  return fallback;
}

export function matchesGrammarAnswer(input: string, answers: string[]) {
  const normalize = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").trim().replace(/[.!?]+$/, "").trim().replace(/\s+/g, " ");
  return answers.some(answer => normalize(input) === normalize(answer));
}
