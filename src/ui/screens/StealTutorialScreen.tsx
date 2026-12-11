import { StealRitualLesson } from './StealRitualLesson';

function go(hash: string) {
  window.location.hash = hash;
}

export function StealTutorialScreen() {
  return (
    <StealRitualLesson
      reveal="veil"
      onExit={() => go('#/')}
      onComplete={() => go('#/solo')}
    />
  );
}
