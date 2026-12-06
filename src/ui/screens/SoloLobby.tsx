import { useState } from 'react';
import { PageFrame } from '../components/PageFrame';
import { GameTable } from './GameTable';
import { createSoloSession } from '../../net/solo-session';
import type { GameSession } from '../../net/game-session';
import type { BotLevel } from '../../bot/types';
import {
  NAME_MAX_LENGTH,
  readPlayerName,
  savePlayerName,
} from '../player-name';
import { canCreateRoom } from '../lobby-validation';
import { UI } from '../i18n/strings.zh';

const PLAYER_COUNTS = [2, 3, 4] as const;
const LEVELS: Array<{ id: BotLevel; label: string; hint: string }> = [
  { id: 'easy', label: UI.soloDifficultyEasy, hint: UI.soloDifficultyEasyHint },
  { id: 'normal', label: UI.soloDifficultyNormal, hint: UI.soloDifficultyNormalHint },
  { id: 'hard', label: UI.soloDifficultyHard, hint: UI.soloDifficultyHardHint },
];

export function SoloLobby() {
  const [name, setName] = useState(readPlayerName);
  const [playerCount, setPlayerCount] = useState<(typeof PLAYER_COUNTS)[number]>(3);
  const [level, setLevel] = useState<BotLevel>('normal');
  const [session, setSession] = useState<GameSession | null>(null);

  if (session) {
    return (
      <GameTable
        session={session}
        title={UI.soloTitle}
        onExit={() => {
          setSession(null);
          window.location.hash = '#/';
        }}
      />
    );
  }

  const start = () => {
    const savedName = savePlayerName(name);
    if (!canCreateRoom(savedName)) {
      return;
    }
    setSession(
      createSoloSession({
        humanName: savedName,
        botCount: playerCount - 1,
        level,
      }),
    );
  };

  return (
    <PageFrame title={UI.soloTitle}>
      <form className="screen-card screen-stack" onSubmit={(event) => {
        event.preventDefault();
        start();
      }}>
        <label className="screen-field">{UI.soloName}
          <input id="solo-nickname" className="field" autoComplete="nickname" value={name}
            placeholder={UI.nicknamePlaceholder} maxLength={NAME_MAX_LENGTH}
            onChange={(event) => setName(event.target.value)} onBlur={() => savePlayerName(name)} />
        </label>
        <fieldset className="screen-field">
          <legend>桌上人数</legend>
          <div className="screen-choices">
            {PLAYER_COUNTS.map((count) => (
              <button key={count} type="button" aria-pressed={playerCount === count} onClick={() => setPlayerCount(count)}>
                {count} 人
              </button>
            ))}
          </div>
          <p className="screen-note">你与 {playerCount - 1} 位电脑玩家同桌</p>
        </fieldset>
        <fieldset className="screen-field">
          <legend>{UI.soloDifficulty}</legend>
          <div className="screen-choices">
            {LEVELS.map((item) => (
              <button key={item.id} type="button" aria-pressed={level === item.id} onClick={() => setLevel(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <p className="screen-note">{LEVELS.find((item) => item.id === level)?.hint}</p>
        </fieldset>
        <button type="submit" className="paper-btn" disabled={!canCreateRoom(name)}>{UI.soloStart}</button>
      </form>
    </PageFrame>
  );
}
