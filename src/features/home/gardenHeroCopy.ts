import { formatTemplate } from "../../utils/formatters";
import { Copy } from "../../i18n/en";
import { LevelCode } from "../../domain/models/content";
import { GardenHeroModel } from "./gardenHeroModel";

export interface GardenHeroCopyInput {
  copy: Copy;
  level: LevelCode;
  model: Pick<GardenHeroModel, "isCompleted" | "isInProgress" | "isLevelDone">;
  unitNumber: number;
  unitCount: number;
  practiceTargetCount: number;
  dailyXpEarned: number;
  dailyXpTarget: number;
}

export interface GardenHeroCopy {
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
}

const removeTrailingArrow = (label: string) => label.replace(/\s*→\s*$/, "");

function ctaLabelFor(home: Copy["home"], { isLevelDone, isCompleted, isInProgress }: GardenHeroCopyInput["model"]) {
  if (isLevelDone) return home.heroGoToPracticeHubCta;
  if (isCompleted) return home.heroCompletedCta;
  return isInProgress ? home.continuePractice : home.start;
}

/** Picks the hero card's visible text for the current practice state. */
export function createGardenHeroCopy(input: GardenHeroCopyInput): GardenHeroCopy {
  const { copy: { home }, level, model, practiceTargetCount, dailyXpEarned, dailyXpTarget } = input;
  const { isLevelDone, isCompleted } = model;
  const unitLabel = home.unitLabel
    .replace("{current}", String(input.unitNumber))
    .replace("{total}", String(input.unitCount));
  const countLabel = `${practiceTargetCount} ${formatTemplate(home.wordCountSuffix, { count: practiceTargetCount })}`;
  const reward = isCompleted ? dailyXpEarned : dailyXpTarget;
  const ctaLabel = removeTrailingArrow(ctaLabelFor(home, model));
  if (isLevelDone) {
    return {
      eyebrow: home.promotionEyebrow,
      title: home.heroLevelDoneTitle,
      subtitle: home.heroLevelDoneSubtitle,
      ctaLabel,
    };
  }
  return {
    eyebrow: isCompleted
      ? home.heroCompletedEarned.replace("{xp}", String(dailyXpEarned))
      : `${level} · ${unitLabel.toUpperCase()}`,
    title: isCompleted ? home.heroCompletedTitle : home.heroNotStarted,
    subtitle: `${countLabel} · +${reward} XP · ${home.heroDuration}`,
    ctaLabel,
  };
}
