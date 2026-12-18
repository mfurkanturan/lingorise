import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Platform, Vibration } from "react-native";

interface FeedbackValues {
  feedbackAnim: Animated.Value;
  feedbackShake: Animated.Value;
  leafAnim: Animated.Value;
  xpAnim: Animated.Value;
  mascotBounce: Animated.Value;
}

function useSystemReduceMotion() {
  const [systemReduceMotion, setSystemReduceMotion] = useState(false);
  // Accessibility reduce motion listener
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => setSystemReduceMotion(enabled))
      .catch(() => { });

    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      setSystemReduceMotion(enabled);
    });
    return () => {
      sub?.remove?.();
    };
  }, []);
  return systemReduceMotion;
}

function vibrate(pattern: number | number[]) {
  try {
    if (Platform.OS !== "web") Vibration.vibrate(pattern);
  } catch { /* haptics are best-effort */ }
}

function playCorrectFeedback(values: FeedbackValues, isMotionReduced: boolean) {
  const { feedbackAnim, feedbackShake, leafAnim, xpAnim, mascotBounce } = values;
  vibrate(45);

  if (isMotionReduced) {
    feedbackAnim.setValue(1);
    feedbackShake.setValue(0);
    leafAnim.setValue(1);
    xpAnim.setValue(1);
    mascotBounce.setValue(0);
    return;
  }

  feedbackAnim.setValue(0);
  feedbackShake.setValue(0);
  leafAnim.setValue(0);
  xpAnim.setValue(0);
  mascotBounce.setValue(0);

  Animated.parallel([
    Animated.spring(feedbackAnim, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }),
    Animated.sequence([
      Animated.delay(50),
      Animated.spring(leafAnim, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true }),
    ]),
    Animated.sequence([
      Animated.delay(80),
      Animated.spring(xpAnim, { toValue: 1, friction: 4, tension: 70, useNativeDriver: true }),
    ]),
    Animated.sequence([
      Animated.delay(40),
      Animated.sequence([
        Animated.timing(mascotBounce, { toValue: -7, duration: 140, useNativeDriver: true }),
        Animated.timing(mascotBounce, { toValue: 0, duration: 140, useNativeDriver: true }),
      ]),
    ]),
  ]).start();
}

function playWrongFeedback({ feedbackAnim, feedbackShake }: FeedbackValues, isMotionReduced: boolean) {
  vibrate([0, 35, 40, 35]);

  if (isMotionReduced) {
    feedbackAnim.setValue(1);
    feedbackShake.setValue(0);
    return;
  }

  feedbackAnim.setValue(0);
  feedbackShake.setValue(0);

  Animated.parallel([
    Animated.spring(feedbackAnim, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }),
    Animated.sequence([
      Animated.timing(feedbackShake, { toValue: -6, duration: 45, useNativeDriver: true }),
      Animated.timing(feedbackShake, { toValue: 6, duration: 45, useNativeDriver: true }),
      Animated.timing(feedbackShake, { toValue: -3, duration: 40, useNativeDriver: true }),
      Animated.timing(feedbackShake, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]),
  ]).start();
}

export function usePracticeFeedback(answered: boolean, correct: boolean, forceReduceMotion?: boolean) {
  const systemReduceMotion = useSystemReduceMotion();
  const isMotionReduced = forceReduceMotion ?? systemReduceMotion;

  const feedbackAnim = useRef(new Animated.Value(0)).current;
  const feedbackShake = useRef(new Animated.Value(0)).current;
  const leafAnim = useRef(new Animated.Value(0)).current;
  const xpAnim = useRef(new Animated.Value(0)).current;
  const mascotBounce = useRef(new Animated.Value(0)).current;

  // Feedback animation triggers
  useEffect(() => {
    if (!answered) return;
    const values = { feedbackAnim, feedbackShake, leafAnim, xpAnim, mascotBounce };
    if (correct) playCorrectFeedback(values, isMotionReduced);
    else playWrongFeedback(values, isMotionReduced);
  }, [answered, correct, isMotionReduced, feedbackAnim, feedbackShake, leafAnim, xpAnim, mascotBounce]);

  return {
    isMotionReduced,
    feedbackAnim,
    feedbackShake,
    leafAnim,
    xpAnim,
    mascotBounce,
  };
}
