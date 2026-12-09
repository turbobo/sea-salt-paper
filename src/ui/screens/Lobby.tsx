import { useState } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { HomeMenu } from './HomeMenu';
import { CardView } from '../components/CardView';
import { CompassMark } from '../components/CompassMark';
import { readPlayerName, savePlayerName } from '../player-name';
import { canCreateRoom, canJoinRoom } from '../lobby-validation';
import { UI } from '../i18n/strings.zh';
import { usePreloadCardArt } from '../preload-card-art';
import { isLanOrigin } from '../lan-origin';

export function Lobby() {
  usePreloadCardArt();
  const lanAvailable = isLanOrigin();
  const [nickname, setNickname] = useState(readPlayerName);
  const [roomCode, setRoomCode] = useState('');

  const rememberName = () => {
    savePlayerName(nickname);
  };

  const openOnline = (mode: 'create' | 'join') => {
    const allowed =
      mode === 'create' ? canCreateRoom(nickname) : canJoinRoom(nickname, roomCode);
    if (!allowed) {
      return;
    }
    rememberName();
    const params = new URLSearchParams();
    if (mode === 'create') {
      params.set('create', '1');
    } else {
      params.set('join', '1');
      params.set('code', roomCode);
    }
    window.location.hash = `#/online?${params.toString()}`;
  };

  return (
    <div className="lobby desk-scene">
      <header className="lobby__top">
        <div className="lobby__brand">
          <b>{UI.appName}</b>
          <span>SEA SALT &amp; PAPER</span>
        </div>
        <div className="lobby__top-actions">
          <HomeMenu />
          <ThemeSwitch />
        </div>
      </header>

      <main className="lobby__main">
        <section className="lobby__copy">
          <div className="lobby__eyebrow">A POCKET-SIZED CARD GAME</div>
          <h1 className="lobby__title">{UI.appName}</h1>
          <p className="lobby__tagline">
            抽牌、组套，在最好的时机停手。
            <br />
            一个房间码，和朋友远程开一局。
          </p>

          <div className="lobby__tickets">
            <span className="ticket">2–4 人</span>
            <span className="ticket">一局 3–8 分钟</span>
            <span className="ticket">房间码邀请</span>
          </div>

          <div className="lobby__tutorial-entry">
            <a className="lobby__lan-entry lobby__lan-entry--tutorial" href="#/tutorial">
              <span className="lobby__lan-entry-copy">
                <b>{UI.tutorialTitle}</b>
                <small>{UI.tutorialEntryCopy}</small>
              </span>
              <span className="lobby__lan-entry-arrow" aria-hidden="true">
                →
              </span>
            </a>
          </div>

          <div className="lobby__form">
            <div className="lobby__form-title">
              <b>在线联机</b>
              <span>ONLINE</span>
            </div>
            <label className="lobby__note" htmlFor="nickname">
              昵称
            </label>
            <input
              id="nickname"
              className="field field--line"
              placeholder={UI.nicknamePlaceholder}
              value={nickname}
              maxLength={12}
              onChange={(event) => {
                setNickname(event.target.value);
                savePlayerName(event.target.value);
              }}
              onBlur={rememberName}
            />
            <button
              type="button"
              className="paper-btn"
              onClick={() => openOnline('create')}
              disabled={!canCreateRoom(nickname)}
            >
              {UI.createRoom}
            </button>
            <div className="lobby__divider" aria-hidden="true">
              <span>或</span>
            </div>
            <label className="lobby__note" htmlFor="roomcode">
              房间码
            </label>
            <div className="lobby__join-row">
              <input
                id="roomcode"
                className="field field--line lobby__code"
                placeholder={UI.roomCodePlaceholder}
                inputMode="numeric"
                value={roomCode}
                maxLength={6}
                onChange={(event) => setRoomCode(event.target.value.replace(/\D/g, ''))}
                aria-label={UI.roomCode}
              />
              <button
                type="button"
                className="paper-btn paper-btn--ghost"
                onClick={() => openOnline('join')}
                disabled={!canJoinRoom(nickname, roomCode)}
              >
                {UI.joinRoom}
              </button>
            </div>
            <div className="lobby__note" role="status">
              {UI.lobbyNote}
            </div>
          </div>

          <div className="lobby__entries">
            {lanAvailable ? (
              <a className="lobby__lan-entry" href="#/lan">
                <span className="lobby__lan-entry-copy">
                  <b>{UI.lanTitle}</b>
                  <small>同一 Wi-Fi · 免联网 · 更快更稳</small>
                </span>
                <span className="lobby__lan-entry-arrow" aria-hidden="true">
                  →
                </span>
              </a>
            ) : (
              <div
                className="lobby__lan-entry lobby__lan-entry--offline"
                aria-disabled="true"
              >
                <span className="lobby__lan-entry-copy">
                  <b>{UI.lanTitle}</b>
                  <small>需用电脑局域网地址打开</small>
                </span>
                <a className="lobby__lan-entry-online" href="#/online">
                  在线联机 →
                </a>
              </div>
            )}

            <a className="lobby__lan-entry lobby__lan-entry--solo" href="#/solo">
              <span className="lobby__lan-entry-copy">
                <b>{UI.soloTitle}</b>
                <small>{UI.soloEntryCopy}</small>
              </span>
              <span className="lobby__lan-entry-arrow" aria-hidden="true">
                →
              </span>
            </a>
          </div>

<div className="lobby__steps">
            <span className="lobby__step">
              <b>1</b>拿一张牌
            </span>
            <span className="lobby__step">
              <b>2</b>凑对子触发效果
            </span>
            <span className="lobby__step">
              <b>3</b>满 7 分宣言停手
            </span>
          </div>
          <div className="lobby__links">
            <a className="lobby__rules" href="#/rules">
              {UI.viewRules} →
            </a>
            <a className="lobby__rules" href="#/history">
              战绩回顾 →
            </a>
            <a className="lobby__rules" href="#/tutorial/steal">
              偷牌第二课 →
            </a>
            <a className="lobby__rules" href="#/table?extra=1">
              Extra 版试玩 →
            </a>
            <a className="lobby__rules" href="#/table?steal=veil">
              偷牌仪式试玩 →
            </a>
          </div>
        </section>

        <section className="fan" aria-hidden="true">
          <div className="fan__item fan__item--1">
            <CardView type="shell" color="lightOrange" num="03/06" />
          </div>
          <div className="fan__item fan__item--2">
            <CardView type="mermaid" color="white" num="02/04" />
          </div>
          <div className="fan__item fan__item--3">
            <CardView type="crab" color="deepBlue" num="01/09" />
          </div>
          <div className="fan__item fan__item--4">
            <CardView type="fish" color="yellow" num="02/07" />
          </div>
        </section>
      </main>

      <footer className="lobby__foot">
        {import.meta.env.DEV && (
          <>
            <a href="#/table">{UI.tablePreview}</a>
            <a href="#/dev/cards">{UI.devCardsLink}</a>
          </>
        )}
      </footer>

      <CompassMark />
      <div className="lobby__seal">
        海盐
        <br />
        手作
      </div>
    </div>
  );
}
