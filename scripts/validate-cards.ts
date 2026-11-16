import {
  CARDS,
  CARD_COLORS,
  CARD_TYPES,
  COLOR_QUOTA,
  TYPE_META,
} from '../src/core/cards';

let failed = false;

function check(condition: boolean, message: string): void {
  if (condition) {
    console.log(`✓ ${message}`);
  } else {
    console.error(`✗ ${message}`);
    failed = true;
  }
}

check(CARDS.length === 58, `总张数 58（实际 ${CARDS.length}）`);

const ids = new Set(CARDS.map((card) => card.cardId));
check(ids.size === CARDS.length, '卡牌 id 唯一');

for (const type of CARD_TYPES) {
  const count = CARDS.filter((card) => card.type === type).length;
  check(count === TYPE_META[type].total, `${type} 数量 ${TYPE_META[type].total}（实际 ${count}）`);
}

for (const color of CARD_COLORS) {
  const count = CARDS.filter((card) => card.color === color).length;
  check(count === COLOR_QUOTA[color], `${color} 数量 ${COLOR_QUOTA[color]}（实际 ${count}）`);
}

const mermaids = CARDS.filter((card) => card.type === 'mermaid');
check(
  mermaids.every((card) => card.color === 'white'),
  '美人鱼全部为白色',
);

if (failed) {
  console.error('卡表校验失败');
  process.exit(1);
}

console.log('卡表校验通过（黑色 7 张为暂定口径，待实体卡核对）');
