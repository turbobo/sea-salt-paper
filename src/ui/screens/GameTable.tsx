import { useState } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { CardView } from '../components/CardView';
import { CompassMark } from '../components/CompassMark';
import { SeatCard } from '../components/SeatCard';
import { PileView, DeckPile } from '../components/PileView';
import { HandFan } from '../components/HandFan';
import { RulesSheet } from '../components/RulesSheet';
import {
  CrabSheet,
  DeclareSheet,
  DrawChoiceSheet,
  GameOverSheet,
  RoundResultSheet,
} from '../components/TableSheets';
import { useLocalGame } from '../hooks/useLocalGame';
import { toPrivateState, toPublicState } from '../../net/protocol';
import { getDuoKind } from '../../core/engine';
import { scoreCards } from '../../core/scoring';
import type { Action } from '../../core/types';
import { UI } from '../i18n/strings.zh';

const PLAYER_NAMES = ['你', '阿福', '小美', '大壮'];

function readPlayerCount(): number {
  try {
    const value = Number(new URLSearchParams(window.location.search).get('players'));
    return value >= 2 && value <= 4 ? value : 3;
  } catch (error) {
    return 3;
  }
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

export function GameTable() {
  const playerCount = readPlayerCount();
  const names = PLAYER_NAMES.slice(0, playerCount);
  const { state, dispatch: rawDispatch, newGame } = useLocalGame(names);
  const publicState = toPublicState(state);
  const viewSeat = state.currentSeat;
  const privateState = toPrivateState(state, viewSeat);
  const me = publicState.players[viewSeat];
  const opponents = publicState.players.filter((player) => player.seat !== viewSeat);
  const [selected, setSelected] = useState<string[]>([]);
  const [declareOpen, setDeclareOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('rules') === 'open';
    } catch (error) {
      return false;
    }
  });
  const [error, setError] = useState('');

  const myCards = privateState.hand;
  const myTable = me?.table ?? [];
  const myScore = scoreCards([...myCards, ...myTable]);
  const selectedCards = selected
    .map((id) => myCards.find((card) => card.cardId === id))
    .filter((card): card is NonNullable<typeof card> => Boolean(card));
  const duo = selectedCards.length === 2 ? getDuoKind(selectedCards) : null;
  const myLastChance = Boolean(state.lastChance?.pendingSeats.includes(viewSeat));
  const canDraw = state.phase === 'turn-draw';
  const pilesEmpty: [boolean, boolean] = [
    publicState.discards[0] === null,
    publicState.discards[1] === null,
  ];

  const dispatch = (action: Action) => {
    const result = rawDispatch(action);
    if (result.error) {
      setError(result.error);
      return;
    }
    setError('');
    setSelected([]);
  };

  const toggleCard = (cardId: string) => {
    setSelected((previous) => {
      if (previous.includes(cardId)) {
        return previous.filter((id) => id !== cardId);
      }
      if (previous.length >= 2) {
        return [cardId];
      }
      return [...previous, cardId];
    });
  };

  const playDuo = () => {
    const [first, second] = selected;
    if (!first || !second || !duo) {
      return;
    }
    dispatch({ kind: 'play-duo', cardIds: [first, second] });
  };

  const restart = () => {
    setSelected([]);
    setDeclareOpen(false);
    setError('');
    newGame();
  };

  const hint = (() => {
    if (state.phase === 'turn-draw') {
      return publicState.deckCount > 0 || !pilesEmpty[0] || !pilesEmpty[1]
        ? '点击牌库抽 2 选 1，或点击弃牌堆取顶牌'
        : '没有牌可拿了，结束本回合';
    }
    if (state.phase === 'turn-action') {
      if (selected.length === 2) {
        return duo ? '这两张可以打对子' : '这两张不能配对';
      }
      return '点击手牌选择两张，凑对子';
    }
    if (state.phase === 'pending-crab') {
      return '螃蟹对子：翻看一个弃牌堆并挑一张';
    }
    if (state.phase === 'turn-choice') {
      return '从两张里保留一张';
    }
    return '';
  })();

  const phaseLabel =
    state.phase === 'turn-draw'
      ? '拿牌'
      : state.phase === 'turn-choice'
        ? '选牌'
        : state.phase === 'turn-action'
          ? '行动'
          : state.phase === 'pending-crab'
            ? '翻堆'
            : state.phase === 'round-end'
              ? '结算'
              : '终局';

  const turnText =
    state.phase === 'round-end' || state.phase === 'game-over'
      ? '本轮结束'
      : myLastChance
        ? `LAST CHANCE · ${me?.name ?? '你'} 的最后回合`
        : `${me?.name ?? '你'} 的回合`;

  return (
    <div className="game-table desk-scene">
      <header className="gt-top">
        <a className="gt-back" href="#/">
          ← {UI.backHome}
        </a>
        <div className="gt-room">
          本地试玩 · 第 <b>{state.round}</b> 轮 · 牌库 <b>{publicState.deckCount}</b> ·{' '}
          {playerCount} 人
        </div>
        <div className="gt-tools">
          <button
            type="button"
            className="theme-switch__trigger"
            aria-label="新局"
            title="新局"
            onClick={() => {
              if (window.confirm('重新开始一局？')) {
                restart();
              }
            }}
          >
            ↻
          </button>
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

      <div className="gt-main">
        <div className="gt-left">
          <div className="gt-seats">
            {opponents.map((player) => (
              <SeatCard key={player.seat} player={player} isTurn={false} />
            ))}
          </div>

          <div className="gt-center">
            <div className="gt-pairs">
              <span className="gt-pairs__label">我的对子</span>
              {chunk(myTable, 2).map((pair, index) => (
                <span className="gt-pair" key={index}>
                  {pair.map((card) => (
                    <CardView
                      key={card.cardId}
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
              <PileView
                card={publicState.discards[0]}
                label="弃牌堆 · 壹"
                clickable={canDraw}
                disabled={pilesEmpty[0]}
                onClick={() => dispatch({ kind: 'take-discard', pile: 0 })}
              />
              <DeckPile
                count={publicState.deckCount}
                clickable={canDraw && publicState.deckCount > 0}
                onClick={() => dispatch({ kind: 'draw-deck' })}
              />
              <PileView
                card={publicState.discards[1]}
                label="弃牌堆 · 贰"
                clickable={canDraw}
                disabled={pilesEmpty[1]}
                onClick={() => dispatch({ kind: 'take-discard', pile: 1 })}
              />
            </div>
          </div>

          <div className="gt-bottom">
            <div className="gt-status">
              <div className="gt-turn">
                <i />
                {turnText}
              </div>
              <div className="gt-score">
                <b>{myScore.cardPoints}</b>
                <small>卡牌分</small>
                <span>颜色 +{myScore.colorBonus} · 仅 LAST CHANCE</span>
              </div>
            </div>
            <HandFan cards={myCards} selectedIds={selected} onToggle={toggleCard} />
            <div className="gt-bottomline">
              <div className="gt-hint">{myCards.length === 0 ? '暂无手牌' : hint}</div>
              <div className="gt-actions">
                {state.phase === 'turn-action' && (
                  <>
                    <button
                      type="button"
                      className="paper-btn paper-btn--ghost"
                      onClick={() => dispatch({ kind: 'end-turn' })}
                    >
                      结束回合
                    </button>
                    {duo && (
                      <button type="button" className="paper-btn" onClick={playDuo}>
                        打对子
                      </button>
                    )}
                    {privateState.legalActions.includes('declare') && (
                      <button
                        type="button"
                        className="paper-btn paper-btn--seal"
                        onClick={() => setDeclareOpen(true)}
                      >
                        宣言 {myScore.cardPoints} 分
                      </button>
                    )}
                  </>
                )}
                {state.phase === 'turn-draw' &&
                  privateState.legalActions.includes('end-turn') && (
                    <button
                      type="button"
                      className="paper-btn paper-btn--ghost"
                      onClick={() => dispatch({ kind: 'end-turn' })}
                    >
                      结束回合
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>

        <aside className="gt-journal">
          <h2>对局信息</h2>
          <div className="gt-journal__item">
            <b>轮次</b> 第 {state.round} 轮
          </div>
          <div className="gt-journal__item">
            <b>阶段</b> {phaseLabel}
          </div>
          <div className="gt-journal__item">
            <b>当前</b> {me?.name ?? ''}
          </div>
          <div className="gt-journal__item">
            <b>牌库</b> {publicState.deckCount} 张
          </div>
          <div className="gt-journal__item">
            <b>提示</b> {hint}
          </div>
        </aside>
      </div>

      <CompassMark />

      {state.phase === 'turn-choice' && privateState.drawnChoices && (
        <DrawChoiceSheet
          choices={privateState.drawnChoices}
          pilesEmpty={pilesEmpty}
          onChoose={(cardId, pile) => dispatch({ kind: 'choose-keep', cardId, pile })}
        />
      )}
      {state.phase === 'pending-crab' && (
        <CrabSheet
          options={privateState.crabOptions}
          pilesEmpty={pilesEmpty}
          onOpen={(pile) => dispatch({ kind: 'crab-open', pile })}
          onPick={(cardId) => dispatch({ kind: 'crab-pick', cardId })}
        />
      )}
      {declareOpen && (
        <DeclareSheet
          score={myScore.cardPoints}
          onDeclare={(mode) => {
            setDeclareOpen(false);
            dispatch({ kind: 'declare', mode });
          }}
          onCancel={() => setDeclareOpen(false)}
        />
      )}
      {state.phase === 'round-end' && publicState.roundResult && (
        <RoundResultSheet
          result={publicState.roundResult}
          declarerSeat={state.declared?.seat ?? null}
          onNext={() => dispatch({ kind: 'next-round' })}
        />
      )}
      {state.phase === 'game-over' && (
        <GameOverSheet
          winner={
            publicState.players.find((player) => player.seat === state.winnerSeat) ?? null
          }
          players={publicState.players}
          onRestart={restart}
        />
      )}
      {rulesOpen && <RulesSheet onClose={() => setRulesOpen(false)} />}
      {error && (
        <div className="gt-toast" role="status">
          {error}
        </div>
      )}
    </div>
  );
}