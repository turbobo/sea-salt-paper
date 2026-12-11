import { useState } from 'react';
import { CardView } from '../components/CardView';
import { CompassMark } from '../components/CompassMark';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { GameTable } from './GameTable';
import { createSoloSession, SOLO_BOT_NAMES } from '../../net/solo-session';
import type { GameSession } from '../../net/game-session';
import type { BotLevel } from '../../bot/types';
import { getStarterColor } from '../../core/starter';
import {
  NAME_MAX_LENGTH,
  readPlayerName,
  savePlayerName,
} from '../player-name';
import { canCreateRoom } from '../lobby-validation';
import { rulesForMode } from '../game-mode';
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
  const [extraMode, setExtraMode] = useState(false);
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

  const displayName = name.trim() || UI.soloHumanTag;
  const seatNames = [
    displayName,
    ...SOLO_BOT_NAMES.slice(0, playerCount - 1).map((botName) =>
      botName === displayName ? `${botName}·电脑` : botName,
    ),
  ];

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
        rules: rulesForMode(extraMode),
      }),
    );
  };

  return (
    <div className="lobby solo-setup desk-scene">
      <header className="lobby__top">
        <div className="lobby__brand">
          <b>{UI.appName}</b>
          <span>SEA SALT &amp; PAPER</span>
        </div>
        <ThemeSwitch />
      </header>

      <main className="lobby__main solo-setup__main">
        <section className="lobby__copy solo-setup__copy">
          <div className="lobby__eyebrow">{UI.soloEyebrow}</div>
          <h1 className="lobby__title solo-setup__title">{UI.soloTitle}</h1>
          <p className="lobby__tagline">{UI.soloTagline}</p>

          <div className="solo-setup__panel">
            <label className="lobby__note" htmlFor="solo-nickname">
              {UI.soloName}
            </label>
            <input
              id="solo-nickname"
              className="field field--line"
              value={name}
              placeholder={UI.nicknamePlaceholder}
              maxLength={NAME_MAX_LENGTH}
              onChange={(event) => setName(event.target.value)}
              onBlur={() => savePlayerName(name)}
            />

            <div className="solo-setup__field">
              <div className="solo-setup__field-title">
                <b>{UI.soloPlayers}</b>
                <span>
                  {UI.soloPlayersHint.replace('{n}', String(playerCount - 1))}
                </span>
              </div>
              <div className="solo-setup__choices" role="group" aria-label={UI.soloPlayers}>
                {PLAYER_COUNTS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={`solo-setup__choice${playerCount === count ? ' is-active' : ''}`}
                    aria-pressed={playerCount === count}
                    onClick={() => setPlayerCount(count)}
                  >
                    {count} 人
                  </button>
                ))}
              </div>
            </div>

            <div className="solo-setup__field">
              <div className="solo-setup__field-title">
                <b>{UI.soloDifficulty}</b>
                <span>{LEVELS.find((item) => item.id === level)?.hint}</span>
              </div>
              <div className="solo-setup__choices" role="group" aria-label={UI.soloDifficulty}>
                {LEVELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`solo-setup__choice${level === item.id ? ' is-active' : ''}`}
                    aria-pressed={level === item.id}
                    onClick={() => setLevel(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="solo-setup__field">
              <div className="solo-setup__field-title">
                <b>{UI.soloRules}</b>
                <span>
                  {extraMode ? UI.soloRulesExtraHint : UI.soloRulesStandardHint}
                </span>
              </div>
              <div className="solo-setup__choices" role="group" aria-label={UI.soloRules}>
                <button
                  type="button"
                  className={`solo-setup__choice${extraMode ? '' : ' is-active'}`}
                  aria-pressed={!extraMode}
                  onClick={() => setExtraMode(false)}
                >
                  {UI.soloRulesStandard}
                </button>
                <button
                  type="button"
                  className={`solo-setup__choice${extraMode ? ' is-active' : ''}`}
                  aria-pressed={extraMode}
                  onClick={() => setExtraMode(true)}
                >
                  {UI.soloRulesExtra}
                </button>
              </div>
            </div>

            <button
              type="button"
              className="paper-btn solo-setup__start"
              onClick={start}
              disabled={!canCreateRoom(name)}
            >
              {UI.soloStart}
            </button>
            <p className="solo-setup__privacy">{UI.soloPrivacy}</p>
            <a className="solo-setup__tutorial" href="#/tutorial">
              {UI.tutorialTitle} →
            </a>
            <a className="solo-setup__back" href="#/">
              ← {UI.soloBack}
            </a>
          </div>
        </section>

        <section className="solo-setup__preview" aria-label={UI.soloPreviewTitle}>
          <div className="solo-setup__preview-label">{UI.soloPreviewTitle}</div>
          <div className="solo-setup__seats">
            {seatNames.map((seatName, index) => (
              <div
                key={`${seatName}-${index}`}
                className={`solo-setup__seat${index === 0 ? ' is-human' : ''}`}
              >
                <span
                  className="solo-setup__seat-pin"
                  style={{ background: `var(--gc-${getStarterColor(index)})` }}
                  aria-hidden="true"
                >
                  {seatName.charAt(0)}
                </span>
                <span className="solo-setup__seat-copy">
                  <b>{seatName}</b>
                  <small>{index === 0 ? UI.soloSelfTag : UI.soloBotTag}</small>
                </span>
                <span className="solo-setup__seat-cards" aria-hidden="true">
                  {Array.from({ length: index === 0 ? 2 : 3 }, (_, cardIndex) => (
                    <CardView
                      key={cardIndex}
                      type="crab"
                      color="deepBlue"
                      size="mini"
                      compact
                      back
                    />
                  ))}
                </span>
              </div>
            ))}
          </div>
          <div className="solo-setup__preview-note">同一台设备 · 无需网络</div>
        </section>
      </main>

      <CompassMark />
    </div>
  );
}
