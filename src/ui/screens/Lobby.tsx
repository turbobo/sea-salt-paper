import { useState } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { CardView } from '../components/CardView';
import { UI } from '../i18n/strings.zh';

export function Lobby() {
  const [note, setNote] = useState('');
  const [nickname, setNickname] = useState('');
  const [roomCode, setRoomCode] = useState('');

  const showPending = () => {
    setNote(UI.lobbyNoteTriggered);
  };

  return (
    <div className="lobby">
      <header className="lobby__top">
        <div className="lobby__brand">{UI.appName}</div>
        <ThemeSwitch />
      </header>

      <main className="lobby__main">
        <div className="lobby__hero" aria-hidden="true">
          <CardView type="shell" color="lightOrange" size="hand" compact num="" />
          <CardView type="mermaid" color="white" size="hand" compact num="" />
          <CardView type="crab" color="deepBlue" size="hand" compact num="" />
        </div>

        <div>
          <h1 className="lobby__title">{UI.appName}</h1>
          <p className="lobby__sub">{UI.tagline}</p>
        </div>

        <div className="lobby__form">
          <label className="lobby__note" htmlFor="nickname" style={{ textAlign: 'left' }}>
            {UI.nickname}
          </label>
          <input
            id="nickname"
            className="field"
            placeholder={UI.nicknamePlaceholder}
            value={nickname}
            maxLength={12}
            onChange={(event) => setNickname(event.target.value)}
          />

          <button type="button" className="btn" onClick={showPending} disabled={!nickname.trim()}>
            {UI.createRoom}
          </button>

          <div className="lobby__row">
            <input
              className="field"
              placeholder={UI.roomCodePlaceholder}
              inputMode="numeric"
              value={roomCode}
              maxLength={6}
              onChange={(event) => setRoomCode(event.target.value.replace(/\D/g, ''))}
              aria-label={UI.roomCode}
            />
            <button
              type="button"
              className="btn btn--ghost"
              onClick={showPending}
              disabled={roomCode.length !== 6}
            >
              {UI.joinRoom}
            </button>
          </div>

          <div className="lobby__note" role="status">
            {note || UI.lobbyNote}
          </div>
        </div>
      </main>

      <footer className="lobby__foot">
        <a href="#/dev/cards">{UI.devCardsLink}</a>
      </footer>
    </div>
  );
}
