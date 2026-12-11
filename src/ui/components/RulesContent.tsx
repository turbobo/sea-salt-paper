import { CardView } from './CardView';
import type { CardColor, CardType, GameRules } from '../../core/cards';
import { EXTRA_SALT_CARDS } from '../../core/cards';
import { PEPPER_EVENTS, PEPPER_EVENT_IDS } from '../../core/pepper';
import { CARD_NAMES } from '../i18n/strings.zh';

function Mini({ type, color }: { type: CardType; color: CardColor }) {
  return <CardView type={type} color={color} size="mini" compact num="" />;
}

function MermaidExample() {
  return (
    <div className="rules-mermaid__cards" aria-hidden="true">
      {[0, 1, 2, 3].map((index) => (
        <Mini key={`fish-${index}`} type="fish" color="lightBlue" />
      ))}
      {[0, 1, 2].map((index) => (
        <Mini key={`shell-${index}`} type="shell" color="green" />
      ))}
      {[0, 1].map((index) => (
        <Mini key={`mermaid-${index}`} type="mermaid" color="white" />
      ))}
    </div>
  );
}

const EXTRA_GLYPHS: Partial<Record<CardType, string>> = {
  jellyfish: '水',
  lobster: '龙',
  castOfCrabs: '蟹',
  starfish: '星',
  seahorse: '马',
};

const EXTRA_SALT_GUIDE: Array<{ type: CardType; effect: string }> = [
  { type: 'jellyfish', effect: '与游泳者成对：对手下回合只能抽 1 张，且不能打对子或宣言。' },
  { type: 'lobster', effect: '与螃蟹成对：从牌库顶 5 张中选 1 张，其余放回牌库。' },
  { type: 'castOfCrabs', effect: '每张螃蟹额外 +1 分；自身不计作螃蟹。' },
  { type: 'starfish', effect: '与任意对子组成三人组：+2 分，并取消该对子效果。' },
  { type: 'seahorse', effect: '当作一张已有收集卡计分（需已有至少 1 张真实收集卡）。' },
];

