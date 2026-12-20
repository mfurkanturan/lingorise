import { ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { InfoButton } from "../../components/InfoButton";
import { useApplication } from "../../context/ApplicationContext";
import { nextUnitStage, recommendedUnit, reviewDue, stageKey } from "../../domain/learning/everydayUnits";
import { EverydayUnit, unitStages, UnitStage } from "../../domain/models/lessons";
import { copyByLocale } from "../../i18n/en";
import { C } from "../../theme/colors";
import { UnitActivity } from "./UnitActivity";
import { s } from "./unitPath.styles";
import { LessonCopy, Session, stageName, UnitButton, UnitPathProps } from "./unitParts";

export { ReadingNotes } from "./ReadingNotes";
export type { UnitPathProps } from "./unitParts";

function UnitHero({ c, locale, unit, current, onStart }: {
  c: LessonCopy; locale: UnitPathProps["locale"]; unit: EverydayUnit; current: UnitStage; onStart: () => void;
}) {
  const stepIndex = unitStages.indexOf(current);
  return (
    <View style={s.hero}>
      <View style={s.heroTopRow}>
        <Text style={[s.tag, s.white]}>{c.dailyPracticeA1}</Text>
        <Text style={s.heroCount}>{stepIndex} / {unitStages.length}</Text>
      </View>
      <Text style={[s.title, s.white]}>{unit.title[locale]}</Text>
      <Text style={[s.body, s.white, s.heroStage]}>{stageName(c, current)}</Text>
      <View style={s.heroTrack} accessible={false}>
        {unitStages.map((part, index) => (
          <View
            key={part}
            style={[s.heroSegment, index < stepIndex && s.heroSegmentDone, index === stepIndex && s.heroSegmentActive]}
          />
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onStart}
        style={({ pressed }) => [s.heroBtn, pressed && s.pressed]}
      >
        <Text style={s.heroBtnText}>{current === "words" ? c.startUnit : c.continuePractice}</Text>
        <Ionicons name="arrow-forward" size={18} color={C.ink} />
      </Pressable>
    </View>
  );
}

function UnitList({ c, locale, units, history, due, onStart, onReview }: {
  c: LessonCopy; locale: UnitPathProps["locale"]; units: EverydayUnit[]; history: Record<string, number>;
  due: EverydayUnit[]; onStart: (unit: EverydayUnit) => void; onReview: (unit: EverydayUnit) => void;
}) {
  return (
    <View style={s.group}>
      <View style={s.row}>
        <Text accessibilityRole="header" style={s.heading}>{c.everydayEnglish}</Text>
        <InfoButton
          title={c.everydayEnglish}
          confirmLabel={c.gotIt} message={c.everydayEnglishInfo}
        />
      </View>
      {units.map((unit, idx) => {
        const stage = nextUnitStage(unit, history);
        const progress = stage
          ? `${stageName(c, stage)} · ${unitStages.indexOf(stage)}/4`
          : c.completedPractiseAgain;
        const num = String(idx + 1).padStart(2, "0");
        return (
          <Pressable accessibilityRole="button" key={unit.id} style={s.unitRow} onPress={() => onStart(unit)}>
            <Text style={s.unitNum}>{num}</Text>
            <View style={s.grow}>
              <Text style={s.word}>{unit.title[locale]}</Text>
              <Text style={s.caption}>{progress}</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={C.muted} />
          </Pressable>
        );
      })}
      {due.map(unit => (
        <UnitButton key={unit.id} label={`${c.grammarReview} · ${unit.title[locale]}`} press={() => onReview(unit)} />
      ))}
    </View>
  );
}

export function UnitPath({ locale, history, complete, compact = false, fallback }: UnitPathProps & {
  compact?: boolean; fallback?: ReactNode;
}) {
  const c = copyByLocale[locale].lessons;
  const { clock, lessons: { everydayUnits } } = useApplication();
  const [session, setSession] = useState<Session | null>(null);
  const pending = recommendedUnit(everydayUnits, history);
  const current = pending && nextUnitStage(pending, history);
  const due = everydayUnits.filter(unit => reviewDue(unit, history, clock.now()));
  function start(unit: EverydayUnit) {
    setSession({ unit, stage: nextUnitStage(unit, history) ?? "words" });
  }
  function advance() {
    if (!session || session.stage === "review" || session.stage === "reading") {
      setSession(null);
      return;
    }
    setSession({ unit: session.unit, stage: unitStages[unitStages.indexOf(session.stage) + 1] });
  }

  let card: ReactNode = fallback;
  if (!compact) {
    card = <UnitList c={c} locale={locale} units={everydayUnits} history={history} due={due} onStart={start}
      onReview={unit => setSession({ unit, stage: "review" })} />;
  } else if (pending && current) {
    card = <UnitHero c={c} locale={locale} unit={pending} current={current} onStart={() => start(pending)} />;
  }
  return (
    <>
      {card}
      {session && (
        <UnitActivity key={stageKey(session.unit, session.stage)} {...session} locale={locale}
          close={() => setSession(null)} next={advance}
          finish={() => complete(stageKey(session.unit, session.stage))} />
      )}
    </>
  );
}
