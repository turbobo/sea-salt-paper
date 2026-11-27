import type { PepperEventId } from './types';

export interface PepperEventMeta {
  id: PepperEventId;
  name: string;
  sign: '+' | '-';
  description: string;
}

export const PEPPER_EVENT_IDS: PepperEventId[] = [
  'hermit-crab',
  'sunfish',
  'water-rodeo',
  'dance-shells',
  'kraken',
  'tornado',
  'dance-mermaids',
  'treasure-chest',
  'diodon-fish',
  'angelfish',
  'dolphins',
  'coral-reef',
];

export const PEPPER_EVENTS: Record<PepperEventId, PepperEventMeta> = {
  'hermit-crab': {
    id: 'hermit-crab',
    name: '寄居蟹',
    sign: '-',
    description: '螃蟹对子：从两个弃牌堆各取 1 张。',
  },
  sunfish: {
    id: 'sunfish',
    name: '翻车鱼',
    sign: '-',
    description: '鱼对子：改为将牌库顶 2 张加入手牌。',
  },
  'water-rodeo': {
    id: 'water-rodeo',
    name: '水上竞技',
    sign: '-',
    description: '允许游泳者对子看手牌并交换；鲨鱼对子夺取对手已打出的对子。',
  },
  'dance-shells': {
    id: 'dance-shells',
    name: '贝壳之舞',
    sign: '-',
    description: '每张贝壳计 2 分。',
  },
  kraken: {
    id: 'kraken',
    name: '海妖',
    sign: '+',
    description: '每张章鱼计 1 分。',
  },
  tornado: {
    id: 'tornado',
    name: '龙卷风',
    sign: '+',
    description: '美人鱼不计分，但集齐 4 张仍立即获胜。',
  },
  'dance-mermaids': {
    id: 'dance-mermaids',
    name: '美人鱼之舞',
    sign: '-',
    description: '集齐 3 张美人鱼立即获胜。',
  },
  'treasure-chest': {
    id: 'treasure-chest',
    name: '宝箱',
    sign: '+',
    description: '宣言门槛改为 10 分。',
  },
  'diodon-fish': {
    id: 'diodon-fish',
    name: '河豚',
    sign: '+',
    description: '只能使用 LAST CHANCE，不能 STOP。',
  },
  angelfish: {
    id: 'angelfish',
    name: '神仙鱼',
    sign: '-',
    description: '回合结束时若两个弃牌堆顶同色，拿走其中一张。',
  },
  dolphins: {
    id: 'dolphins',
    name: '海豚',
    sign: '-',
    description: '弃掉收集卡时，从牌库顶抽 1 张加入手牌。',
  },
  'coral-reef': {
    id: 'coral-reef',
    name: '珊瑚礁',
    sign: '-',
    description: '可将一张贝壳面朝下放在面前，免疫攻击且该贝壳不计分。',
  },
};

export function pepperEventSign(id: PepperEventId): '+' | '-' {
  return PEPPER_EVENTS[id].sign;
}
