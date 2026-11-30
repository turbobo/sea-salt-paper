import { useEffect, useState } from 'react';
import { Lobby } from './ui/screens/Lobby';
import { DevCards } from './ui/screens/DevCards';
import { HotseatGame } from './ui/screens/GameTable';
import { Rules } from './ui/screens/Rules';
import { LanLobby } from './ui/screens/LanLobby';
import { OnlineLobby } from './ui/screens/OnlineLobby';
import { SoloLobby } from './ui/screens/SoloLobby';
import { TutorialScreen } from './ui/screens/TutorialScreen';
import { StealTutorialScreen } from './ui/screens/StealTutorialScreen';
import { HistoryScreen } from './ui/screens/HistoryScreen';

function readRoute(): string {
  return typeof window === 'undefined' ? '' : window.location.hash;
}

export default function App() {
  const [route, setRoute] = useState(readRoute);

  useEffect(() => {
    const onHashChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (route.startsWith('#/dev/cards')) {
    return <DevCards />;
  }

  if (route.startsWith('#/table')) {
    return <HotseatGame />;
  }

  if (route.startsWith('#/lan')) {
    return <LanLobby />;
  }

  if (route.startsWith('#/online')) {
    return <OnlineLobby />;
  }

  if (route.startsWith('#/tutorial/steal')) {
    return <StealTutorialScreen />;
  }

  if (route.startsWith('#/tutorial')) {
    return <TutorialScreen />;
  }

  if (route.startsWith('#/solo')) {
    return <SoloLobby />;
  }

  if (route.startsWith('#/rules')) {
    return <Rules />;
  }

  if (route.startsWith('#/history')) {
    return <HistoryScreen />;
  }

  return <Lobby />;
}