export function RulesContent({ rules, catalog = false }: { rules?: GameRules; catalog?: boolean } = {}) {
  const cardCount = rules?.extraSalt ? 66 : 58;
  const mermaidWin = rules?.extraPepper
    ? '常规 4 张；「美人鱼之舞」生效时 3 张即胜'
    : '4 张';
  return (
    <div className="rules-content">
      <section className="rules-section">
        <h2>一句话玩法</h2>
        <p>
          每回合拿一张牌，凑对子触发效果，把手牌和面前的对子攒到 7 分以上，
          然后决定：安全停手，还是赌一把「我的分最高」。
        </p>
      </section>

      <section className="rules-section">
        <h2>胜负目标</h2>
        <div className="rules-goal">
          <div>
            <b>2 人</b>
            <span>先到 40 分</span>
          </div>
          <div>
            <b>3 人</b>
            <span>先到 35 分</span>
          </div>
          <div>
            <b>4 人</b>
            <span>先到 30 分</span>
          </div>
          <div className="rules-goal__special">
            <b>{rules?.extraPepper ? '3 / 4 张美人鱼' : '4 张美人鱼'}</b>
            <span>立即获胜</span>
          </div>
        </div>
      </section>

      <section className="rules-section">
        <h2>你的回合 · 三步</h2>
        <div className="rule-steps">
          <div className="rule-step">
            <span className="rule-step__num">1</span>
            <h3>拿一张牌</h3>
            <p>
              从牌库顶抽两张，留一张、另一张弃到任意弃牌堆；
              或直接取任意弃牌堆的顶牌。牌库只剩 1 张时只抽这 1 张，不弃牌。
              两张候选和保留牌不公开；弃掉的牌和弃牌堆顶公开。
            </p>
          </div>
          <div className="rule-step">
            <span className="rule-step__num">2</span>
            <h3>打对子（可选）</h3>
            <p>
              凑齐对子可以打出触发效果。对子本身每对 1 分，
              留在手里也计分，打出只是为了效果。
            </p>
          </div>
          <div className="rule-step">
            <span className="rule-step__num">3</span>
            <h3>宣言或结束</h3>
            <p>
              卡牌分达到 7 分，可以 STOP 或 LAST CHANCE；
              否则轮到下一位玩家。
            </p>
          </div>
        </div>
      </section>

      <section className="rules-section">
        <h2>牌会去哪里</h2>
        <p>手牌和桌面的牌都计分；区别是是否公开、是否触发效果。</p>
        <div className="rule-zones">
          <div className="rule-zone is-deck">
            <b>牌库</b>
            <span>背面朝下，只显示剩余张数；抽 2 张选 1 张。</span>
            <em>隐藏</em>
          </div>
          <div className="rule-zone is-discard">
            <b>两个弃牌堆</b>
            <span>只公开顶牌；取顶牌入手，或把另一张弃到这里。</span>
            <em>公开顶牌</em>
          </div>
          <div className="rule-zone is-hand">
            <b>手牌</b>
            <span>只有你能看；收集、倍率、美人鱼都留在这里，结算计分。</span>
            <em>隐藏 · 计分</em>
          </div>
          <div className="rule-zone is-table">
            <b>我的桌面</b>
            <span>打出的对子放到自己面前；公开，仍然计分。</span>
            <em>公开 · 计分</em>
          </div>
        </div>
        <p className="rule-zone__flow">
          手牌 → 打出对子 → 我的桌面；抽牌/弃牌 → 弃牌堆。
        </p>
      </section>

      <section className="rules-section">
        <h2>拿牌与公开性</h2>
        <p>
          行动公开不等于牌面公开。所有抽牌、取牌、偷牌按这张表显示：
        </p>
        <table className="rule-table rule-public-table">
          <thead>
            <tr>
              <th>操作</th>
              <th>行动 / 来源</th>
              <th>牌面</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>牌库抽 2 选 1</td>
              <td><span className="rule-public-tag is-public">公开</span></td>
              <td>
                <span className="rule-public-tag is-private">不公开</span>
                <span className="rule-public-note">候选和保留牌只给本人</span>
              </td>
            </tr>
            <tr>
              <td>牌库最后 1 张</td>
              <td><span className="rule-public-tag is-public">公开</span></td>
              <td>
                <span className="rule-public-tag is-private">不公开</span>
                <span className="rule-public-note">直接入手，不弃牌</span>
              </td>
            </tr>
            <tr>
              <td>取弃牌堆顶</td>
              <td><span className="rule-public-tag is-public">公开</span></td>
              <td>
                <span className="rule-public-tag is-public">公开</span>
                <span className="rule-public-note">顶牌本来就看得到；标明壹/贰</span>
              </td>
            </tr>
            <tr>
              <td>抽 2 后弃 1</td>
              <td><span className="rule-public-tag is-public">公开</span></td>
              <td>
                <span className="rule-public-tag is-public">公开</span>
                <span className="rule-public-note">牌名、颜色、弃到哪一堆</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p className="rule-public-foot">
          开局手牌只公开张数；轮末所有人亮牌。牌库顺序、手牌内容、弃牌堆非顶牌始终非公开。
          对子的抽/取/偷公开性见下方「四种对子」。
        </p>
      </section>

      <section className="rules-section">
        <h2>四种对子</h2>
        <div className="rule-duos">
          <div className="rule-duo">
            <div className="rule-duo__cards">
              <Mini type="crab" color="deepBlue" />
              <Mini type="crab" color="deepBlue" />
            </div>
            <div>
              <b>螃蟹 ×2</b>
              <p>
                选一个弃牌堆翻看（翻的是壹/贰公开），挑 1 张入手。
                取到原顶牌或该堆唯一一张时牌面公开；取到更深处的牌不公开。
              </p>
            </div>
          </div>
          <div className="rule-duo">
            <div className="rule-duo__cards">
              <Mini type="boat" color="lightBlue" />
              <Mini type="boat" color="lightBlue" />
            </div>
            <div>
              <b>船 ×2</b>
              <p>立即获得一个额外回合，可以叠加（LAST CHANCE 阶段除外）。</p>
            </div>
          </div>
          <div className="rule-duo">
            <div className="rule-duo__cards">
              <Mini type="fish" color="yellow" />
              <Mini type="fish" color="yellow" />
            </div>
            <div>
              <b>鱼 ×2</b>
              <p>从牌库顶抽 1 张入手；牌面不公开。</p>
            </div>
          </div>
          <div className="rule-duo">
            <div className="rule-duo__cards">
              <Mini type="shark" color="gray" />
              <Mini type="swimmer" color="green" />
            </div>
            <div>
              <b>鲨鱼 + 游泳者</b>
              <p>
                从任一对手手中随机偷 1 张；目标和手牌变化公开，偷到的牌面不公开；已摊牌的对手受保护。
                若没有可偷目标，仍可打出，偷牌效果跳过。
              </p>
            </div>
          </div>
        </div>
        <p className="rule-public-intro">
          <b>对子取牌公开性</b>：打出对子本身公开；抽、取、偷到的牌按下面标注。
        </p>
        <table className="rule-table rule-public-table rule-public-table--duos">
          <thead>
            <tr>
              <th>对子</th>
              <th>公开</th>
              <th>不公开</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>螃蟹 ×2</td>
              <td>
                <span className="rule-public-tag is-public">公开</span>
                <span className="rule-public-note">翻堆壹/贰、取走动作；取到原顶牌/唯一牌时的牌面</span>
              </td>
              <td>
                <span className="rule-public-tag is-private">不公开</span>
                <span className="rule-public-note">从更深位置取到的牌面</span>
              </td>
            </tr>
            <tr>
              <td>鱼 ×2</td>
              <td>
                <span className="rule-public-tag is-public">公开</span>
                <span className="rule-public-note">出对子、抽 1 张动作、手牌 +1</span>
              </td>
              <td>
                <span className="rule-public-tag is-private">不公开</span>
                <span className="rule-public-note">抽到的牌面</span>
              </td>
            </tr>
            <tr>
              <td>鲨鱼 + 游泳者</td>
              <td>
                <span className="rule-public-tag is-public">公开</span>
                <span className="rule-public-note">出对子、偷牌目标、手牌变化</span>
              </td>
              <td>
                <span className="rule-public-tag is-private">不公开</span>
                <span className="rule-public-note">偷到的牌面</span>
              </td>
            </tr>
            <tr>
              <td>船 ×2</td>
              <td>
                <span className="rule-public-tag is-public">公开</span>
                <span className="rule-public-note">出对子、额外回合</span>
              </td>
              <td>
                <span className="rule-public-note">无抽 / 取牌</span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="rules-section">
        <h2>收集卡</h2>
        <p>同一种收集卡越多分越高，1 张往往不得分，攒齐才有收益。</p>
        <table className="rule-table">
          <thead>
            <tr>
              <th>类型</th>
              <th>1 张</th>
              <th>2 张</th>
              <th>3 张</th>
              <th>4 张</th>
              <th>5 张</th>
              <th>6 张</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>贝壳</td>
              <td>0</td>
              <td>2</td>
              <td>4</td>
              <td>6</td>
              <td>8</td>
              <td>10</td>
            </tr>
            <tr>
              <td>章鱼</td>
              <td>0</td>
              <td>3</td>
              <td>6</td>
              <td>9</td>
              <td>12</td>
              <td>—</td>
            </tr>
            <tr>
              <td>企鹅</td>
              <td>1</td>
              <td>3</td>
              <td>5</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
            </tr>
            <tr>
              <td>水手</td>
              <td>0</td>
              <td>5</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="rules-section">
        <h2>倍增卡</h2>
        <p>每张卡给对应的收集类型加分，但它们自己不算作该类型。</p>
        <div className="rule-multipliers">
          <div>
            <Mini type="lighthouse" color="orange" />
            <b>灯塔</b>
            <p>每张船 +1</p>
          </div>
          <div>
            <Mini type="shoal" color="deepBlue" />
            <b>鱼群</b>
            <p>每张鱼 +1</p>
          </div>
          <div>
            <Mini type="colony" color="lightBlue" />
            <b>企鹅群落</b>
            <p>每张企鹅 +2</p>
          </div>
          <div>
            <Mini type="captain" color="black" />
            <b>船长</b>
            <p>每张水手 +3</p>
          </div>
        </div>
      </section>

      <section className="rules-section">
        <h2>美人鱼与颜色奖励</h2>
        <div className="rules-mermaid">
          <MermaidExample />
          <div className="rules-mermaid__text">
            <p>
              每张美人鱼按「一种颜色的张数」计分，多张美人鱼取不同颜色。
              上例是浅蓝 4 张 + 绿 3 张 + 2 张美人鱼：
              <b> 4 + 3 = 7 分</b>。
            </p>
            <p>
              美人鱼本身算白色。获胜所需美人鱼：{mermaidWin}。
              颜色奖励 = 你最多那种颜色的张数，只在 LAST CHANCE 结算时发放。
            </p>
          </div>
        </div>
      </section>

      <section className="rules-section">
        <h2>怎么结束本轮</h2>
        <div className="rule-declare">
          <div>
            <b>STOP（停手）</b>
            <p>立即结束本轮。所有人摊牌，只计卡牌分，没有颜色奖励。</p>
          </div>
          <div>
            <b>LAST CHANCE（最后机会）</b>
            <p>
              先摊牌，其他玩家各补一个回合，然后比较卡牌分。补的这一回合里船对不再给额外回合，
              其余卡牌效果照常执行。
            </p>
          </div>
        </div>
        <table className="rule-table">
          <thead>
            <tr>
              <th>比较结果</th>
              <th>宣言者</th>
              <th>其他玩家</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>宣言者 ≥ 每个对手</td>
              <td>卡牌分 + 颜色奖励</td>
              <td>仅颜色奖励</td>
            </tr>
            <tr>
              <td>有对手更高</td>
              <td>仅颜色奖励</td>
              <td>卡牌分</td>
            </tr>
          </tbody>
        </table>
        <p className="rule-loop__note">
          LAST CHANCE 期间的效果：船对只计对子分、<b>不触发额外回合</b>；鱼对抽 1 张、螃蟹对翻堆取牌、
          鲨鱼/游泳者偷 1 张照常执行——但偷牌<b>只能偷尚未摊牌的玩家</b>，宣言者已摊牌，不能再被偷；
          收集、倍率与美人鱼正常计分。每位其他玩家只补一个回合，回合结束即进入结算（宣言者本人不再行动）。
        </p>
      </section>

      <section className="rules-section">
        <h2>多轮与终局</h2>
        <div className="rule-loop">
          <div className="rule-loop__step">
            <span>1</span>
            <b>每回合</b>
            <p>拿牌 → 可选打对子 → 结束，手牌和桌面一起攒卡牌分。</p>
          </div>
          <div className="rule-loop__step">
            <span>2</span>
            <b>宣言</b>
            <p>卡牌分达到 7 分，可选 STOP 或 LAST CHANCE。</p>
          </div>
          <div className="rule-loop__step">
            <span>3</span>
            <b>结算累计</b>
            <p>本轮得分加到总分；下一轮由上一轮结束者左手先手。</p>
          </div>
          <div className="rule-loop__step is-end">
            <span>4</span>
            <b>终局</b>
            <p>本轮结束后有人达到目标分，或美人鱼达标立即获胜（{mermaidWin}）。</p>
          </div>
        </div>
        <p className="rule-loop__note">
          目标分按人数：2 人 40 分、3 人 35 分、4 人 30 分。最高分相同则比较最后一轮得分。
        </p>
        <div className="rule-reset">
          <div className="rule-reset__item">
            <b>普通轮次结束</b>
            <p>
              手牌、桌面、两个弃牌堆和牌库全部收回洗混，重新翻两个弃牌堆；所有人清空手牌，上一轮结束者左手先手。
            </p>
          </div>
          <div className="rule-reset__item">
            <b>牌库耗尽</b>
            <p>
              本轮所有人不计分，但下一轮仍会把全部 {cardCount} 张牌收回洗混，不是只洗牌库。
            </p>
          </div>
          <div className="rule-reset__item is-end">
            <b>整局结束</b>
            <p>
              累计分达到目标，或美人鱼达标立即获胜（{mermaidWin}）；房主在终局面板点「再来一局」才会重置分数、轮次和整副牌。
            </p>
          </div>
        </div>
      </section>

      <section className="rules-section">
        <h2>规则速查 · 容易记错</h2>
        <ul className="rules-tips">
          <li>7 分门槛只算卡牌分，不含颜色奖励。</li>
          <li>STOP 没有颜色奖励；只有 LAST CHANCE 才涉及颜色奖励。</li>
          <li>对子不打出也计分，打出去只是为了触发效果并公开。</li>
          <li>打出的对子放在自己面前，仍然计分，不进弃牌堆。</li>
          <li>倍增卡不算对应的收集类型（灯塔不算船、鱼群不算鱼……）。</li>
          <li>牌库耗尽时本轮立即结束，所有人不计分。</li>
          <li>弃牌堆只能看顶牌；只有螃蟹对子可以翻看整堆，取到顶牌时牌面仍公开。</li>
          <li>偷牌只能选尚未摊牌的玩家；LAST CHANCE 中宣言者已摊牌，不能再被偷。</li>
          <li>牌库只剩 1 张时直接入手，不触发“抽二弃一”。</li>
          <li>牌库抽牌、鱼抽、偷牌、螃蟹深处牌的牌面不公开；弃牌堆顶、弃牌、打出对子和轮末亮牌公开。</li>
          <li>一回合可打多组对子；船对可叠加额外回合，但 LAST CHANCE 阶段的船对不给额外回合，其他效果（鱼抽、螃蟹取牌、偷牌）仍照常生效。</li>
          <li>每轮结束所有牌洗回；上一轮结束者的左手玩家先手。</li>
          <li>开局没有手牌，首回合直接拿牌。</li>
          <li>美人鱼算白色；获胜所需美人鱼：{mermaidWin}。</li>
          <li>最高分相同，比较最后一轮得分，高者胜。</li>
          <li>每轮结束都洗全部 {cardCount} 张牌；牌库耗尽只作废本轮，下一轮照样重洗；整局结束由房主点「再来一局」才重置。</li>
        </ul>
      </section>

      {rules?.stealMode && rules.stealMode !== 'random' && (
        <section className="rules-section">
          <h2>偷牌仪式 · 牌背</h2>
          <ul className="rules-tips">
            <li>鲨鱼 + 游泳者不再立即随机抽牌，先由被偷者整理手牌，再由偷牌者悬起并确认。</li>
            <li>牌背模式：被偷者看牌面，偷牌者只看牌背；不改变随机分布，只增加仪式与表情互动。</li>
            <li>被偷者可以发表情；超时会自动封牌/自动确认；本地热座需要交接设备。</li>
          </ul>
        </section>
      )}

      {(rules?.extraSalt || catalog) && (
        <section className="rules-section">
          <h2>Extra Salt · 扩展卡牌</h2>
          <p className="rules-extra__lead">
            Extra Salt 追加 8 张牌，洗入牌库后基础牌组变为 66 张。它们与基础牌一样可以凑对子、计分与被打出；{rules?.extraSalt ? '本局已启用。' : '启用方式：建房或人机设置里选择 Extra 扩展。'}
          </p>
          <div className="rules-cardgrid">
            {EXTRA_SALT_GUIDE.map(({ type, effect }) => {
              const cards = EXTRA_SALT_CARDS.filter((card) => card.type === type);
              const color = cards[0]?.color ?? 'white';
              return (
                <div className="rules-carditem" key={type}>
                  <span
                    className="rules-mini-card"
                    style={{ '--mini-color': `var(--gc-${color})` } as React.CSSProperties}
                    aria-hidden="true"
                  >
                    <b>{EXTRA_GLYPHS[type]}</b>
                    <small>EXTRA</small>
                  </span>
                  <div className="rules-carditem__copy">
                    <b>
                      {CARD_NAMES[type]}
                      <span>× {cards.length}</span>
                    </b>
                    <span>{effect}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(rules?.extraPepper || catalog) && (
        <section className="rules-section">
          <h2>Extra Pepper · 事件卡</h2>
          <p className="rules-extra__lead">
            Extra Pepper 追加 12 张事件卡。每轮翻开 1 张，本轮对所有人生效；轮末按总分最高（＋）或最低（－）归属。
            并列时弃掉；持有者下轮独享效果，未保住排名则弃掉；每人最多持有 1 张。{rules?.extraPepper ? '本局已启用。' : ''}
          </p>
          <div className="rules-peppergrid">
            {PEPPER_EVENT_IDS.map((id) => {
              const event = PEPPER_EVENTS[id];
              return (
                <article
                  key={id}
                  className={`rules-pepper${event.sign === '+' ? ' is-plus' : ' is-minus'}`}
                >
                  <span className="rules-pepper__sign" aria-label={event.sign === '+' ? '高分得' : '低分得'}>
                    {event.sign}
                  </span>
                  <b>{event.name}</b>
                  <p>{event.description}</p>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
