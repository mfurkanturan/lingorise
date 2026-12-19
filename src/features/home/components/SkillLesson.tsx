import { ComponentRef, useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StatusBar, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { Lesson, SkillMode } from "../../../domain/models/lessons";
import { copyByLocale } from "../../../i18n/en";
import { C } from "../../../theme/colors";
import { useApplication } from "../../../context/ApplicationContext";
import { s } from "./skillLesson.styles";
import { Action, GuidedPractice, LessonCopy, LessonList, LessonLocale, LessonSummary } from "./skillLessonParts";

function useLessonAudio() {
  const { speechService } = useApplication();
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => () => { void speechService.stop(); }, [speechService]);
  function stop() {
    void speechService.stop();
    setPlaying(false);
  }
  function play(text?: string) {
    if (!text) return;
    if (playing) { stop(); return; }
    setPlaying(true);
    setAudioError(false);
    void speechService.speak(text, { language: "en-US", rate: slow ? 0.72 : 0.92,
      onDone: () => setPlaying(false), onStopped: () => setPlaying(false),
      onError: () => { setPlaying(false); setAudioError(true); } });
  }
  function toggleSpeed() {
    if (playing) stop();
    setSlow(current => !current);
  }
  function reset() { stop(); setAudioError(false); }
  return { playing, audioError, slow, play, stop, reset, toggleSpeed };
}
type LessonAudio = ReturnType<typeof useLessonAudio>;

const WAVE_HEIGHTS = [10, 18, 28, 16, 32, 22, 14, 26, 20, 12, 24, 15, 28, 17, 10];

function StoryPlayer({ passage, c, audio }: { passage?: string; c: LessonCopy; audio: LessonAudio }) {
  if (!passage) return null;
  return (
    <View style={s.soundCard}>
      <View style={s.soundWaveRow} accessible={false}>
        {WAVE_HEIGHTS.map((height, idx) => (
          <View
            key={idx}
            style={[
              s.soundWaveBar,
              { height },
              audio.playing && s.soundWaveBarActive,
            ]}
          />
        ))}
      </View>
      <View style={s.soundControls}>
        <View style={s.soundMainAction}>
          <Action
            primary={audio.playing}
            icon={audio.playing ? "stop" : "volume-high-outline"}
            label={audio.playing ? c.stop : c.playStory}
            onPress={() => audio.play(passage)}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={audio.slow ? "1x" : "0.75x"}
          accessibilityState={{ selected: audio.slow }}
          style={({ pressed }) => [s.speedBtn, audio.slow && s.speedBtnActive, pressed && s.pressed]}
          onPress={audio.toggleSpeed}
        >
          <Text style={[s.speedText, audio.slow && s.speedTextActive]}>{audio.slow ? "0.75×" : "1×"}</Text>
        </Pressable>
      </View>
      {audio.audioError && (
        <>
          <Text accessibilityLiveRegion="polite" style={s.bodyText}>{c.audioUnavailableLong}</Text>
          <Text style={s.example}>{passage}</Text>
        </>
      )}
    </View>
  );
}

function LessonIntro({ lesson, locale, c, audio, guided, onStart }: {
  lesson: Lesson; locale: LessonLocale; c: LessonCopy; audio: LessonAudio; guided: boolean; onStart: () => void;
}) {
  return (
    <>
      <Text style={s.bodyText}>{lesson.introduction[locale]}</Text>
      {lesson.examples && (
        <View style={s.examplePanel}>
          <Text style={s.eyebrow}>{c.examples}</Text>
          {lesson.examples.map(example => {
            const [en, tr] = example.split(" · ");
            return (
              <View key={example} style={s.exampleItem}>
                <Text style={s.example}>{en}</Text>
                {tr ? <Text style={s.exampleTr}>{tr}</Text> : null}
              </View>
            );
          })}
        </View>
      )}
      <StoryPlayer passage={lesson.passage} c={c} audio={audio} />
      <Action primary label={guided ? c.startLesson : c.startQuestions} onPress={onStart} />
    </>
  );
}

