# 设计走查报告

**走查目标**：海盐折纸 · 对局页**纯代码动效**复核（motion.ts / CardFlight / GameTable 动效状态 / tokens.css 关键帧）
**走查时间**：2026-11-19
**走查模式**：自动走查（Mode A：源码静态审查 + Playwright 运行时取证）
**上游上下文**：motion-plan.json、motion-apply.json 已读取；无 Brief / Flow / Sitemap / Stories，第 10 类 Brief 一致性跳过。

## 总览

| 严重度 | 数量 |
| --- | --- |
| 🔴 Blocker | 0 |
| 🟠 Major | 1 |
| 🟡 Minor | 2 |
| ✅ Pass（无 finding 类别） | 8 |

本轮从“设计层”下钻到代码层，发现 1 个 Major：回合条扫光在同回合 phase 变化时补播。

## Findings（按严重度排序）

### 🟠 Major

1. **[类别 8.1 · feedback] 回合条扫光在 turn-choice → turn-action 时补播**
   - 出现位置：`src/ui/screens/GameTable.tsx:643` 的 turnWave effect；`:658` 的弹层作废 effect。
   - 证据：判定键为 `${round}:${currentSeat}:${phase}`。弹层打开（turn-choice）时扫光被移除并清零，但选牌完成进入 turn-action 后 phase 变化再次命中新 key，扫光重新挂载。运行时 MutationObserver 记录到动作阶段 `has:true, modal:false`；截图 `check-sweep-after-modal-20261119.png` 同帧为“轮到你行动”、弹层已关。
   - 影响：违反 motion-plan 的“每回合最多 1 次”与“弹层关闭不补播”；玩家每次拿牌完成后都会在行动阶段看到一次背景扫光，与飞牌/入手/计分抢节奏。
   - 修复建议：把 key 改成 `${publicState.round}:${publicState.currentSeat}`（去掉 phase），保留现有 `sheetOpen/choosing` 作废 effect；修复后回归 draw→choice→action 全程扫光 ≤1 次，且弹层关闭后 `.gt-turn-ribbon__sweep` 不存在。

### 🟡 Minor

2. **[类别 4.1 · visual-hierarchy] 扫描环有限脉冲后的静态度偏弱**
   - 出现位置：`tokens.css` `gt-pile--scan::after`。
   - 证据：移动端 `gt-pile-scan-ring 800ms ×2`，结束后静态 `opacity: 0.3`；2.6s 后实测仍为 0.3，提示条只说明操作、不指向具体牌堆。
   - 建议：静态度提到 0.55–0.65，或 pending-crab 期间持续显示“可翻”标签。

3. **[类别 8.1 · feedback] 计分飘字锚点与动效规范偏差**
   - 出现位置：`GameTable.tsx` 计分快照 effect；`tokens.css` `.gt-score__bump`；motion-plan draw-and-reveal。
   - 证据：CSS `animation-delay: 0.06s`（得分变化 +60ms），规范要求 flight_end +60ms；当前得分只在出牌变化，暂无可见冲突，`motion-apply.json` 已记录偏差。
   - 建议：正式接受并保留说明，或绑定入手/飞行结束事件后再 +60ms。

## 通过项（代码层实测）

| 检查 | 结果 |
| --- | --- |
| WAAPI 飞行 | `launchFlight` 返回实际 duration；`CardFlight` 使用同一 spec；宽/竖/横实测 360/270/374ms |
| 弧高 | `flightArc` 12–46px；短飞 mid keyframe 不再绕大圈 |
| 环形动画 | 座位 pop 只动 transform；`::after/::before` 环仅动 opacity/scale；alert/scan/flash 静态环保留 |
| 循环 | CSS `infinite` = 0；alert 3/2 次、scan 3/2 次后停止 |
| reduced-motion | 0 animations；伪元素环/触屏按压全部关闭，静态描边/虚线保留 |
| 布局 | 320/390/393/375×812/844×390 溢出 0；结束回合/弹窗 dy/dh=0 |
| 资源 | 无新增组件/依赖；无 ReactBits；动效全部 CSS/WAAPI |
| 测试 | 194 单测 + tsc/build 通过 |

## 修复优先级建议

- 必须修复：1 项（扫光 phase key；单行改动，影响每回合节奏）
- 建议修复：1 项（扫描环静态度）
- 可延后：1 项（计分锚点，已有偏差记录）

## 证据

- `assets/verify/check-sweep-after-modal-20261119.png`（action 阶段、无弹窗、sweep 存在）
- `assets/verify/check-motion-20261119.png`（扫描环/座位/有限次数）
- `assets/verify/motion-pseudo-pc/m/ls-20261119.png`
