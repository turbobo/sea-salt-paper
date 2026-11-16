import { useState } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { CardView } from '../components/CardView';
import { CompassMark } from '../components/CompassMark';
import { SeatCard } from '../components/SeatCard';
import { PileView, DeckPile } from '../components/PileView';
import { ActionBar } from '../components/ActionBar';
import { RulesSheet } from '../components/RulesSheet';
import { CARD_NAMES, UI } from '../i18n/strings.zh';
import {
  DEMO_COLOR_BONUS,
  DEMO_DECK_COUNT,
  DEMO_HAND,
  DEMO_JOURNAL,
  DEMO_PAIRS,
  DEMO_PHASES,
  DEMO_PILES,
  DEMO_SCORE,
  DEMO_SEATS,
  getPhaseView,
  seatTurnId,
  type DemoPhase,
} from './game-table-demo';

function pairHintOf(selected: number[]): string {
  if (selected.length !== 2) {
    return '点击手牌选择两张（视觉验收示意）';
  }
  const first = DEMO_HAND[selected[0] as number];
  const second = DEMO_HAND[selected[1] as number];
  if (!first || !second) {
    return '点击手牌选择两张（视觉验收示意）';
  }
  return first.type === second.type ? '选中的两张可以打对子（示意）' : '这两张不能配对';
}

export function GameTable() {
  const [phase, setPhase] = useState<DemoPhase>('my-turn');
  const [selected, setSelected] = useState<number[]>([]);
  const [rulesOpen, setRulesOpen] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('rules') === 'open';
    } catch (error) {
      return false;
    }
  });
  const [pileOne, pileTwo] = DEMO_PILES;
  const view = getPhaseView(phase);
  const turnId = seatTurnId(phase);

  const toggleCard = (index: number) => {
    setSelected((previous) => {
      if (previous.includes(index)) {
        return previous.filter((item) => item !== index);
      }
      if (previous.length >= 2) {
        return [index];
      }
      return [...previous, index];
    });
  };

  return (
    <div className="game-table desk-scene">
      <header className="gt-top">
        <a className="gt-back" href="#/">
          ← {UI.backHome}
        </a>
        <div className="gt-room">
          房间 <b>#482913</b> · 第 <b>2</b> 轮 · 牌库 <b>{DEMO_DECK_COUNT}</b>
        </div>
        <div className="gt-tools">
          <button
            type="button"
            className="theme-switch__trigger"
            aria-label={UI.rules}
            title={UI.rules}
            onClick={() => setRulesOpen(true)}
          >
            ?
          </button>
          <ThemeSwitch />
        </div>
      </header>

      <div className="gt-debug" role="group" aria-label="视觉验收状态切换">
        <span className="gt-debug__label">视觉验收 · 假数据</span>
        {DEMO_PHASES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`gt-debug__btn${phase === item.id ? ' is-active' : ''}`}
            aria-pressed={phase === item.id}
            onClick={() => setPhase(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="gt-main">
        <div className="gt-left">
          <div className="gt-seats">
            {DEMO_SEATS.map((seat) => (
              <SeatCard key={seat.id} seat={seat} isTurn={seat.id === turnId} />
            ))}
          </div>

          <div className="gt-center">
            <div className="gt-pairs">
              <span className="gt-pairs__label">我的对子</span>
              {DEMO_PAIRS.map((pair, pairIndex) => (
                <span className="gt-pair" key={pairIndex}>
                  {pair.map((card, cardIndex) => (
                    <CardView
                      key={cardIndex}
                      type={card.type}
                      color={card.color}
                      size="mini"
                      compact
                      num=""
                    />
                  ))}
                </span>
              ))}
            </div>
            <div className="gt-piles">
              {pileOne && (
                <PileView card={pileOne} label="弃牌堆 · 壹" target={phase === 'my-turn'} />
              )}
              <DeckPile count={DEMO_DECK_COUNT} />
              {pileTwo && (
                <PileView card={pileTwo} label="弃牌堆 · 贰（可点）" target={phase === 'my-turn'} />
              )}
            </div>
          </div>

          <div className="gt-bottom">
            <div className="gt-status">
              <div className="gt-turn">
                <i />
                {view.turnText}
              </div>
              <div className="gt-score">
                <b>{DEMO_SCORE}</b>
                <small>卡牌分</small>
                <span>颜色 +{DEMO_COLOR_BONUS} · 仅 LAST CHANCE</span>
              </div>
            </div>

            <div className="gt-hand">
              {DEMO_HAND.map((card, index) => (
                <button
                  key={`${card.type}-${card.num}`}
                  type="button"
                  className={`gt-hand__item gt-hand__item--${index}`}
                  aria-pressed={selected.includes(index)}
                  aria-label={`${CARD_NAMES[card.type]}，点击选择`}
                  onClick={() => toggleCard(index)}
                >
                  <CardView type={card.type} color={card.color} size="hand" compact num={card.num} />
                </button>
              ))}
            </div>

            <div className="gt-bottomline">
              <div className="gt-hint">{pairHintOf(selected)}</div>
              <ActionBar phase={phase} />
            </div>
          </div>
        </div>

        <aside className="gt-journal">
          <h2>航海日志</h2>
          {DEMO_JOURNAL.map((entry, index) => (
            <div className="gt-journal__item" key={index}>
              <b>{entry.actor}</b> {entry.text}
            </div>
          ))}
        </aside>
      </div>

      <CompassMark />
      {rulesOpen && <RulesSheet onClose={() => setRulesOpen(false)} />}
    </div>
  );
}
