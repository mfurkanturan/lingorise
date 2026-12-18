import { EverydayUnit, UnitStage, unitStages } from "../models/lessons";

const REVIEW_DELAY_MS = 3 * 86400000;

export const stageKey = (unit: EverydayUnit, stage: UnitStage | "review") => unit.id + "." + stage;

export function nextUnitStage(unit: EverydayUnit, history: Record<string, number>) {
  return unitStages.find(stage => !history[stageKey(unit, stage)]);
}

export function reviewDue(unit: EverydayUnit, history: Record<string, number>, now: number) {
  const learned = history[stageKey(unit, "grammar")];
  return !!learned && !history[stageKey(unit, "review")] && now >= learned + REVIEW_DELAY_MS;
}

export function recommendedUnit(units: readonly EverydayUnit[], history: Record<string, number>) {
  return units.filter(unit => nextUnitStage(unit, history)).sort((a, b) => {
    const recent = (unit: EverydayUnit) => Math.max(...unitStages.map(stage => history[stageKey(unit, stage)] || 0));
    return recent(b) - recent(a);
  })[0];
}
