import type { CardType } from '../../core/cards';
import { UI } from '../i18n/strings.zh';
import { usePreloadCardArt } from '../preload-card-art';
import { HomeMenu } from './HomeMenu';
import './home-screen.css';

const linkEntries = [
  { mode: 'create', label: UI.createGame, detail: '邀请好友远程加入', href: '#/online', art: 'boat' },
  { mode: 'join', label: UI.joinGame, detail: '输入房间码或查找房间', href: '#/online?mode=join', art: 'swimmer' },
  { mode: 'lan', label: UI.lanGame, detail: '同一 Wi-Fi', href: '#/lan', art: 'lighthouse' },
  { mode: 'solo', label: UI.soloGame, detail: '和电脑离线练习', href: '#/solo', art: 'penguin' },
  { mode: 'extra', label: 'Extra 版试玩', detail: '体验扩展卡牌', href: '#/table?extra=1', art: 'octopus' },
  { mode: 'steal', label: '偷牌仪式试玩', detail: '体验封牌与选牌', href: '#/table?steal=veil', art: 'shark' },
] as const;

const coastArt = ['fish', 'shell', 'crab'] as const;

function artUrl(type: CardType, tier: 'sm' | 'lg' = 'sm') {
  return `${import.meta.env.BASE_URL}cards/v2/${tier}/${type}.webp`;
}

function GameEntryLabel({ mode, label, detail, art }: {
  mode: (typeof linkEntries)[number]['mode'];
  label: string;
  detail: string;
  art: CardType;
}) {
  return (
    <>
      <span className="home-screen__entry-copy">
        <strong>{label}</strong>
        <span id={`home-entry-${mode}-detail`}>{detail}</span>
      </span>
      <span className="home-screen__entry-illustration" aria-hidden="true">
        <img className="home-screen__entry-art" src={artUrl(art)} alt="" decoding="async" draggable={false} />
      </span>
    </>
  );
}

export function Lobby() {
  usePreloadCardArt();

  return (
    <div className="home-screen desk-scene">
      <div className="home-screen__art" aria-hidden="true">
        <div className="home-screen__water" />
        <div className="home-screen__shore" />
        {coastArt.map((type) => (
          <img
            key={type}
            className={`home-screen__origami home-screen__origami--${type}`}
            src={artUrl(type)}
            srcSet={`${artUrl(type)} 256w, ${artUrl(type, 'lg')} 512w`}
            sizes="(max-width: 700px) 144px, 240px"
            alt=""
            decoding="async"
            draggable={false}
          />
        ))}
      </div>

      <main className="home-screen__main">
        <section className="home-screen__hero" aria-labelledby="home-title">
          <HomeMenu />

          <div className="home-screen__intro">
            <h1 id="home-title">{UI.appName}</h1>
            <p>抽牌、组套，在最好的时机停手。</p>
          </div>

          <div className="home-screen__entries">
            {linkEntries.map(({ mode, label, detail, href, art }) => (
              <a
                key={mode}
                className="home-screen__entry"
                data-mode={mode}
                href={href}
                aria-label={label}
                aria-describedby={`home-entry-${mode}-detail`}
              >
                <GameEntryLabel mode={mode} label={label} detail={detail} art={art} />
              </a>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
