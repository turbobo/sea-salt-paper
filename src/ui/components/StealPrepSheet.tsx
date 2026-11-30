import { Sheet } from './TableSheets';
import type { StealIntroRole } from '../steal-novice';

export function StealPrepSheet({
  role,
  reveal,
  onStart,
}: {
  role: StealIntroRole;
  reveal: 'veil' | 'open';
  onStart: () => void;
}) {
  const isThief = role === 'thief';
  const mode = reveal === 'veil' ? '牌背模式' : '明牌模式';
  return (
    <Sheet onEscape={onStart}>
      <div className="steal-prep">
        <div className="steal-prep__eyebrow">
          {isThief ? '第一次偷牌' : '第一次被偷'} · 新手提示
        </div>
        <h3>{isThief ? '你打出了偷牌对子' : '你被偷牌对子选中了'}</h3>
        <p className="sheet-hint">
          {isThief
            ? '你已经选好目标。鲨鱼 + 游泳者会从对手手里拿走 1 张；对方先整理并封牌，你才能悬起一张。'
            : '对手打出了鲨鱼 + 游泳者，会从你手里拿走 1 张。先整理顺序，再封牌；封牌后不能再改。'}
        </p>
        <ul className="steal-prep__list">
          <li>
            <b>{mode}</b>
            {isThief
              ? reveal === 'veil'
                ? '：你只看牌背，悬起后再确认才真的拿走。'
                : '：双方都能看到牌面，确认后拿走。'
              : reveal === 'veil'
                ? '：对方只看牌背，不知道每张是什么。'
                : '：对方能看到你的牌面，确认后拿走。'}
          </li>
          <li>
            <b>超时</b>
            {isThief ? '：未确认会自动选一张。' : '：未封牌会自动封牌。'}
          </li>
          <li>
            <b>隐私</b>：只有你们两人看到被拿走的牌；旁观者只看到动作和手牌数变化。
          </li>
          <li>
            <b>表情</b>：只影响气氛，不改变偷牌结果。
          </li>
        </ul>
        <button type="button" className="paper-btn steal-prep__start" onClick={onStart}>
          知道了，开始
        </button>
      </div>
    </Sheet>
  );
}
