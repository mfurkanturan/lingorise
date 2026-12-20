import { useCallback, useEffect, useState } from "react";
import { buildActiveSession, restoreSession } from "../application/sessionRestoration";
import { useApplication } from "../context/ApplicationContext";
import { LevelCode, MeaningMatchQuestion } from "../domain/models/content";
import { ActiveSessionState, UserData } from "../domain/models/user";

export type ScreenType = "onboarding" | "home" | "practiceHome" | "practice" | "progress" | "profile";
export type SessionMode = "PRACTICE" | "EXAM" | "CHECKPOINT";

export interface SessionAnswerRecord {
  questionId: string;
  isCorrect: boolean;
  xpEarned: number;
}

type PersistedSession = Parameters<typeof buildActiveSession>[0] & { active: boolean };

/** Mirrors the running practice into the stored active session, or clears it when none is running. */
function usePersistedSession(setActiveSession: ((session: ActiveSessionState | null) => void) | undefined,
  session: PersistedSession) {
  const { active, sessionId, catalogVersion, questions, currentIndex, answers, sessionMode, startedAt,
    pickedAnswer, submitted, writingOffer } = session;
  useEffect(() => {
    if (!setActiveSession) return;
    if (!active || questions.length === 0) {
      setActiveSession(null);
      return;
    }
    setActiveSession(buildActiveSession({
      sessionId, catalogVersion, questions, currentIndex, answers, sessionMode, startedAt, pickedAnswer, submitted,
      writingOffer,
    }));
  }, [setActiveSession, active, sessionId, catalogVersion, questions, currentIndex, answers, sessionMode, startedAt,
    pickedAnswer, submitted, writingOffer]);
}

function initialScreen(hasRestorableSession: boolean, userData: UserData): ScreenType {
  if (hasRestorableSession) return "practice";
  return userData.onboardingCompleted ? "home" : "onboarding";
}

/** Which screen is shown; leaving for home also drops any finished-session state. */
function useScreenNavigation(firstScreen: ScreenType, leaveSession: () => void) {
  const [screen, setScreen] = useState<ScreenType>(firstScreen);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const goToHome = useCallback(() => {
    setScreen("home");
    leaveSession();
  }, [leaveSession]);

  const goToPracticeHome = useCallback(() => setScreen("practiceHome"), []);
  const goToProgress = useCallback(() => setScreen("progress"), []);
  const goToProfile = useCallback(() => setScreen("profile"), []);
  const goToOnboarding = useCallback((step = 0) => {
    setOnboardingStep(step);
    setScreen("onboarding");
  }, []);
  return {
    screen, setScreen, onboardingStep, setOnboardingStep,
    goToHome, goToPracticeHome, goToProgress, goToProfile, goToOnboarding,
  };
}

type BeginSession = (qList: MeaningMatchQuestion[], mode: SessionMode) => boolean;

function useSessionIdFactory() {
  const application = useApplication();
  const { now } = application.clock;
  const { random } = application;
  return useCallback(
    () => `session-${now()}-${random.next().toString(36).slice(2, 10)}`,
    [now, random],
  );
}

function useSessionStarts(userData: UserData, beginSession: BeginSession) {
  const application = useApplication();
  /**
   * Returns false (and starts nothing) when there is no session to build —
   * the caller must not treat that as success (CORE-004).
   */
  const startPractice = useCallback((customQuestions?: MeaningMatchQuestion[], reverseMode?: boolean): boolean => {
    const latestUser = application.progress.getSnapshot().isHydrated
      ? application.progress.getSnapshot().userData
      : userData;
    const questions = application.sessionCommands.practice(latestUser, customQuestions, reverseMode);
    return questions ? beginSession(questions, "PRACTICE") : false;
  }, [application, userData, beginSession]);

  const startExam = useCallback((level: LevelCode): boolean => {
    const questions = application.sessionCommands.exam(level);
    return questions ? beginSession(questions, "EXAM") : false;
  }, [application, beginSession]);

  const startTopicCheckpoint = useCallback((level: LevelCode, topicId: string): boolean => {
    const questions = application.sessionCommands.checkpoint(level, topicId);
    return questions ? beginSession(questions, "CHECKPOINT") : false;
  }, [application, beginSession]);
  return { startPractice, startExam, startTopicCheckpoint };
}

function retryCurrent(application: ReturnType<typeof useApplication>, state: {
  currentQuestion: MeaningMatchQuestion;
  currentIndex: number;
  setSessionQuestions: (update: (previous: MeaningMatchQuestion[]) => MeaningMatchQuestion[]) => void;
  resetQuestionState: () => void;
}) {
  return () => {
    const original = application.catalogue.getQuestionById(state.currentQuestion.id);
    if (original) {
      const { learningProgress } = application.progress.getSnapshot().userData;
      const [retry] = application.sessions.prepareQuestions([original], learningProgress);
      state.setSessionQuestions(previous => previous.map((q, i) => i === state.currentIndex ? retry : q));
    }
    state.resetQuestionState();
  };
}

