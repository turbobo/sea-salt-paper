import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CardColor, CardRef, CardType } from '../../core/cards';
import type { PepperState, PublicPlayer, RoundResult } from '../../core/types';
import {
  AngelfishSheet,
  CoralShellSheet,
  CrabSheet,
  RodeoStealSheet,
  RodeoSwapSheet,
  SharkTargetSheet,
  RoundResultSheet,
} from '../components/TableSheets';
import { StealPrepSheet } from '../components/StealPrepSheet';
import { RulesContent } from '../components/RulesContent';

let seq = 0;
function card(type: CardType, color: CardColor = 'deepBlue'): CardRef {
  seq += 1;
  return { cardId: `${type}_ui${seq}`, type, color };
}

function publicPlayer(seat: number, name: string): PublicPlayer {
  return {
    seat,
    name,
    handCount: 0,
    table: [],
    revealedHand: [],
    score: 0,
    connected: true,
    protected: false,
    coralShells: 0,
  };
}

const pepper: PepperState = {
  active: null,
  deck: [],
  discard: [],
  owners: [null, null],
  pendingChoice: null,
  lastAward: { eventId: 'kraken', seat: 0 },
};

const result: RoundResult = {
  round: 1,
  reason: 'stop',
  enderSeat: 0,
  entries: [
    {
      seat: 0,
      name: '你',
      cardPoints: 8,
      colorBonus: 2,
      total: 8,
      breakdown: {
        collection: 4,
        pairs: 1,
        multipliers: 0,
        mermaids: 0,
        starfish: 0,
        cardPoints: 8,
        colorBonus: 2,
        colorCounts: {} as never,
        mermaidColors: [],
      },
      scoreBefore: 0,
      scoreAfter: 8,
    },
    {
      seat: 1,
      name: '阿福',
      cardPoints: 3,
      colorBonus: 1,
      total: 3,
      breakdown: {
        collection: 2,
        pairs: 1,
        multipliers: 0,
        mermaids: 0,
        starfish: 0,
        cardPoints: 3,
        colorBonus: 1,
        colorCounts: {} as never,
        mermaidColors: [],
      },
      scoreBefore: 0,
      scoreAfter: 3,
    },
  ],
};

