import { Ionicons } from "@expo/vector-icons";
import { Copy } from "../../../i18n/en";

type HomeKey = keyof Copy["home"];
type ConditionKey = "badgeConditionFirstStep" | "badgeConditionQuickGrow" | "badgeConditionGardenLover" | "badgeConditionStreak3" | "badgeConditionMasterReview";
export interface BadgeItemData {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  name: string;
  condition: string;
}

const fixedBadges: Array<Pick<BadgeItemData, "id" | "icon"> & { nameKey: HomeKey; conditionKey: ConditionKey }> = [
  { id: "badge_first_step", icon: "leaf", nameKey: "badgeNameFirstStep", conditionKey: "badgeConditionFirstStep" },
  { id: "badge_quick_grow", icon: "flash", nameKey: "badgeNameQuickGrow", conditionKey: "badgeConditionQuickGrow" },
  { id: "badge_garden_lover", icon: "flower", nameKey: "badgeNameGardenLover", conditionKey: "badgeConditionGardenLover" },
  { id: "badge_streak_3", icon: "flame", nameKey: "badgeNameStreak3", conditionKey: "badgeConditionStreak3" },
  { id: "badge_master_review", icon: "ribbon", nameKey: "badgeNameMasterReview", conditionKey: "badgeConditionMasterReview" },
];

export function getBadgeItems(copy: Copy, unlockedBadges: string[]): BadgeItemData[] {
  const regular = fixedBadges.map(badge => ({
    id: badge.id,
    icon: badge.icon,
    name: copy.home[badge.nameKey],
    condition: copy.home[badge.conditionKey],
  }));
  const levelBadges = unlockedBadges
    .filter(id => /^badge_level_[a-z0-9]+_complete$/.test(id))
    .map(id => {
      const level = id.replace("badge_level_", "").replace("_complete", "").toUpperCase();
      return {
        id,
        icon: "trophy" as keyof typeof Ionicons.glyphMap,
        name: (copy.home.badgeLevelCompleteName).replace("{level}", level),
        condition: (copy.home.badgeConditionLevelComplete).replace("{level}", level),
      };
    });
  return [...regular, ...levelBadges];
}