export function useAppSession(userData: UserData, setActiveSession?: (session: ActiveSessionState | null) => void) {
  const application = useApplication();
  const { catalogue, clock: { now } } = application;
  const createSessionId = useSessionIdFactory();

  const [restoration] = useState(() => restoreSession(userData, application.catalogue, application.random.next));
  const { restored, questions: restoredQuestions } = restoration;
  const [sessionMode, setSessionMode] = useState<SessionMode>(restored?.sessionMode || "PRACTICE");
  const [sessionId, setSessionId] = useState(() => restored?.sessionId || createSessionId());
  const [startedAt, setStartedAt] = useState(() => restored?.startedAt || now());
  const [sessionQuestions, setSessionQuestions] = useState<MeaningMatchQuestion[]>(restoredQuestions);
  const lastRestoredIndex = Math.max(0, restoredQuestions.length - 1);
  const [currentIndex, setCurrentIndex] = useState(Math.min(restored?.currentIndex || 0, lastRestoredIndex));
  const [sessionAnswers, setSessionAnswers] = useState<SessionAnswerRecord[]>(restored?.answers || []);
  const [isSessionCompleted, setIsSessionCompleted] = useState(false);
  const [picked, setPicked] = useState<string | null>(restored?.pickedAnswer ?? null);
  const [submitted, setSubmitted] = useState(restored?.submitted ?? false);
  const [writingOffer, setWritingOffer] = useState<ActiveSessionState["writingOffer"]>(restored?.writingOffer);
  const resetQuestionState = useCallback(() => {
    setPicked(null);
    setSubmitted(false);
  }, []);
  const leaveSession = useCallback(() => {
    setIsSessionCompleted(false);
    resetQuestionState();
  }, [resetQuestionState]);
  const navigation = useScreenNavigation(initialScreen(restoration.hasRestorableSession, userData), leaveSession);
  const { screen, setScreen } = navigation;

  usePersistedSession(setActiveSession, {
    active: screen === "practice" && !isSessionCompleted, sessionId, catalogVersion: catalogue.CONTENT_VERSION,
    questions: sessionQuestions, currentIndex, answers: sessionAnswers, sessionMode, startedAt,
    pickedAnswer: picked, submitted, writingOffer,
  });

  const beginSession = useCallback(
    (qList: MeaningMatchQuestion[], mode: SessionMode) => {
      if (qList.length === 0) return false;
      setSessionQuestions(qList);
      setSessionId(createSessionId());
      setStartedAt(now());
      setCurrentIndex(0);
      setSessionAnswers([]);
      setWritingOffer(undefined);
      setIsSessionCompleted(false);
      setSessionMode(mode);
      resetQuestionState();
      setScreen("practice");
      return true;
    },
    [resetQuestionState, createSessionId, now, setScreen]
  );
  const starts = useSessionStarts(userData, beginSession);

  const recordSessionStep = useCallback((isCorrect: boolean, xpEarned: number) => {
    const currentQ = sessionQuestions[currentIndex];
    if (currentQ) {
      setSessionAnswers((prev) => [...prev, { questionId: currentQ.id, isCorrect, xpEarned }]);
    }
  }, [sessionQuestions, currentIndex]);

  const nextQuestion = useCallback(() => {
    if (currentIndex + 1 < sessionQuestions.length) {
      setCurrentIndex((prev) => prev + 1);
      resetQuestionState();
    } else {
      application.sessionCommands.complete(sessionAnswers, sessionQuestions.length, sessionMode);
      setIsSessionCompleted(true);
      resetQuestionState();
    }
  }, [application, currentIndex, sessionQuestions.length, sessionAnswers, sessionMode, resetQuestionState]);

  // Only ever the question the session is actually on. The old fallback to the
  // level's first question meant an empty session showed something unrelated.
  const currentQuestion: MeaningMatchQuestion | undefined = sessionQuestions[currentIndex];

  return {
    // where the app is
    screen, onboardingStep: navigation.onboardingStep, setOnboardingStep: navigation.setOnboardingStep,
    // the running session
    sessionMode, sessionQuestions, currentIndex, sessionAnswers, isSessionCompleted, currentQuestion,
    picked, submitted, writingOffer, setWritingOffer, setPicked, setSubmitted,
    retryQuestion: retryCurrent(application, { currentQuestion, currentIndex, setSessionQuestions,
      resetQuestionState }),
    recordSessionStep, nextQuestion,
    // starting sessions and moving between screens
    ...starts,
    goToHome: navigation.goToHome, goToPracticeHome: navigation.goToPracticeHome,
    goToProgress: navigation.goToProgress, goToProfile: navigation.goToProfile,
    goToOnboarding: navigation.goToOnboarding,
  };
}
