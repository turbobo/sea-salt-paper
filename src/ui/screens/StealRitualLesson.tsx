import { useEffect, useState } from 'react';
import { GameTable } from './GameTable';
import { useGameView } from '../hooks/useGameView';
import {
  StealRitualLessonCoach,
  useStealRitualSpotlight,
  type RitualLessonStep,
} from '../components/StealRitualLessonCoach';
import { createRitualLessonSession } from '../../tutorial/steal-ritual-session';
import type { RitualReveal } from '../../tutorial/steal-ritual-state';

export function StealRitualLesson({
  reveal,
  onExit,
  onComplete,
}: {
  reveal: RitualReveal;
  onExit: () => void;
  onComplete: () => void;
}) {
  const [role, setRole] = useState<'thief' | 'victim'>('thief');
  const [session, setSession] = useState(() =>
    createRitualLessonSession(reveal, 'thief'),
  );
  const [step, setStep] = useState<RitualLessonStep>(1);
  const view = useGameView(session);

  const stealEffect = view.privateState.lastEffect;
  useEffect(() => {
    if (
      (role === 'thief' && step === 1) ||
      (role === 'victim' && step === 3)
    ) {
      if (stealEffect?.type !== 'steal') {
        return undefined;
      }
      const timer = window.setTimeout(() => {
        setStep(role === 'thief' ? 2 : 4);
      }, 700);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [role, step, stealEffect?.type]);

  useStealRitualSpotlight(step);

  const focusPair = () => {
    document
      .querySelector<HTMLElement>('.gt-hand__item[data-card-id^="shark_"]')
      ?.focus({ preventScroll: true });
  };

  const switchToVictim = () => {
    setSession(createRitualLessonSession(reveal, 'victim'));
    setRole('victim');
    setStep(3);
  };

  const handlePrimary = () => {
    if (step === 1) {
      focusPair();
      return;
    }
    if (step === 2) {
      switchToVictim();
      return;
    }
    if (step === 4) {
      onComplete();
    }
  };

  return (
    <GameTable
      key={role}
      session={session}
      title="偷牌仪式教学"
      skipExitGuard
      tutorialMode
      tutorialCoach={
        <StealRitualLessonCoach
          step={step}
          onPrimary={handlePrimary}
          onSkip={onExit}
        />
      }
      onExit={onExit}
    />
  );
}
