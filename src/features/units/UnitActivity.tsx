import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StatusBar, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useApplication } from "../../context/ApplicationContext";
import { grammarHint, matchesGrammarAnswer } from "../../domain/learning/grammarFeedback";
import { EverydayUnit, LessonQuestion, unitStages, UnitWriting } from "../../domain/models/lessons";
import { copyByLocale } from "../../i18n/en";
import { C } from "../../theme/colors";
import { s } from "./unitPath.styles";
import { LessonCopy, Session, Stage, stageName, UnitButton, UnitPathProps } from "./unitParts";

type Locale = UnitPathProps["locale"];

function useUnitSpeech() {
  const { speechService } = useApplication();
  const [cue, setCue] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => () => { void speechService.stop(); }, [speechService]);
  function listen(text: string) {
    if (cue === text) {
      void speechService.stop();
      setCue("");
      return;
    }
    setCue(text);
    setUnavailable(false);
    void speechService.speak(text, {
      language: "en-US",
      rate: 0.88,
      onDone: () => setCue(""),
      onError: () => { setCue(""); setUnavailable(true); },
    });
  }
  return { cue, unavailable, listen };
}
type UnitSpeech = ReturnType<typeof useUnitSpeech>;

function ActivityHeader({ c, stage, title, close }: { c: LessonCopy; stage: Stage; title: string; close: () => void }) {
  return (
    <>
      <View style={s.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={c.close} style={s.back} onPress={close}>
          <Ionicons name="close" size={22} color={C.primary} />
        </Pressable>
        <Text style={s.tag}>A1 · {stage === "review" ? c.grammarReview : stageName(c, stage)}</Text>
      </View>
      <View style={s.track}>
        {unitStages.map((part, index) => (
          <View key={part} style={[s.segment, (stage === "review" || index <= unitStages.indexOf(stage)) && s.filled]} />
        ))}
      </View>
      <Text accessibilityRole="header" style={s.title}>{title}</Text>
    </>
  );
}

function WordList({ unit, c, onDone }: { unit: EverydayUnit; c: LessonCopy; onDone: () => void }) {
  return (
    <>
      <View style={s.wordListOpen}>
        {unit.words.map((word, index) => {
          const [english, meaning] = word.split(" · ");
          return (
            <View key={english} style={[s.wordRow, index > 0 && s.divider]}>
              <Ionicons name="leaf-outline" size={18} color={C.growth} />
              <Text style={s.wordColEn}>{english}</Text>
              <Text style={s.wordColTr}>{meaning}</Text>
            </View>
          );
        })}
      </View>
      <UnitButton primary label={c.testYourself} press={onDone} />
    </>
  );
}

function StageMaterial({ unit, stage, locale, c, speech }: {
  unit: EverydayUnit; stage: Stage; locale: Locale; c: LessonCopy; speech: UnitSpeech;
}) {
  return (
    <>
      {stage === "grammar" && (
        <View style={s.examplePanel}>
          <Text style={s.body}>{unit.rule[locale]}</Text>
          <Text style={s.example}>{unit.example}</Text>
        </View>
      )}
      {stage === "reading" && (
        <View style={s.paper}>
          <Ionicons name="document-text-outline" size={22} color={C.attentionText} />
          <Text style={s.document}>{unit.document}</Text>
        </View>
      )}
      {stage === "listening" && (
        <View style={s.soundCard}>
          <View style={s.soundWaveRow} accessible={false}>
            {[10, 18, 28, 16, 30, 20, 12, 26, 18, 10, 22, 14].map((height, idx) => (
              <View
                key={idx}
                style={[
                  s.soundWaveBar,
                  { height },
                  speech.cue === unit.passage && s.soundWaveBarActive,
                ]}
              />
            ))}
          </View>
          <UnitButton
            primary={speech.cue === unit.passage}
            label={speech.cue === unit.passage ? c.stop : c.listenToStory}
            press={() => speech.listen(unit.passage)}
          />
        </View>
      )}
      {speech.unavailable && <Text style={s.body}>{c.audioUnavailableShort} {unit.passage}</Text>}
    </>
  );
}

function WritingExercise({ exercise, locale, c, done, wrong, setWrong, onSucceed }: {
  exercise: UnitWriting; locale: Locale; c: LessonCopy; done: boolean; wrong: boolean;
  setWrong: (wrong: boolean) => void; onSucceed: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [showModel, setShowModel] = useState(false);
  function check() {
    if (matchesGrammarAnswer(draft.replace(/,/g, ""), exercise.answers)) onSucceed();
    else setWrong(true);
  }
  return (
    <>
      <TextInput
        accessibilityLabel={exercise.prompt[locale]}
        editable={!done}
        style={s.input}
        value={draft}
        autoCorrect={false}
        placeholder={c.writeInEnglish}
        placeholderTextColor={C.muted}
        onChangeText={value => { setDraft(value); setWrong(false); }}
      />
      {!done && !!draft.trim() && <UnitButton primary label={c.check} press={check} />}
      {wrong && (
        <View accessibilityLiveRegion="polite" style={s.card}>
          <Text style={s.body}>{grammarHint(draft, exercise.hint)[locale]}</Text>
          <UnitButton label={c.showModel} press={() => setShowModel(true)} />
        </View>
      )}
      {showModel && <Text style={s.example}>{exercise.answers[0]}</Text>}
    </>
  );
}

function QuizOptions({ quiz, locale, choice, done, onChoose }: {
  quiz: LessonQuestion; locale: Locale; choice?: number; done: boolean; onChoose: (index: number) => void;
}) {
  return (
    <>
      {quiz.options.map((option, index) => {
        const chosen = choice === index;
        return (
          <Pressable
            key={option.en}
            accessibilityRole="button"
            disabled={done}
            onPress={() => onChoose(index)}
            style={[s.button, s.choiceRow, chosen && (done ? s.correct : s.incorrect)]}
          >
            <Text style={[s.buttonText, s.grow]}>{option[locale]}</Text>
            <Ionicons
              name={chosen ? (done ? "checkmark-circle" : "close-circle") : "ellipse-outline"}
              size={19}
              color={chosen ? (done ? C.successText : C.errorText) : C.primaryBorder}
            />
          </Pressable>
        );
      })}
    </>
  );
}

function Feedback({ c, done, reason, clue, speech }: {
  c: LessonCopy; done: boolean; reason?: string; clue?: string; speech: UnitSpeech;
}) {
  return (
    <View accessibilityLiveRegion="polite" style={[s.card, done ? s.correct : s.incorrect]}>
      <Text style={done ? s.tagCorrect : s.tagWrong}>{done ? c.correct : c.tryAgain}</Text>
      {reason ? <Text style={s.body}>{reason}</Text> : null}
      {clue ? (
        <UnitButton label={speech.cue === clue ? c.stop : c.listenToClue} press={() => speech.listen(clue)} />
      ) : null}
    </View>
  );
}

/** What a unit stage asks for: a written answer or a multiple-choice question. */
function stageTask(unit: EverydayUnit, stage: Stage) {
  const quizByStage = { words: unit.wordCheck, reading: unit.reading, listening: unit.listening };
  return {
    writing: stage === "grammar" || stage === "review",
    exercise: stage === "review" ? unit.review : unit.writing,
    quiz: stage === "words" || stage === "reading" ? quizByStage[stage] : quizByStage.listening,
    lastStep: stage === "reading" || stage === "review",
  };
}

export function UnitActivity({ unit, stage, locale, close, finish, next }: Session & {
  locale: Locale; close: () => void; finish: () => void; next: () => void;
}) {
  const c = copyByLocale[locale].lessons;
  const speech = useUnitSpeech();
  const { writing, exercise, quiz, lastStep } = stageTask(unit, stage);
  const [wrong, setWrong] = useState(false);
  const [done, setDone] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [showWords, setShowWords] = useState(true);
  function succeed() { setDone(true); setWrong(false); finish(); }
  function choose(index: number) {
    setChoice(index);
    if (index === quiz.answer) succeed();
    else setWrong(true);
  }
  return (
    <Modal visible onRequestClose={close} animationType="fade">
      <SafeAreaView style={s.page} edges={["top", "bottom"]}>
        <StatusBar barStyle="dark-content" />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}>
          <ActivityHeader c={c} stage={stage} title={unit.title[locale]} close={close} />
          {stage === "words" && showWords ? <WordList unit={unit} c={c} onDone={() => setShowWords(false)} /> : (
            <>
              <StageMaterial unit={unit} stage={stage} locale={locale} c={c} speech={speech} />
              <Text style={s.heading}>{(writing ? exercise.prompt : quiz.prompt)[locale]}</Text>
              {writing ? (
                <WritingExercise exercise={exercise} locale={locale} c={c} done={done} wrong={wrong}
                  setWrong={setWrong} onSucceed={succeed} />
              ) : <QuizOptions quiz={quiz} locale={locale} choice={choice} done={done} onChoose={choose} />}
              {(done || (wrong && !writing)) && (
                <Feedback c={c} done={done} speech={speech}
                  reason={writing ? undefined : quiz.reason[locale]}
                  clue={stage === "listening" ? unit.evidence : undefined} />
              )}
              {done && <UnitButton primary label={lastStep ? c.finish : c.nextStep} press={next} />}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
