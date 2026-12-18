import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useApplication } from "../../context/ApplicationContext";
import { ReadingNote } from "../../domain/models/lessons";
import { copyByLocale } from "../../i18n/en";
import { s } from "./unitPath.styles";
import { LessonCopy, UnitButton, UnitPathProps } from "./unitParts";

function ReadingNoteModal({ note, locale, c, choice, onChoose, onClose }: {
  note: ReadingNote; locale: UnitPathProps["locale"]; c: LessonCopy; choice?: number;
  onChoose: (index: number) => void; onClose: () => void;
}) {
  const solved = choice === note.answer;
  return (
    <Modal visible onRequestClose={onClose}>
      <SafeAreaView style={s.page}>
        <ScrollView contentContainerStyle={s.sheet}>
          <UnitButton label={c.back} press={onClose} />
          <Text style={s.tag}>A2 · {c.stageReading}</Text>
          <Text style={s.title}>{note.title[locale]}</Text>
          <View style={s.paper}><Text style={s.document}>{note.document}</Text></View>
          <Text style={s.heading}>{note.question[locale]}</Text>
          {note.options.map((option, index) => (
            <Pressable
              accessibilityRole="button"
              disabled={solved}
              key={option.en}
              style={[s.button, choice === index && (index === note.answer ? s.correct : s.incorrect)]}
              onPress={() => onChoose(index)}
            >
              <Text style={s.buttonText}>{option[locale]}</Text>
            </Pressable>
          ))}
          {choice !== undefined && (
            <Text accessibilityLiveRegion="polite" style={s.body}>
              {solved ? `${c.correct}. ` : `${c.tryAgain}. `}{note.reason[locale]}
            </Text>
          )}
          {solved && <UnitButton primary label={c.finish} press={onClose} />}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export function ReadingNotes({ locale, history, complete }: UnitPathProps) {
  const { readingNotes } = useApplication().lessons;
  const [note, setNote] = useState<ReadingNote>();
  const [choice, setChoice] = useState<number>();
  const c = copyByLocale[locale].lessons;
  function choose(index: number) {
    setChoice(index);
    if (note && index === note.answer) complete(note.id);
  }
  return (
    <View style={s.group}>
      <Text accessibilityRole="header" style={s.heading}>{c.stageReading}</Text>
      {readingNotes.map(item => (
        <UnitButton
          key={item.id}
          label={item.title[locale] + (history[item.id] ? " ✓" : "")}
          press={() => { setChoice(undefined); setNote(item); }}
        />
      ))}
      {note && (
        <ReadingNoteModal note={note} locale={locale} c={c} choice={choice} onChoose={choose}
          onClose={() => setNote(undefined)} />
      )}
    </View>
  );
}
