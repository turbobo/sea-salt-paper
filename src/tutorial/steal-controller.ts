import type { Action } from '../core/types';
import type { GameSession } from '../net/game-session';
import { createSoloSession } from '../net/solo-session';
import { buildStealTutorialState, STEAL_TUTORIAL_SEED } from './steal-state';

export type StealLessonStep = 1 | 2;

export interface StealLessonController {
  session: GameSession;
  getStep(): StealLessonStep;
  setStep(step: StealLessonStep): void;
}

export function getStealLessonActionError(
  step: StealLessonStep,
  action: Action,
): string | null {
  if (step === 1) {
    return action.kind === 'play-duo' ? null : '请按提示打出鲨鱼 + 游泳者';
  }
  return '偷牌教学已经完成';
}

export function createStealLessonController(): StealLessonController {
  let step: StealLessonStep = 1;
  const base = createSoloSession({
    humanName: '你',
    botCount: 2,
    seed: STEAL_TUTORIAL_SEED,
    starterSeat: 0,
    initialState: buildStealTutorialState(),
    botDelayMs: 320,
    readyDelayMs: 260,
  });
  const session: GameSession = {
    ...base,
    dispatch(action: Action) {
      const rejection = getStealLessonActionError(step, action);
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
