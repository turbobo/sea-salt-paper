const ERROR_MESSAGES: Record<string, string> = {
  'not in draw phase': '现在不是拿牌阶段',
  'deck is empty': '牌库已经空了',
  'failed to draw': '抽牌失败，请重试',
  'discard pile is empty': '这个弃牌堆是空的',
  'not choosing a card': '请先选择一张要保留的牌',
  'card not in drawn choices': '这张牌不在刚才的候选里',
  'not in action phase': '现在不是行动阶段',
  'duo requires two different cards': '对子需要两张不同的牌',
  'cards not in hand': '手牌状态已变化，请重新选择',
  'cards do not form a duo': '这两张牌不能组成对子',
  'not resolving a crab duo': '当前不是螃蟹对子结算',
  'pile already opened': '这个弃牌堆已经打开过了',
  'no opened discard pile': '请先打开一个弃牌堆',
  'card not in opened pile': '这张牌不在翻开的弃牌堆里',
  'failed to take card': '取牌失败，请重试',
  'cannot declare now': '当前不能宣言',
  'cannot declare during last chance': 'LAST CHANCE 阶段不能再次宣言',
  'need at least 7 card points': '卡牌分不足 7 分，不能宣言',
  'cannot end turn now': '当前不能结束回合',
  'must take a card first': '请先拿牌',
  'round is not over': '本轮还没有结束',
  'unknown action': '这个操作不可用',
  'game is over': '对局已经结束',
  'wait for your turn': '现在轮到电脑行动',
};

export function toUserError(error: string | undefined): string {
  if (!error) {
    return '操作没有完成，请重试';
  }
  return ERROR_MESSAGES[error] ?? '操作没有完成，请重试';
}