function QuestionStep({ lesson, index, locale, c, audio, onAnswer, onNext }: {
  lesson: Lesson; index: number; locale: LessonLocale; c: LessonCopy; audio: LessonAudio;
  onAnswer: (correct: boolean) => void; onNext: () => void;
}) {
  const [answer, setAnswer] = useState<number | null>(null);
  const q = lesson.questions[index];
  const clue = lesson.clues?.[index];
  const answered = answer !== null;
  return (
    <>
      <Text style={s.eyebrow}>{c.question} {index + 1} / {lesson.questions.length}</Text>
      <StoryPlayer passage={lesson.passage} c={c} audio={audio} />
      <Text style={s.section}>{q.prompt[locale]}</Text>
      {q.options.map((option, optionIndex) => (
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: answered, selected: answer === optionIndex }}
          disabled={answered} key={option.en}
          style={[s.action, answered && optionIndex === q.answer && s.correct,
            answer === optionIndex && optionIndex !== q.answer && s.incorrect]}
          onPress={() => { setAnswer(optionIndex); onAnswer(optionIndex === q.answer); }}>
          <Text style={s.actionText}>{option[locale]}</Text>
        </Pressable>
      ))}
      {answered && (
        <>
          <View accessibilityLiveRegion="polite" style={[s.panel, answer === q.answer ? s.correct : s.incorrect]}>
            <Text style={answer === q.answer ? s.eyebrowCorrect : s.eyebrowWrong}>
              {answer === q.answer ? c.correct : `${c.correctAnswer} · ${q.options[q.answer][locale]}`}
            </Text>
            <Text style={s.bodyText}>{q.reason[locale]}</Text>
            {clue && <Action icon="volume-high-outline" label={audio.playing ? c.stop : c.listenToClue}
              onPress={() => audio.play(clue)} />}
          </View>
          <Action primary label={c.continue} onPress={() => { audio.stop(); onNext(); }} />
        </>
      )}
    </>
  );
}

export function SkillLesson({ mode, level, locale, title, onPractice, onClose }: {
  onPractice?: () => void; mode: SkillMode; level: "A1" | "A2"; locale: LessonLocale; title: string; onClose: () => void;
}) {
  const { lessons: catalogue } = useApplication();
  const c = copyByLocale[locale].lessons;
  const lessons = catalogue.skillLessons[level][mode];
  const audio = useLessonAudio();
  const [lessonIndex, setLesson] = useState<number | null>(null);
  const [step, setStep] = useState(-1);
  const [score, setScore] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const lesson = lessonIndex === null ? undefined : lessons[lessonIndex];
  const guidedCount = lesson?.guided?.length ?? 0;
  const part = lesson?.guided?.[step];
  const questionIndex = step - guidedCount;
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [lessonIndex, step]);

  function open(index: number | null) {
    audio.reset();
    setLesson(index);
    setStep(-1);
    setScore(0);
  }
  function back() {
    if (lesson) open(null);
    else onClose();
  }
  function answer(correct: boolean) {
    onPractice?.();
    if (correct) setScore(value => value + 1);
  }

  let content;
  if (!lesson) {
    content = <LessonList lessons={lessons} locale={locale} c={c} listening={mode === "listening"} onOpen={open} />;
  } else if (step < 0) {
    content = <LessonIntro lesson={lesson} locale={locale} c={c} audio={audio} guided={guidedCount > 0}
      onStart={() => setStep(0)} />;
  } else if (part) {
    content = <>
      <Text style={s.eyebrow}>{c.step} {step + 1} / {guidedCount}</Text>
      <GuidedPractice key={step} part={part} locale={locale} c={c} onPractice={onPractice}
        onNext={() => setStep(step + 1)} />
    </>;
  } else if (lesson.questions[questionIndex]) {
    content = <QuestionStep key={step} lesson={lesson} index={questionIndex} locale={locale} c={c} audio={audio}
      onAnswer={answer} onNext={() => setStep(step + 1)} />;
  } else {
    content = <LessonSummary lesson={lesson} c={c} score={score} onDone={() => open(null)} />;
  }
  return (
    <Modal visible onRequestClose={back} animationType="fade">
      <SafeAreaView style={s.page} edges={["top", "bottom"]}>
        <StatusBar barStyle="dark-content" />
        <ScrollView ref={scroll} contentContainerStyle={s.body}>
          <View style={s.bar}>
            <Pressable accessibilityRole="button" accessibilityLabel={c.back} onPress={back} style={s.back}>
              <Ionicons name="arrow-back" size={22} color={C.primary} />
            </Pressable>
            <Text style={s.eyebrow}>{level} · {title}</Text>
          </View>
          <Text accessibilityRole="header" style={s.title}>{lesson?.title[locale] ?? title}</Text>
          {content}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
