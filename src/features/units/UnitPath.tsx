import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { nextUnitStage, recommendedUnit, reviewDue, stageKey } from "../../domain/learning/everydayUnits";
import { grammarHint, matchesGrammarAnswer } from "../../domain/learning/grammarFeedback";
import { EverydayUnit, LessonText, ReadingNote, unitStages, UnitStage } from "../../domain/models/lessons";
import { useApplication } from "../../context/ApplicationContext";
import { SeedRing } from "../home/components/SeedRing";
import { fonts, typeScale } from "../../theme/typography";
import { C } from "../../theme/colors";

const stageNames: Record<UnitStage, LessonText> = {
  words: { tr: "Kelime", en: "Vocabulary" }, grammar: { tr: "Dilbilgisi", en: "Grammar" },
  listening: { tr: "Dinleme", en: "Listening" }, reading: { tr: "Okuma", en: "Reading" },
};
type Stage = UnitStage | "review";
type Session = { unit: EverydayUnit; stage: Stage };
export interface UnitPathProps {
  locale: "en" | "tr"; history: Record<string, number>; complete: (key: string) => void;
}
function Button({ label, press, primary = false }: { label: string; press: () => void; primary?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={press} style={({ pressed }) => [s.button, primary && s.primary, pressed && s.pressed]}>
    <Text style={[s.buttonText, primary && s.white]}>{label}</Text></Pressable>;
}

function UnitActivity({ unit, stage, locale, close, finish, next }: Session & {
  locale: UnitPathProps["locale"]; close: () => void; finish: () => void; next: () => void;
}) {
  const { speechService } = useApplication();
  const tr = locale === "tr";
  const writing = stage === "grammar" || stage === "review";
  const exercise = stage === "review" ? unit.review : unit.writing;
  const quiz = stage === "words" ? unit.wordCheck : stage === "reading" ? unit.reading : unit.listening;
  const [draft, setDraft] = useState("");
  const [wrong, setWrong] = useState(false);
  const [done, setDone] = useState(false);
  const [choice, setChoice] = useState<number>();
  const [unavailable, setUnavailable] = useState(false);
  const [showModel, setShowModel] = useState(false);
  const [showWords, setShowWords] = useState(true);
  const [cue, setCue] = useState("");
  useEffect(() => () => { void speechService.stop(); }, [speechService]);
  function listen(text: string) {
    if (cue === text) { void speechService.stop(); setCue(""); return; }
    setCue(text); setUnavailable(false);
    void speechService.speak(text, { language: "en-US", rate: 0.88, onDone: () => setCue(""), onError: () => { setCue(""); setUnavailable(true); } });
  }
  function succeed() { setDone(true); setWrong(false); finish(); }
  return <Modal visible onRequestClose={close} animationType="fade"><SafeAreaView style={s.page}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheet}>
    <View style={s.row}><Pressable accessibilityRole="button" accessibilityLabel={tr ? "Kapat" : "Close"} style={s.back} onPress={close}><Ionicons name="close" size={22} color={C.primary}/></Pressable>
      <Text style={s.tag}>A1 · {stage === "review" ? (tr ? "Dilbilgisi tekrarı" : "Grammar review") : stageNames[stage][locale]}</Text></View>
    <View style={s.track}>{unitStages.map((part,i) => <View key={part} style={[s.segment, (stage === "review" || i <= unitStages.indexOf(stage)) && s.filled]}/>)}</View>
    <Text accessibilityRole="header" style={s.title}>{unit.title[locale]}</Text>
    {stage === "words" && showWords ? <><View style={s.card}>{unit.words.map((word, index) => {
        const [english, meaning] = word.split(" · ");
        return <View key={english} style={[s.wordRow, index > 0 && s.divider]}><Ionicons name="leaf-outline" size={18} color={C.growth}/>
          <Text style={s.word}>{english}</Text><Text style={s.body}>{meaning}</Text></View>;
      })}</View>
      <Button primary label={tr ? "Kendini dene" : "Test yourself"} press={() => setShowWords(false)}/></> : <>
      {stage === "grammar" && <View style={s.card}><Text style={s.body}>{unit.rule[locale]}</Text><Text style={s.example}>{unit.example}</Text></View>}
      {stage === "reading" && <View style={s.paper}><Ionicons name="document-text-outline" size={22} color={C.attentionText}/><Text style={s.document}>{unit.document}</Text></View>}
      {stage === "listening" && <Button label={cue === unit.passage ? (tr ? "Durdur" : "Stop") : (tr ? "Anlatıyı dinle" : "Listen to the story")} press={() => listen(unit.passage)}/>}
      {unavailable && <Text style={s.body}>{tr ? "Ses açılamadı." : "Audio unavailable."} {unit.passage}</Text>}
      <Text style={s.heading}>{(writing ? exercise.prompt : quiz.prompt)[locale]}</Text>
      {writing ? <>
        <TextInput accessibilityLabel={exercise.prompt[locale]} editable={!done} style={s.input} value={draft} autoCorrect={false}
          placeholder={tr ? "İngilizce yaz" : "Write in English"} placeholderTextColor={C.muted}
          onChangeText={value => { setDraft(value); setWrong(false); }}/>
        {!done && !!draft.trim() && <Button primary label={tr ? "Kontrol et" : "Check"} press={() => {
          if (matchesGrammarAnswer(draft.replace(/,/g, ""), exercise.answers)) succeed(); else setWrong(true);
        }}/>}
        {wrong && <View accessibilityLiveRegion="polite" style={s.card}><Text style={s.body}>{grammarHint(draft, exercise.hint)[locale]}</Text>
          <Button label={tr ? "Örneği göster" : "Show model"} press={() => setShowModel(true)}/></View>}
        {showModel && <Text style={s.example}>{exercise.answers[0]}</Text>}
      </> : quiz.options.map((option, index) => <Pressable key={option.en} accessibilityRole="button" disabled={done}
        onPress={() => { setChoice(index); if (index === quiz.answer) succeed(); else setWrong(true); }}
        style={[s.button,s.choiceRow, choice === index && (done ? s.correct : s.incorrect)]}><Text style={[s.buttonText,s.grow]}>{option[locale]}</Text><Ionicons name={choice === index ? (done ? "checkmark-circle" : "close-circle") : "ellipse-outline"} size={19} color={choice === index ? C.attentionText : C.primaryBorder}/></Pressable>)}
      {(done || (wrong && !writing)) && <View accessibilityLiveRegion="polite" style={s.card}>
        <Text style={s.tag}>{done ? (tr ? "Doğru" : "Correct") : (tr ? "Tekrar dene" : "Try again")}</Text>
        {!writing && <Text style={s.body}>{quiz.reason[locale]}</Text>}
        {stage === "listening" && <Button label={cue === unit.evidence ? (tr ? "Durdur" : "Stop") : (tr ? "Nereden anladık? · Dinle" : "Listen to the clue")} press={() => listen(unit.evidence)}/>}
      </View>}
      {done && <Button primary label={stage === "reading" || stage === "review" ? (tr ? "Bitir" : "Finish") : (tr ? "Sonraki adıma geç" : "Next step")} press={next}/>}
    </>}
  </ScrollView></SafeAreaView></Modal>;
}

