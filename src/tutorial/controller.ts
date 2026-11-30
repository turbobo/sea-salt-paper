import type { Action } from '../core/types';
import type { GameSession } from '../net/game-session';
import { createSoloSession } from '../net/solo-session';
import { buildTutorialState, TUTORIAL_HUMAN_NAME, TUTORIAL_SEED } from './state';

export type TutorialStep = 1 | 2 | 3 | 4 | 5 | 6;

export interface TutorialController {
  session: GameSession;
  getStep(): TutorialStep;
  setStep(step: TutorialStep): void;
}

export function getTutorialActionError(step: TutorialStep, action: Action): string | null {
  if (step === 2) {
    return action.kind === 'draw-deck' ||
      action.kind === 'take-discard' ||
      action.kind === 'choose-keep'
      ? null
      : '请按教学提示先拿一张牌';
  }
  if (step === 3) {
    return action.kind === 'play-duo' ? null : '请按教学提示打出鱼对子';
  }
  if (step === 5) {
    if (action.kind !== 'declare') {
      return '请按教学提示完成宣言';
    }
    return action.mode === 'stop' ? null : '教学局先选 STOP 完成教学';
  }
  return '请按教学提示继续';
}

export function createTutorialController(): TutorialController {
  let step: TutorialStep = 1;
  const base = createSoloSession({
    humanName: TUTORIAL_HUMAN_NAME,
    botCount: 1,
    seed: TUTORIAL_SEED,
    starterSeat: 0,
    initialState: buildTutorialState(),
    botDelayMs: 320,
    readyDelayMs: 260,
  });

  const session: GameSession = {
    ...base,
    dispatch(action: Action) {
      const rejection = getTutorialActionError(step, action);
      if (rejection) {
        return { error: rejection };
      }
      return base.dispatch(action);
    },
  };

  return {
    session,
    getStep: () => step,
    setStep(next) {
      step = next;
    },
  };
}