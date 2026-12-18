import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { grammarHint, matchesGrammarAnswer } from "../../../domain/learning/grammarFeedback";
import { GrammarStep, SkillMode } from "../../../domain/models/lessons";
import { C } from "../../../theme/colors";
import { fonts, typeScale } from "../../../theme/typography";
import { useApplication } from "../../../context/ApplicationContext";

function Action({ label, onPress, primary = false, icon }: {
  label: string; onPress: () => void; primary?: boolean; icon?: keyof typeof Ionicons.glyphMap;
}) {
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [s.action, primary && s.primary, pressed && s.pressed]}>
    {icon && <Ionicons name={icon} size={19} color={primary ? C.surface : C.attentionText} />}
    <Text style={[s.actionText, primary && s.light]}>{label}</Text>
  </Pressable>;
}

function GuidedPractice({ part, locale, onNext, onPractice }: {
  part: GrammarStep; locale: "tr" | "en"; onNext: () => void; onPractice?: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<"retry" | "correct" | "example" | null>(null);
  const tr = locale === "tr";
  const finished = result === "correct" || result === "example";
  function check() {
    if (!draft.trim() || finished) return;
    onPractice?.();
    setResult(matchesGrammarAnswer(draft, part.answers) ? "correct" : "retry");
  }
  return <>
    <Text accessibilityRole="header" style={s.section}>{part.heading[locale]}</Text>
    <Text style={s.bodyText}>{part.teaching[locale]}</Text>
    <View style={s.panel}><Text style={s.eyebrow}>{tr ? "Örnek" : "Example"}</Text><Text style={s.example}>{part.example}</Text></View>
    <Text style={s.section}>{part.task[locale]}</Text>
    <TextInput style={[s.action, s.bodyText]} value={draft} accessibilityLabel={part.task[locale]}
      placeholder={tr ? "İngilizce yaz" : "Write in English"} placeholderTextColor={C.muted}
      editable={!finished} autoCorrect={false} onChangeText={value => { setDraft(value); setResult(null); }}
      onSubmitEditing={check} returnKeyType="done" />
    {result && <View accessibilityLiveRegion="polite" style={s.panel}>
      <Text style={s.eyebrow}>{result === "correct" ? (tr ? "Doğru" : "Correct") : result === "example" ? (tr ? "Örnek cevap" : "Model answer") : (tr ? "İpucu" : "Hint")}</Text>
      <Text style={s.bodyText}>{result === "retry" ? grammarHint(draft, part.hint)[locale] : part.answers[0]}</Text>
    </View>}
    {finished ? <Action primary label={tr ? "Devam et" : "Continue"} onPress={onNext} /> : <>
      {!!draft.trim() && <Action primary label={tr ? "Kontrol et" : "Check answer"} onPress={check} />}
      <Action label={tr ? "Örnek cevabı göster" : "Show model answer"} onPress={() => setResult("example")} />
    </>}
  </>;
}

export function SkillLesson({ mode, level, locale, title, onPractice, onClose }: {
  onPractice?: () => void; mode: SkillMode; level: "A1" | "A2"; locale: "tr" | "en"; title: string; onClose: () => void;
}) {
  const { speechService, lessons: catalogue } = useApplication();
  const lessons = catalogue.skillLessons[level][mode];
  const [lessonIndex, setLesson] = useState<number | null>(null);
  const [step, setStep] = useState(-1);
  const [answer, setAnswer] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lesson = lessonIndex === null ? undefined : lessons[lessonIndex];
  const guidedCount = lesson?.guided?.length ?? 0;
  const part = lesson?.guided?.[step];
  const questionIndex = step - guidedCount;
  const q = lesson?.questions[questionIndex];
  const tr = locale === "tr";
  const listening = mode === "listening";
  useEffect(() => () => { void speechService.stop(); }, [speechService]);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [lessonIndex, step]);

  function open(index: number | null) {
    void speechService.stop();
    setPlaying(false);
    setAudioError(false);
    setLesson(index);
    setStep(-1);
    setAnswer(null);
    setScore(0);
  }
  function back() {
    if (lesson) open(null);
    else onClose();
  }
  function play(text = lesson?.passage) {
    if (!text) return;
    if (playing) {
      void speechService.stop();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    setAudioError(false);
    void speechService.speak(text, { language: "en-US", rate: 0.88,
      onDone: () => setPlaying(false), onStopped: () => setPlaying(false),
      onError: () => { setPlaying(false); setAudioError(true); } });
  }
  const player = lesson?.passage && <View style={s.panel}>
    <Action icon={playing ? "stop" : "volume-high-outline"} label={playing ? (tr ? "Durdur" : "Stop") : (tr ? "Anlatıyı dinle" : "Play the story")} onPress={() => play()} />
    {audioError && <><Text accessibilityLiveRegion="polite" style={s.bodyText}>{tr ? "Ses açılamadı. Tekrar deneyebilir veya metni okuyabilirsin." : "Audio unavailable. Try again or read the transcript."}</Text><Text style={s.example}>{lesson.passage}</Text></>}
  </View>;
  return <Modal visible onRequestClose={back} animationType="fade"><SafeAreaView style={s.page}>
    <ScrollView ref={scroll} contentContainerStyle={s.body}>
      <View style={s.bar}><Pressable accessibilityRole="button" accessibilityLabel={tr ? "Geri" : "Back"} onPress={back} style={s.back}>
        <Ionicons name="arrow-back" size={22} color={C.primary} /></Pressable>
        <Text style={s.eyebrow}>{level} · {title}</Text></View>
      <Text accessibilityRole="header" style={s.title}>{lesson?.title[locale] ?? title}</Text>
      {!lesson ? lessons.map((item, index) => <Pressable accessibilityRole="button" key={item.title.en} style={s.panel} onPress={() => open(index)}>
        <View style={s.bar}><Ionicons name={listening ? "headset-outline" : "book-outline"} color={C.attentionText} size={20} />
          <Text style={s.section}>{item.title[locale]}</Text><Ionicons name="chevron-forward" size={18} color={C.muted} /></View>
        <Text style={s.caption}>{listening ? (tr ? "Kısa anlatı" : "Short story") : (tr ? item.guided?.length + " öğretim adımı" : item.guided?.length + " guided steps")} · {item.questions.length} {tr ? "soru" : "questions"}</Text>
      </Pressable>) : step < 0 ? <>
        <Text style={s.bodyText}>{lesson.introduction[locale]}</Text>
        {lesson.examples && <View style={s.panel}><Text style={s.eyebrow}>{tr ? "Örnekler" : "Examples"}</Text>
          {lesson.examples.map(example => <Text style={s.example} key={example}>{example}</Text>)}</View>}
        {player}<Action primary label={guidedCount ? (tr ? "Derse başla" : "Start lesson") : (tr ? "Sorulara geç" : "Start questions")} onPress={() => setStep(0)} />
      </> : part ? <>
        <Text style={s.eyebrow}>{tr ? "Adım" : "Step"} {step + 1} / {guidedCount}</Text>
        <GuidedPractice key={step} part={part} locale={locale} onPractice={onPractice} onNext={() => setStep(step + 1)} />
      </> : q ? <>
        <Text style={s.eyebrow}>{tr ? "Soru" : "Question"} {questionIndex + 1} / {lesson.questions.length}</Text>
        {player}<Text style={s.section}>{q.prompt[locale]}</Text>
        {q.options.map((option, index) => <Pressable accessibilityRole="button" accessibilityState={{ disabled: answer !== null, selected: answer === index }}
          disabled={answer !== null} key={option.en} style={[s.action, answer !== null && index === q.answer && s.correct, answer === index && index !== q.answer && s.incorrect]}
          onPress={() => {
            setAnswer(index);
            onPractice?.();
            if (index === q.answer) setScore(value => value + 1);
          }}><Text style={s.actionText}>{option[locale]}</Text></Pressable>)}
        {answer !== null && <><View accessibilityLiveRegion="polite" style={s.panel}>
          <Text style={s.eyebrow}>{answer === q.answer ? (tr ? "Doğru" : "Correct") : (tr ? "Doğru cevap · " : "Correct answer · ") + q.options[q.answer][locale]}</Text>
          <Text style={s.bodyText}>{q.reason[locale]}</Text>
          {lesson.clues?.[questionIndex] && <Action icon="volume-high-outline" label={playing ? (tr ? "Durdur" : "Stop") : (tr ? "Nereden anladık? · Dinle" : "Listen to the clue")} onPress={() => play(lesson.clues?.[questionIndex])} />}</View>
          <Action primary label={tr ? "Devam et" : "Continue"} onPress={() => { void speechService.stop(); setPlaying(false); setAnswer(null); setStep(step + 1); }} /></>}
      </> : <>
        <View style={s.panel}><Text style={s.section}>{tr ? "Ders tamamlandı" : "Lesson complete"}</Text><Text style={s.bodyText}>{score} / {lesson.questions.length} {tr ? "doğru" : "correct"}</Text></View>
        {lesson.passage && <View style={s.panel}><Text style={s.eyebrow}>{tr ? "Dinleme metni" : "Transcript"}</Text><Text style={s.example}>{lesson.passage}</Text></View>}
        <Action primary label={tr ? "Derslere dön" : "Back to lessons"} onPress={() => open(null)} />
      </>}
    </ScrollView></SafeAreaView></Modal>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.canvas },
  body: { padding: 20, gap: 16, width: "100%", maxWidth: 620, alignSelf: "center", paddingBottom: 44 },
  title: { fontFamily: fonts.display, fontSize: typeScale.display, color: C.ink },
  section: { flexShrink: 1, fontFamily: fonts.displaySemi, fontSize: typeScale.section, color: C.ink },
  eyebrow: { fontFamily: fonts.bodyBold, color: C.attentionText, fontSize: typeScale.caption },
  bodyText: { fontFamily: fonts.body, color: C.ink, fontSize: 16, lineHeight: 25 },
  example: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 24, color: C.ink },
  caption: { fontFamily: fonts.body, color: C.muted, fontSize: typeScale.caption },
  bar: { flexDirection: "row", alignItems: "center", gap: 12 },
  panel: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  back: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.line, borderRadius: 10 },
  action: { flexDirection: "row", gap: 10, alignItems: "center", minHeight: 48, padding: 13, backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.line },
  primary: { backgroundColor: C.attentionStrong, borderColor: C.attentionStrong, justifyContent: "center" },
  actionText: { flexShrink: 1, color: C.ink, fontFamily: fonts.bodyBold, fontSize: typeScale.body },
  light: { color: C.surface }, pressed: { opacity: 0.8 }, correct: { backgroundColor: C.successSoft }, incorrect: { backgroundColor: C.attentionSoft },
});
