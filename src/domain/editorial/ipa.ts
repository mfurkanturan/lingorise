import {
  MeaningMatchQuestion
} from "../models/content";
import { IpaProvenance } from "./types";

type IpaDialect = IpaProvenance["dialect"];
type IpaVerificationStatus = IpaProvenance["verificationStatus"];

const AUTHORITATIVE_SOURCE_MARKERS = [
  "oxford", "cambridge", "corpus", "word list", "proficiency", "editorial review", "editorial rewrite", "cefr",
];
const UNTRUSTED_SOURCE_MARKERS = ["synthetic", "unverified", "template"];

// Dialect heuristics
function detectDialect(rawIpa: string, lowerSource: string): IpaDialect {
  const hasAmEMarkers = /ɑːr|ɜːr|ɔːr|ɪr|ʊr|eər|ɝ|ɚ/.test(rawIpa) ||
    lowerSource.includes("ame") || lowerSource.includes("american");
  const hasBrEMarkers = /ɒ|əʊ|iə|eə/.test(rawIpa) ||
    lowerSource.includes("bre") || lowerSource.includes("british") || lowerSource.includes("cambridge");

  if (hasAmEMarkers && hasBrEMarkers) return "both";
  if (hasAmEMarkers) return "AmE";
  if (hasBrEMarkers) return "BrE";
  if (lowerSource.includes("oxford") || lowerSource.includes("webster") || /^\/[^/]+\/$/.test(rawIpa)) return "both";
  return "unknown";
}

// Requires verified source provenance
function hasAuthoritativeSource(source: string, lowerSource: string): boolean {
  return source.length > 0 &&
    !UNTRUSTED_SOURCE_MARKERS.some((marker) => lowerSource.includes(marker)) &&
    AUTHORITATIVE_SOURCE_MARKERS.some((marker) => lowerSource.includes(marker));
}

// Verification status
function verifyIpa(rawIpa: string, source: string, lowerSource: string): IpaVerificationStatus {
  const isValidIpaSyntax = /^[/[]?[a-zA-Z0-9ˈˌːæɑɒɔəɛɪʊʌθðʃʒŋʔɜɡ\u0250-\u02AF\u02B0-\u02FF():. \-,/\]]+[/\]]?$/.test(rawIpa);
  if (!isValidIpaSyntax) return "failed";
  return hasAuthoritativeSource(source, lowerSource) ? "verified" : "pending";
}

export function auditIpaProvenance(question: MeaningMatchQuestion): IpaProvenance {
  const rawIpa = (question.phonetic || "").trim();
  const source = (question.source || "").trim();

  if (!rawIpa) {
    return {
      value: "",
      dialect: "unknown",
      source,
      verificationStatus: "failed",
    };
  }

  const lowerSource = source.toLowerCase();
  return {
    value: rawIpa,
    dialect: detectDialect(rawIpa, lowerSource),
    source,
    verificationStatus: verifyIpa(rawIpa, source, lowerSource),
  };
}
