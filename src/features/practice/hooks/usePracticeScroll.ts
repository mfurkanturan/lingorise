import { type ComponentRef, useLayoutEffect, useRef } from "react";
import type {
  LayoutChangeEvent, LayoutRectangle, NativeScrollEvent, NativeSyntheticEvent, ScrollView,
} from "react-native";
import { feedbackScrollTarget } from "./feedbackScrollTarget";

export function usePracticeScroll(questionId: string, submitted: boolean, reduceMotion: boolean) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef({ height: 0, offset: 0 });
  const cardY = useRef<number | null>(null);
  const row = useRef<LayoutRectangle | null>(null);
  const handled = useRef(false);
  const previousQuestion = useRef(questionId);

  useLayoutEffect(() => {
    cardY.current = null;
    row.current = null;
    const changed = previousQuestion.current !== questionId;
    previousQuestion.current = questionId;
    handled.current = changed && submitted;
    if (changed || !submitted) {
      viewport.current.offset = 0;
      ref.current?.scrollTo({ y: 0, animated: false });
    }
  }, [questionId, submitted]);

  function revealActions() {
    const { height, offset } = viewport.current;
    if (!submitted || handled.current || !height || cardY.current === null || !row.current?.height) return;
    // Consume even a no-op so opening or editing the writing form never repositions it.
    handled.current = true;
    const y = feedbackScrollTarget(cardY.current, row.current, height, offset);
    if (y !== null) ref.current?.scrollTo({ y, animated: !reduceMotion });
  }

  const scrollProps = {
    ref,
    scrollEventThrottle: 16,
    onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
      viewport.current.offset = event.nativeEvent.contentOffset.y;
    },
    onLayout(event: LayoutChangeEvent) {
      viewport.current.height = event.nativeEvent.layout.height;
      revealActions();
    },
  };
  const feedbackLayout = {
    onCardLayout(event: LayoutChangeEvent) {
      cardY.current = event.nativeEvent.layout.y;
      revealActions();
    },
    onActionsLayout(event: LayoutChangeEvent) {
      row.current = event.nativeEvent.layout;
      revealActions();
    },
  };
  return { scrollProps, feedbackLayout };
}