export function UnitPath({ locale, history, complete, compact = false, fallback }: UnitPathProps & { compact?: boolean; fallback?: React.ReactNode }) {
  const tr = locale === "tr";
  const { clock, lessons: { everydayUnits } } = useApplication();
  const [session, setSession] = useState<Session | null>(null);
  const pending = recommendedUnit(everydayUnits, history);
  const due = everydayUnits.filter(unit => reviewDue(unit, history, clock.now()));
  function start(unit: EverydayUnit) { setSession({ unit, stage: nextUnitStage(unit, history) ?? "words" }); }
  function advance() {
    if (!session || session.stage === "review" || session.stage === "reading") { setSession(null); return; }
    setSession({ unit: session.unit, stage: unitStages[unitStages.indexOf(session.stage) + 1] });
  }
  const current = pending && nextUnitStage(pending, history);
  return <>
    {compact ? pending && current ? <View style={s.hero}><SeedRing completed={unitStages.indexOf(current)} target={4}/><View style={s.heroBody}><Text style={[s.tag,s.white]}>{tr ? "GÜNÜN PRATİĞİ · A1" : "DAILY PRACTICE · A1"}</Text>
      <Text style={[s.title,s.white]}>{pending.title[locale]}</Text><Text style={[s.body,s.white]}>{stageNames[current][locale]}</Text>
      <Button label={nextUnitStage(pending, history) === "words" ? (tr ? "Üniteye başla" : "Start unit") : (tr ? "Pratiğe devam et" : "Continue practice")} press={() => start(pending)}/></View></View> : fallback : <View style={s.group}>
      <Text accessibilityRole="header" style={s.heading}>{tr ? "Günlük hayatta İngilizce" : "Everyday English"}</Text>
      {everydayUnits.map(unit => {
        const stage = nextUnitStage(unit, history);
        return <Pressable accessibilityRole="button" key={unit.id} style={s.unitRow} onPress={() => start(unit)}>
          <View style={s.icon}><Ionicons name={unit.id === "meet" ? "people-outline" : unit.id === "cafe" ? "cafe-outline" : "navigate-outline"} size={20} color={C.primary}/></View>
          <View style={s.grow}><Text style={s.word}>{unit.title[locale]}</Text><Text style={s.caption}>{stage ? stageNames[stage][locale] + " · " + (unitStages.indexOf(stage) + 1) + "/4" : (tr ? "Tamamlandı · Yeniden çalış" : "Completed · Practise again")}</Text></View><Ionicons name="chevron-forward" size={17} color={C.muted}/>
        </Pressable>;
      })}
      {due.map(unit => <Button key={unit.id} label={(tr ? "Dilbilgisi tekrarı · " : "Grammar review · ") + unit.title[locale]} press={() => setSession({ unit, stage: "review" })}/>)}
    </View>}
    {session && <UnitActivity key={stageKey(session.unit, session.stage)} {...session} locale={locale} close={() => setSession(null)}
      finish={() => complete(stageKey(session.unit, session.stage))} next={advance}/>}
  </>;
}

