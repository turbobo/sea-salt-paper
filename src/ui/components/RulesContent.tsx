import { CardView } from './CardView';
import type { CardColor, CardType, GameRules } from '../../core/cards';
import { DECLARE_THRESHOLD, getTargetScore } from '../../core/engine';

const DUOS: readonly { cards: readonly [CardType, CardType]; color: CardColor; title: string; effect: string }[] = [
  { cards: ['crab', 'crab'], color: 'deepBlue', title: '两张螃蟹', effect: '翻看一个弃牌堆并取一张。取走原顶牌时公开牌面，取更深的牌时只公开动作。' },
  { cards: ['boat', 'boat'], color: 'lightBlue', title: '两张船', effect: '额外行动一次，可以叠加。最后机会期间只计对子分。' },
  { cards: ['fish', 'fish'], color: 'yellow', title: '两张鱼', effect: '从牌库顶抽一张，牌面只给本人看。' },
  { cards: ['shark', 'swimmer'], color: 'green', title: '鲨鱼 + 游泳者', effect: '从一个尚未摊牌的对手手里取一张。全桌能看到目标，只有相关玩家知道牌面。' },
];

const COLLECTIONS = [
  ['贝壳', [0, 2, 4, 6, 8, 10]],
  ['章鱼', [0, 3, 6, 9, 12]],
  ['企鹅', [1, 3, 5]],
  ['水手', [0, 5]],
] as const;

