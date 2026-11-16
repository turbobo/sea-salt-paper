import { CardView } from './CardView';
import type { CardColor, CardType } from '../../core/cards';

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

export function RulesContent() {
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
            <b>4 张美人鱼</b>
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
              或直接取任意弃牌堆的顶牌。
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
        <h2>四种对子</h2>
        <div className="rule-duos">
          <div className="rule-duo">
            <div className="rule-duo__cards">
              <Mini type="crab" color="deepBlue" />
              <Mini type="crab" color="deepBlue" />
            </div>
            <div>
              <b>螃蟹 ×2</b>
              <p>选一个弃牌堆翻看，挑 1 张入手，不展示给对手。</p>
            </div>
          </div>
          <div className="rule-duo">
            <div className="rule-duo__cards">
              <Mini type="boat" color="lightBlue" />
              <Mini type="boat" color="lightBlue" />
            </div>
            <div>
              <b>船 ×2</b>
              <p>立即获得一个额外回合，可以叠加。</p>
            </div>
          </div>
          <div className="rule-duo">
            <div className="rule-duo__cards">
              <Mini type="fish" color="yellow" />
              <Mini type="fish" color="yellow" />
            </div>
            <div>
              <b>鱼 ×2</b>
              <p>从牌库顶抽 1 张入手。</p>
            </div>
          </div>
          <div className="rule-duo">
            <div className="rule-duo__cards">
              <Mini type="shark" color="gray" />
              <Mini type="swimmer" color="green" />
            </div>
            <div>
              <b>鲨鱼 + 游泳者</b>
              <p>从任一对手手中随机偷 1 张；已摊牌的对手受保护。</p>
            </div>
          </div>
        </div>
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
              美人鱼本身算白色。集齐 4 张美人鱼立即获胜。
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
            <p>先摊牌，其他玩家各补一个回合，然后比较卡牌分。</p>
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
      </section>

      <section className="rules-section">
        <h2>四个容易记错的点</h2>
        <ul className="rules-tips">
          <li>7 分门槛只算卡牌分，不含颜色奖励。</li>
          <li>STOP 没有颜色奖励；只有 LAST CHANCE 才涉及颜色奖励。</li>
          <li>对子不打出也计分，打出去只是为了触发效果。</li>
          <li>牌库耗尽时本轮立即结束，所有人不计分。</li>
        </ul>
      </section>
    </div>
  );
}
