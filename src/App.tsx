import { useEffect, useState } from 'react';
import { Lobby } from './ui/screens/Lobby';
import { DevCards } from './ui/screens/DevCards';
import { GameTable } from './ui/screens/GameTable';
import { Rules } from './ui/screens/Rules';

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
    return <GameTable />;
  }

  if (route.startsWith('#/rules')) {
    return <Rules />;
  }

  return <Lobby />;
}