const s = StyleSheet.create({
  page:{flex:1,backgroundColor:C.canvas},sheet:{gap:16,padding:20,paddingBottom:48,maxWidth:620,width:"100%",alignSelf:"center"},
  row:{flexDirection:"row",alignItems:"center",gap:12},back:{minWidth:44,minHeight:44,alignItems:"center",justifyContent:"center"},
  group:{gap:10}, card:{padding:16,gap:10,backgroundColor:C.surface,borderColor:C.line,borderWidth:1,borderRadius:12},
  paper:{padding:18,gap:10,backgroundColor:C.rewardSoft,borderRadius:12},document:{fontFamily:fonts.bodySemi,color:C.ink,fontSize:16,lineHeight:26},
  grow:{flex:1},heroBody:{flex:1,gap:5,borderLeftWidth:1,borderColor:C.attentionBorder,paddingLeft:13},
  word:{flexShrink:1,fontFamily:fonts.displaySemi,fontSize:19,color:C.primary},
  caption:{fontFamily:fonts.body,fontSize:typeScale.caption,color:C.muted},unitRow:{flexDirection:"row",alignItems:"center",gap:12,minHeight:62,borderBottomWidth:1,borderColor:C.line,paddingVertical:7},
  icon:{width:38,height:38,borderRadius:19,backgroundColor:C.successSoft,alignItems:"center",justifyContent:"center"},
  wordRow:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:10,paddingVertical:9},divider:{borderTopWidth:1,borderColor:C.lineSoft},
  track:{flexDirection:"row",gap:4},segment:{flex:1,height:4,borderRadius:2,backgroundColor:C.line},filled:{backgroundColor:C.attentionStrong},
  choiceRow:{flexDirection:"row",gap:10,alignItems:"center"},hero:{flexDirection:"row",alignItems:"center",gap:14,padding:18,backgroundColor:C.attentionStrong,borderRadius:16},
  heading:{fontFamily:fonts.displaySemi,fontSize:typeScale.section,color:C.ink},title:{fontFamily:fonts.display,fontSize:typeScale.display,color:C.ink},
  tag:{fontFamily:fonts.bodyBold,fontSize:typeScale.caption,color:C.attentionText},body:{fontFamily:fonts.body,fontSize:16,lineHeight:24,color:C.ink},
  example:{fontFamily:fonts.bodySemi,fontSize:16,color:C.primary},button:{minHeight:46,justifyContent:"center",padding:12,borderRadius:10,borderWidth:1,borderColor:C.line,backgroundColor:C.surface},
  buttonText:{fontFamily:fonts.bodyBold,fontSize:typeScale.body,color:C.ink},primary:{alignItems:"center",backgroundColor:C.attentionStrong,borderColor:C.attentionStrong},
  white:{color:C.surface},pressed:{opacity:0.8},input:{padding:14,minHeight:48,borderRadius:10,borderWidth:1,borderColor:C.primaryBorder,color:C.ink,fontSize:17},
  correct:{backgroundColor:C.successSoft},incorrect:{backgroundColor:C.attentionSoft},
});
export function ReadingNotes({ locale, history, complete }: UnitPathProps) {
  const { readingNotes } = useApplication().lessons;
  const [note, setNote] = useState<ReadingNote>();
  const [choice, setChoice] = useState<number>();
  const tr = locale === "tr";
  return <View style={s.group}><Text accessibilityRole="header" style={s.heading}>{tr ? "Okuma" : "Reading"}</Text>
    {readingNotes.map(item => <Button key={item.id} label={item.title[locale] + (history[item.id] ? " ✓" : "")}
      press={() => { setChoice(undefined); setNote(item); }} />)}
    {note && <Modal visible onRequestClose={() => setNote(undefined)}><SafeAreaView style={s.page}><ScrollView contentContainerStyle={s.sheet}>
      <Button label={tr ? "Geri" : "Back"} press={() => setNote(undefined)} /><Text style={s.tag}>A2 · {tr ? "Okuma" : "Reading"}</Text>
      <Text style={s.title}>{note.title[locale]}</Text><View style={s.paper}><Text style={s.document}>{note.document}</Text></View>
      <Text style={s.heading}>{note.question[locale]}</Text>
      {note.options.map((o,i) => <Pressable accessibilityRole="button" disabled={choice === note.answer} key={o.en}
        style={[s.button, choice === i && (i === note.answer ? s.correct : s.incorrect)]}
        onPress={() => { setChoice(i); if (i === note.answer) complete(note.id); }}><Text style={s.buttonText}>{o[locale]}</Text></Pressable>)}
      {choice !== undefined && <Text accessibilityLiveRegion="polite" style={s.body}>{choice === note.answer ? (tr ? "Doğru. " : "Correct. ") : (tr ? "Tekrar dene. " : "Try again. ")}{note.reason[locale]}</Text>}
      {choice === note.answer && <Button primary label={tr ? "Bitir" : "Finish"} press={() => setNote(undefined)}/>}
    </ScrollView></SafeAreaView></Modal>}
  </View>;
}