export function RulesContent({ rules }: { rules?: GameRules } = {}) {
  const cardCount = rules?.extraSalt ? 66 : 58;
  return (
    <div className="screen-rulebook">
      <section className="screen-rulebook__intro">
        <h2>一回合怎么打</h2>
        <ol className="screen-rule-steps">
          <li><b>拿牌</b><p>从牌库抽两张、留一张，也可以直接取任一弃牌堆顶牌。两堆只有一堆为空时，弃牌先补空堆。牌库只剩一张时直接拿入手牌。</p></li>
          <li><b>打对子（可选）</b><p>可以打出多组对子触发效果。每组值 1 分，留在手里或打到自己的桌面上都计分。</p></li>
          <li><b>宣言或结束回合</b><p>本轮卡牌分达到 {DECLARE_THRESHOLD} 分可宣言「停手」或「最后机会」。也可以结束回合，让下一位玩家行动。</p></li>
        </ol>
      </section>

      <section className="screen-rulebook__intro">
        <h2>怎么赢</h2>
        <p>任一玩家总分达到目标即触发终局结算，总分最高者获胜。若总分并列，比较最后一轮得分。</p>
        <dl className="screen-rule-goals">
          {[2, 3, 4].map((count) => (
            <div key={count}><dt>{count} 人局</dt><dd>{getTargetScore(count)} 分</dd></div>
          ))}
        </dl>
        <p>收齐 4 张美人鱼立即获胜{rules?.extraPepper ? '。「美人鱼之舞」生效时，收齐 3 张即胜。' : '。'}</p>
      </section>

      <details className="screen-disclosure">
        <summary>对子效果与牌面公开</summary>
        <div className="screen-rule-duos">
          {DUOS.map(({ cards, color, title, effect }) => (
            <div key={title}>
              <span aria-hidden="true">{cards.map((type, index) =>
                <CardView key={index} type={type} color={color} size="mini" compact num="" />,
              )}</span>
              <div><b>{title}</b><p>{effect}</p></div>
            </div>
          ))}
        </div>
        <p>打出的对子、弃掉的牌和弃牌堆顶牌公开。牌库和普通手牌只公开张数，已摊牌的手牌公开。</p>
      </details>

      <details className="screen-disclosure">
        <summary>卡牌分 · 收集、倍率与美人鱼</summary>
        <p>卡牌分由手牌和自己桌面上的牌共同计算。宣言门槛和最后机会的比较都使用这个分数。</p>
        <dl className="screen-rule-scores">
          {COLLECTIONS.map(([name, points]) => (
            <div key={name}><dt>{name}</dt><dd>{points.map((score, index) => <span key={index}>{index + 1} 张 <b>{score}</b></span>)}</dd></div>
          ))}
        </dl>
        <p><b>倍率卡</b>　灯塔每张船 +1，鱼群每张鱼 +1，企鹅群落每张企鹅 +2，船长每张水手 +3。倍率卡本身不计入对应类型的张数。</p>
        <p><b>美人鱼</b>　每张按一种颜色的张数得分，多张美人鱼选不同颜色。美人鱼本身是白色。例如两张美人鱼可按浅蓝 4 张、绿 3 张拿 7 分。</p>
      </details>

      <details className="screen-disclosure">
        <summary>轮末结算 · 停手与最后机会</summary>
        <p><b>停手（STOP）</b>　立即结算，每人把自己的卡牌分加到总分。</p>
        <p><b>最后机会（LAST CHANCE）</b>　宣言者摊牌，其他玩家各补一回合，再比较卡牌分。</p>
        <div className="screen-rule-table">
          <table>
            <thead><tr><th scope="col">比较结果</th><th scope="col">宣言者</th><th scope="col">其他玩家</th></tr></thead>
            <tbody>
              <tr><th scope="row">宣言者最高或并列</th><td>卡牌分 + 颜色奖励</td><td>颜色奖励</td></tr>
              <tr><th scope="row">有对手超过宣言者</th><td>颜色奖励</td><td>卡牌分</td></tr>
            </tbody>
          </table>
        </div>
        <p>颜色奖励等于自己最多那种颜色的张数，只在最后机会结算时发放。结算出的本轮得分才会计入总分。</p>
        <p>牌库耗尽时本轮得分为 0。下一轮把全部 {cardCount} 张牌收回重洗，清空手牌，由上轮结束者的左手玩家先手。</p>
      </details>

      {rules?.stealMode && rules.stealMode !== 'random' && (
        <details className="screen-disclosure">
          <summary>偷牌仪式 · 可选规则</summary>
          <ul className="rules-tips">
            <li>鲨鱼 + 游泳者不再立即随机抽牌，先由被偷者整理手牌，再由偷牌者悬起并确认。</li>
            <li>牌背模式：被偷者看牌面，偷牌者只看牌背；不改变随机分布，只增加仪式与表情互动。</li>
            <li>明牌模式：双方看牌面，偷牌者可以选最优；适合熟人社交，不建议竞技。</li>
            <li>被偷者可以发表情；超时会自动封牌/自动确认；本地热座需要交接设备。</li>
          </ul>
        </details>
      )}

      {rules?.extraSalt && (
        <details className="screen-disclosure">
          <summary>Extra Salt · 新增卡牌</summary>
          <ul className="rules-tips">
            <li>水母 + 游泳者：其他玩家下回合只能从牌库抽 1 张，不能打对子或宣言。</li>
            <li>龙虾 + 螃蟹：从牌库顶 5 张中选 1 张，其余放回牌库。</li>
            <li>螃蟹群：每张螃蟹额外 +1 分，但自身不计作螃蟹。</li>
            <li>海星：可与任意对子组成三人组，+2 分并取消该对子效果。</li>
            <li>海马：作为一张现有收集卡（贝壳/章鱼/企鹅/水手）计分，需已有至少 1 张真实收集卡。</li>
          </ul>
        </details>
      )}

      {rules?.extraPepper && (
        <details className="screen-disclosure">
          <summary>Extra Pepper · 事件卡</summary>
          <ul className="rules-tips">
            <li>每轮翻开 1 张事件，本轮对所有人生效；轮末按总分最高（＋）或最低（－）归属。</li>
            <li>并列时事件卡弃掉；持有者下轮独享效果，未保住排名则弃掉；每人最多持有 1 张。</li>
            <li>事件会修改对子效果、计分、宣言门槛或回合结束方式；顶部事件条与本页说明可随时核对。</li>
            <li>美人鱼之舞：3 张美人鱼即胜；龙卷风：美人鱼不计分但 4 张仍胜；河豚：本轮不能 STOP。</li>
            <li>珊瑚礁：可把一张贝壳面朝下放作护盾，免疫偷牌/水母封锁/水上竞技；该贝壳不计分。</li>
          </ul>
        </details>
      )}
    </div>
  );
}
