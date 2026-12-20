import { PrimaryButton } from "../components/PrimaryButton";
import { UnitPath } from "../features/units/UnitPath";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { HomeScreenProps, RecommendedWordData } from "../features/home/home.types";
import { homeStyles as S } from "../features/home/home.styles";
import { GardenHeroCard } from "../features/home/components/GardenHeroCard";
import { RecommendedWordCard } from "../features/home/components/RecommendedWordCard";
import { GardenProgressCard } from "../features/home/components/GardenProgressCard";
import { WordDetailModal } from "../features/home/components/WordDetailModal";
import { QuestHistoryModal } from "../features/home/components/QuestHistoryModal";
import { HomeGreeting } from "../features/home/components/HomeGreeting";
import { WordCollectionStrip } from "../features/home/components/WordCollectionStrip";

import type { SkillMode } from "../domain/models/lessons";
import { SkillLesson } from "../features/home/components/SkillLesson";

type DailyCardProps = Pick<HomeScreenProps, "copy" | "viewModel" | "onQuestPress" | "onTabPress">;

function HomeDailyCard({ copy, viewModel, onQuestPress, onTabPress }: DailyCardProps) {
  return (
    <GardenHeroCard
      copy={copy}
      level={viewModel.level}
      streak={viewModel.streak}
      unitNumber={viewModel.unitNumber}
      unitCount={viewModel.unitCount}
      practiceState={viewModel.practiceState}
      practiceCompletedCount={viewModel.practiceCompletedCount}
      practiceTargetCount={viewModel.practiceTargetCount}
      dailyXpEarned={viewModel.dailyXpEarned}
      dailyXpTarget={viewModel.dailyXpTarget}
      isDailyCompleted={viewModel.isDailyCompleted}
      isLevelFullyLearned={viewModel.isLevelFullyLearned}
      onPress={onQuestPress}
      onViewProgress={() => onTabPress("progress")}
      onPracticeAgain={onQuestPress}
      onGoToPracticeHub={() => onTabPress("practice")}
    />
  );
}

export function HomeScreen({
  copy,
  locale,
  viewModel,
  unitPath,
  onSkillPracticed,
  onQuestPress,
  onWordPress,
  onTabPress,
  reduceMotion,
}: HomeScreenProps) {
  const [skill, setSkill] = useState<SkillMode | null>(null);
  const [selectedWord, setSelectedWord] = useState<RecommendedWordData | null>(null);
  const [historyVisible, setHistoryVisible] = useState(false);
  const isNewLearner = viewModel.masteredWords === 0 && viewModel.xp === 0;

  const dailyCard = (
    <HomeDailyCard copy={copy} viewModel={viewModel} onQuestPress={onQuestPress} onTabPress={onTabPress} />
  );
  return (
    <View style={S.shell}>
      <ScrollView
        contentContainerStyle={S.content}
        showsVerticalScrollIndicator={false}
      >
        <HomeGreeting copy={copy} viewModel={viewModel} isNewLearner={isNewLearner} hideSubtitle={Boolean(unitPath)} />

        {/* 1. Primary Action Card (Center Deep Plum Card) */}
        {unitPath ? <UnitPath {...unitPath} compact fallback={dailyCard} /> : dailyCard}

        {viewModel.isLevelFullyLearned && viewModel.hasDueReviews && (
          <PrimaryButton label={copy.home.heroReviewCta} onPress={onQuestPress} />
        )}

        {/* 2. Recently learned words */}
        <WordCollectionStrip
          copy={copy}
          words={viewModel.collection}
          onWordPress={setSelectedWord}
          onSeeAll={() => onTabPress("progress")}
        />

        {/* 3. Skills */}
        <View style={S.skills}>
          <Text accessibilityRole="header" style={S.sectionTitle}>{copy.home.skillsTitle}</Text>
          <GardenProgressCard
            copy={copy}
            skillProgress={viewModel.skillProgress}
            practiceTargetCount={viewModel.practiceTargetCount}
            onSkill={setSkill}
            onTilePress={() => onTabPress("practice")}
          />
        </View>

        {/* 4. Contextual Bottom Card: Word of the Day */}
        <RecommendedWordCard
          copy={copy}
          recommendedWord={viewModel.recommendedWord}
          onPress={() => setSelectedWord(viewModel.recommendedWord)}
        />
      </ScrollView>

      {skill && <SkillLesson onPractice={onSkillPracticed} mode={skill} title={copy.home[skill]} locale={locale} level={viewModel.level === "A1" ? "A1" : "A2"} onClose={() => setSkill(null)} />}
      <QuestHistoryModal
        copy={copy}
        locale={locale}
        visible={historyVisible}
        questHistory={viewModel.questHistory}
        onClose={() => setHistoryVisible(false)}
        reduceMotion={reduceMotion}
      />

      {/* Word Detail Sheet Modal */}
      <WordDetailModal
        copy={copy}
        wordData={selectedWord}
        visible={selectedWord !== null}
        onPracticeWord={(word) => {
          if (onWordPress) onWordPress(word);
          else onQuestPress();
        }}
        onClose={() => setSelectedWord(null)}
        reduceMotion={reduceMotion}
      />
    </View>
  );
}
