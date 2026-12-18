import { PromotionState } from "../../../domain/learning/promotion";
import { useTrack } from "../../../state/useTrack";
import { useEffect, useRef } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { C, radius, spacing } from "../../../theme/colors";
import { Copy } from "../../../i18n/en";
import { LevelCode } from "../../../domain/models/content";
import { formatTemplate } from "../../../utils/formatters";



interface Props {
  copy: Copy;
  level: LevelCode;
  promotion: PromotionState | null;
  visible: boolean;
  onAdvance: (next: LevelCode) => void;
  onDismiss: () => void;
  reduceMotion?: boolean;
}

function usePromotionShownTracking(visible: boolean, promotion: PromotionState | null, level: LevelCode) {
  const track = useTrack();
  const shownForLevelRef = useRef<string | null>(null);
  useEffect(() => {
    if (!visible || !promotion) return;
    if (shownForLevelRef.current === level) return;
    shownForLevelRef.current = level;
    track("level_promotion_shown", {
      level,
      nextLevelReady: promotion.isNextLevelReady,
    });
  }, [visible, promotion, level, track]);
}

interface PromotionActionsProps {
  copy: Copy;
  level: LevelCode;
  /** Set only when the next level is ready to advance into. */
  nextLevel: LevelCode | null | undefined;
  onAdvance: (next: LevelCode) => void;
  onDismiss: () => void;
}

function PromotionActions({ copy, level, nextLevel, onAdvance, onDismiss }: PromotionActionsProps) {
  if (!nextLevel) {
    return (
      <View style={S.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.home.promotionSoonCta}
          style={({ pressed }) => [S.primaryBtn, pressed && S.pressed]}
          onPress={onDismiss}
        >
          <Text style={S.primaryTxt}>{copy.home.promotionSoonCta}</Text>
        </Pressable>
      </View>
    );
  }
  const nextCta = formatTemplate(copy.home.promotionNextCta, { level: nextLevel });
  const stayCta = formatTemplate(copy.home.promotionStayCta, { level });
  return (
    <View style={S.actions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={nextCta}
        style={({ pressed }) => [S.primaryBtn, pressed && S.pressed]}
        onPress={() => onAdvance(nextLevel)}
      >
        <Text style={S.primaryTxt}>{nextCta}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={stayCta}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={({ pressed }) => [S.ghostBtn, pressed && S.pressed]}
        onPress={onDismiss}
      >
        <Text style={S.ghostTxt}>{stayCta}</Text>
      </Pressable>
    </View>
  );
}

/**
 * The moment a level is genuinely consolidated. When the next level is not
 * ready yet it says so plainly instead of promoting someone into an empty
 * catalogue.
 */
export function LevelPromotionModal({ copy, level, promotion, visible, onAdvance, onDismiss, reduceMotion }: Props) {
  const track = useTrack();
  usePromotionShownTracking(visible, promotion, level);

  if (!visible || !promotion) return null;

  const canAdvance = Boolean(promotion.nextLevel && promotion.isNextLevelReady);
  const nextLevel = promotion.nextLevel;

  const handleAdvance = (targetLevel: LevelCode) => {
    track("level_promotion_advanced", { fromLevel: level, toLevel: targetLevel });
    onAdvance(targetLevel);
  };

  return (
    <Modal
      visible
      transparent
      animationType={reduceMotion ? "none" : "fade"}
      onRequestClose={onDismiss}
      accessibilityViewIsModal={true}
    >
      <View style={S.overlay}>
        <View
          style={S.card}
          accessible={true}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
        >
          <View style={S.crest} accessible={false} importantForAccessibility="no">
            <Ionicons name="ribbon" size={30} color={C.rewardText} />
          </View>

          <Text style={S.eyebrow}>{copy.home.promotionEyebrow}</Text>
          <Text style={S.title}>
            {formatTemplate(copy.home.promotionTitle, { level })}
          </Text>
          <Text style={S.body}>
            {formatTemplate(copy.home.promotionSubtitleExam, {
              level,
            })}
          </Text>

          {!canAdvance && nextLevel && (
            <View style={S.soonBox}>
              <Text style={S.soonTitle}>
                {formatTemplate(copy.home.promotionSoonTitle, { level: nextLevel })}
              </Text>
              <Text style={S.soonBody}>
                {formatTemplate(
                  copy.home.promotionSoonBody,
                  { current: level }
                )}
              </Text>
            </View>
          )}

          <PromotionActions
            copy={copy}
            level={level}
            nextLevel={canAdvance ? nextLevel : null}
            onAdvance={handleAdvance}
            onDismiss={onDismiss}
          />
        </View>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(28, 27, 26, 0.62)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: C.surface,
    borderRadius: radius.xl,
    padding: 24,
    gap: 10,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: "center",
    elevation: 8,
  },
  crest: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: C.rewardSoft,
    borderWidth: 1,
    borderColor: C.rewardBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  eyebrow: { color: C.primary, fontSize: 11, fontWeight: "800", letterSpacing: 1.2 },
  title: { color: C.ink, fontSize: 22, fontWeight: "700", textAlign: "center", letterSpacing: -0.3 },
  body: { color: C.muted, fontSize: 14.5, lineHeight: 20, textAlign: "center" },
  soonBox: {
    backgroundColor: C.canvas,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: radius.md,
    padding: 14,
    gap: 4,
    marginTop: 6,
    width: "100%",
  },
  soonTitle: { color: C.ink, fontSize: 14, fontWeight: "700" },
  soonBody: { color: C.muted, fontSize: 13, lineHeight: 18 },
  actions: { width: "100%", gap: 8, marginTop: 12, alignItems: "center" },
  primaryBtn: {
    width: "100%",
    minHeight: 52,
    borderRadius: radius.button || 16,
    backgroundColor: C.attentionStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryTxt: { color: C.surface, fontWeight: "800", fontSize: 15.5 },
  ghostBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  ghostTxt: { color: C.muted, fontWeight: "700", fontSize: 13.5 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