describe('Extra UI sheets', () => {
  it('renders the water rodeo swap and steal sheets', () => {
    const hand = [card('crab')];
    const targetHand = [card('shell', 'green')];
    const swap = renderToStaticMarkup(
      <RodeoSwapSheet
        targetName="阿福"
        targetHand={targetHand}
        hand={hand}
        onSwap={() => {}}
      />,
    );
    expect(swap).toContain('水上竞技 · 交换手牌');
    expect(swap).toContain('阿福');
    expect(swap).toContain('壳');

    const steal = renderToStaticMarkup(
      <RodeoStealSheet
        targetName="阿福"
        groups={[[card('boat'), card('boat')]]}
        onSteal={() => {}}
      />,
    );
    expect(steal).toContain('水上竞技 · 夺取对子');
    expect(steal).toContain('船');
  });

  it('renders angelfish, coral and hermit crab prompts', () => {
    const angelfish = renderToStaticMarkup(
      <AngelfishSheet
        tops={[card('crab', 'green'), card('fish', 'green')]}
        onPick={() => {}}
      />,
    );
    expect(angelfish).toContain('神仙鱼');
    expect(angelfish).toContain('必须拿走');

    const coral = renderToStaticMarkup(
      <CoralShellSheet shells={[card('shell')]} onPlace={() => {}} onCancel={() => {}} />,
    );
    expect(coral).toContain('珊瑚礁');
    expect(coral).toContain('免疫');

    const hermit = renderToStaticMarkup(
      <CrabSheet
        options={null}
        pilesEmpty={[false, false]}
        crab={{ bothPiles: true, pickedFirst: false }}
        onOpen={() => {}}
        onPick={() => {}}
      />,
    );
    expect(hermit).toContain('寄居蟹');
    expect(hermit).toContain('各取 1 张');
  });

  it('renders pepper award and keep choice in the round result', () => {
    const markup = renderToStaticMarkup(
      <RoundResultSheet
        result={result}
        target={40}
        declarerSeat={0}
        playerCount={2}
        nextStarterName="阿福"
        viewSeat={0}
        players={[publicPlayer(0, '你'), publicPlayer(1, '阿福')]}
        readySeats={[]}
        isHost
        requiresHandoff={false}
        pepper={{
          ...pepper,
          owners: ['kraken', null],
          pendingChoice: { seat: 0, options: ['kraken', 'tornado'] },
        }}
        onPepperKeep={() => {}}
        onReady={() => {}}
        onReadyAll={() => {}}
        onForceNext={() => {}}
      />,
    );
    expect(markup).toContain('事件卡 · 海妖');
    expect(markup).toContain('只能保留 1 张');
    expect(markup).toContain('龙卷风');
  });

  it('lets the hotseat device resolve a pepper choice for another seat', () => {
    const markup = renderToStaticMarkup(
      <RoundResultSheet
        result={result}
        target={40}
        declarerSeat={0}
        playerCount={2}
        nextStarterName="阿福"
        viewSeat={1}
        players={[publicPlayer(0, '你'), publicPlayer(1, '阿福')]}
        readySeats={[]}
        isHost
        requiresHandoff
        pepper={{
          ...pepper,
          owners: ['kraken', null],
          pendingChoice: { seat: 0, options: ['kraken', 'tornado'] },
        }}
        onPepperKeep={() => {}}
        onReady={() => {}}
        onReadyAll={() => {}}
        onForceNext={() => {}}
      />,
    );
    expect(markup).toContain('你 同时获得两张事件卡');
    expect(markup).toContain('龙卷风');
  });

  it('shows Extra chapters and 66 cards in the rules sheet', () => {
    const markup = renderToStaticMarkup(
      <RulesContent rules={{ extraSalt: true, extraPepper: true }} />,
    );
    expect(markup).toContain('Extra Salt · 扩展卡牌');
    expect(markup).toContain('Extra Pepper · 事件卡');
    expect(markup).toContain('66 张');
  });

  it('adapts shark target copy to random and ritual steal modes', () => {
    const rows = [
      { player: publicPlayer(1, '阿福') },
      { player: publicPlayer(2, '小美'), reason: '珊瑚护盾' },
    ];
    const random = renderToStaticMarkup(
      <SharkTargetSheet rows={rows} stealMode="random" onPick={() => {}} onCancel={() => {}} />,
    );
    expect(random).toContain('随机偷 1 张');
    expect(random).toContain('珊瑚护盾');
    expect(random).toContain('不可选');

    const veil = renderToStaticMarkup(
      <SharkTargetSheet rows={rows} stealMode="veil" onPick={() => {}} onCancel={() => {}} />,
    );
    expect(veil).toContain('进入偷牌仪式');
    expect(veil).toContain('只看牌背');
    expect(veil).not.toContain('随机偷 1 张');

    const open = renderToStaticMarkup(
      <SharkTargetSheet rows={rows} stealMode="open" onPick={() => {}} onCancel={() => {}} />,
    );
    expect(open).toContain('双方可见牌面');
  });

  it('renders role-aware first-time steal prep copy', () => {
    const thief = renderToStaticMarkup(
      <StealPrepSheet role="thief" reveal="veil" onStart={() => {}} />,
    );
    expect(thief).toContain('第一次偷牌');
    expect(thief).toContain('牌背模式');
    expect(thief).toContain('只有你们两人看到');

    const victim = renderToStaticMarkup(
      <StealPrepSheet role="victim" reveal="open" onStart={() => {}} />,
    );
    expect(victim).toContain('第一次被偷');
    expect(victim).toContain('明牌模式');
    expect(victim).toContain('未封牌会自动封牌');
  });
});