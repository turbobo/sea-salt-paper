import { useCallback, useEffect, useState } from 'react';
import { GameTable } from './GameTable';
import {
  TutorialCoach,
  TutorialComplete,
  useTutorialSpotlight,
} from '../components/TutorialCoach';
import { useGameView } from '../hooks/useGameView';
import { UI } from '../i18n/strings.zh';
import {
  createTutorialController,
  type TutorialStep,
} from '../../tutorial/controller';

function go(hash: string) {
  window.location.hash = hash;
}

export function TutorialScreen() {
  const [attempt, setAttempt] = useState(0);
  const [controller, setController] = useState(createTutorialController);
  const [step, setStep] = useState<TutorialStep>(1);
  const [coachVisible, setCoachVisible] = useState(true);
  const view = useGameView(controller.session);

  const setTutorialStep = useCallback(
    (next: TutorialStep) => {
      controller.setStep(next);
      setStep(next);
      setCoachVisible(true);
    },
    [controller],
  );

  useEffect(() => {
    if (
      step === 2 &&
      view.publicState.phase === 'turn-action' &&
      view.privateState.hand.length > 6
    ) {
      setTutorialStep(3);
    }
  }, [step, setTutorialStep, view.privateState.hand.length, view.publicState.phase]);

  const playEventId = view.publicState.playEvent?.id ?? null;
  const playDuo = view.publicState.playEvent?.duo ?? null;
  useEffect(() => {
    if (step !== 3 || playDuo !== 'fish') {
      return undefined;
    }
    const timer = window.setTimeout(() => setTutorialStep(4), 900);
    return () => window.clearTimeout(timer);
  }, [step, playEventId, playDuo, setTutorialStep]);

  useEffect(() => {
    if (step !== 5 || view.publicState.phase !== 'round-end') {
      return undefined;
    }
    const timer = window.setTimeout(() => setTutorialStep(6), 360);
    return () => window.clearTimeout(timer);
  }, [step, setTutorialStep, view.publicState.phase]);

  useTutorialSpotlight(step);

  const replay = () => {
    setController(createTutorialController());
    setAttempt((value) => value + 1);
    setStep(1);
    setCoachVisible(true);
  };

  const anchor = step === 2 ? 'bottom' : 'top';
  const showCoach =
    coachVisible &&
    step >= 1 &&
    step <= 5 &&
    view.publicState.phase !== 'turn-choice';
  const completion = step === 6 ? view.publicState.roundResult : null;

  return (
    <>
      <GameTable
        key={attempt}
        session={controller.session}
        title={UI.tutorialPageTitle}
        skipExitGuard
        tutorialMode
        declareHint={step === 5 ? '教学：先选 STOP 完成教学；LAST CHANCE 下一局再学。' : undefined}
        onExit={() => go('#/')}
      />
      {showCoach && (
        <TutorialCoach
          step={step as Exclude<TutorialStep, 6>}
          anchor={anchor}
          onPrimary={() => setTutorialStep((step + 1) as TutorialStep)}
          onDismiss={() => setCoachVisible(false)}
          onSkip={() => go('#/')}
        />
      )}
      {step === 6 && (
        <TutorialComplete
          result={completion}
          onStart={() => go('#/solo')}
          onReplay={replay}
        />
      )}
    </>
  );
}