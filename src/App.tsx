import { useEffect, useState } from 'react';
import { Lobby } from './ui/screens/Lobby';
import { DevCards } from './ui/screens/DevCards';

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

  return <Lobby />;
}
