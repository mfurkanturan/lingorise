import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { grammarHint, matchesGrammarAnswer } from "../../../domain/learning/grammarFeedback";
import { GrammarStep, Lesson } from "../../../domain/models/lessons";
import { Copy } from "../../../i18n/en";
import { formatTemplate } from "../../../utils/formatters";
import { C } from "../../../theme/colors";
import { s } from "./skillLesson.styles";

export type LessonCopy = Copy["lessons"];
export type LessonLocale = "tr" | "en";

export function Action({ label, onPress, primary = false, icon }: {
  label: string; onPress: () => void; primary?: boolean; icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [s.action, primary && s.primary, pressed && s.pressed]}>
      {icon && <Ionicons name={icon} size={19} color={primary ? C.surface : C.attentionText} />}
      <Text style={[s.actionText, primary && s.light]}>{label}</Text>
    </Pressable>
  );
}

type GuidedResult = "retry" | "correct" | "example" | null;

function guidedLabel(c: LessonCopy, result: Exclude<GuidedResult, null>) {
  if (result === "correct") return c.correct;
  return result === "example" ? c.modelAnswer : c.hint;
}

export function GuidedPractice({ part, locale, c, onNext, onPractice }: {
  part: GrammarStep; locale: LessonLocale; c: LessonCopy; onNext: () => void; onPractice?: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<GuidedResult>(null);
  const finished = result === "correct" || result === "example";
  function check() {
    if (!draft.trim() || finished) return;
    onPractice?.();
    setResult(matchesGrammarAnswer(draft, part.answers) ? "correct" : "retry");
  }
  return (
    <>
      <Text accessibilityRole="header" style={s.section}>{part.heading[locale]}</Text>
      <Text style={s.bodyText}>{part.teaching[locale]}</Text>
      <View style={s.panel}>
        <Text style={s.eyebrow}>{c.example}</Text>
        <Text style={s.example}>{part.example}</Text>
      </View>
      <Text style={s.section}>{part.task[locale]}</Text>
      <TextInput style={[s.action, s.bodyText]} value={draft} accessibilityLabel={part.task[locale]}
        placeholder={c.writeInEnglish} placeholderTextColor={C.muted}
        editable={!finished} autoCorrect={false} onChangeText={value => { setDraft(value); setResult(null); }}
        onSubmitEditing={check} returnKeyType="done" />
      {result && (
        <View accessibilityLiveRegion="polite" style={s.panel}>
          <Text style={s.eyebrow}>{guidedLabel(c, result)}</Text>
          <Text style={s.bodyText}>{result === "retry" ? grammarHint(draft, part.hint)[locale] : part.answers[0]}</Text>
        </View>
      )}
      {finished ? <Action primary label={c.continue} onPress={onNext} /> : (
        <>
          {!!draft.trim() && <Action primary label={c.checkAnswer} onPress={check} />}
          <Action label={c.showModelAnswer} onPress={() => setResult("example")} />
        </>
      )}
    </>
  );
}

export function LessonList({ lessons, locale, c, listening, onOpen }: {
  lessons: Lesson[]; locale: LessonLocale; c: LessonCopy; listening: boolean; onOpen: (index: number) => void;
}) {
  return (
    <>
      {lessons.map((item, index) => {
        const kind = listening ? c.shortStory : formatTemplate(c.guidedSteps, { count: String(item.guided?.length) });
        return (
          <Pressable accessibilityRole="button" key={item.title.en} style={s.panel} onPress={() => onOpen(index)}>
            <View style={s.bar}>
              <Ionicons name={listening ? "headset-outline" : "book-outline"} color={C.attentionText} size={20} />
              <Text style={s.section}>{item.title[locale]}</Text>
              <Ionicons name="chevron-forward" size={18} color={C.muted} />
            </View>
            <Text style={s.caption}>{kind} · {item.questions.length} {c.questions}</Text>
          </Pressable>
        );
      })}
    </>
  );
}

export function LessonSummary({ lesson, c, score, onDone }: {
  lesson: Lesson; c: LessonCopy; score: number; onDone: () => void;
}) {
  return (
    <>
      <View style={s.panel}>
        <Text style={s.section}>{c.lessonComplete}</Text>
        <Text style={s.bodyText}>{score} / {lesson.questions.length} {c.correctLower}</Text>
      </View>
      {lesson.passage && (
        <View style={s.panel}>
          <Text style={s.eyebrow}>{c.transcript}</Text>
          <Text style={s.example}>{lesson.passage}</Text>
        </View>
      )}
      <Action primary label={c.backToLessons} onPress={onDone} />
    </>
  );
}
