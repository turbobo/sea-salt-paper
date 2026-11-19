# 设计走查报告

**走查目标**：海盐折纸 · 对局页动效落地复核（motion-apply 后）
**走查时间**：2026-11-19
**走查模式**：自动走查（Mode A：代码 + Playwright 实测）
**上游上下文**：检测到 motion-plan.json、motion-apply.json；无 Brief / Flow / Sitemap / Stories，第 10 类 Brief 一致性跳过。

## 总览

| 严重度 | 数量 |
| --- | --- |
| 🔴 Blocker | 0 |
| 🟠 Major | 0 |
| 🟡 Minor | 2 |
| ✅ Pass（无 finding 类别） | 8 |

上一轮 4 findings（超小屏溢出 ×2、抽签英文、回合条重复）已复验修复；本轮复核通过。第 10 类因无 Brief 上下文未做，pass 计数为该类别无 finding 的统计口径。

## Findings（按严重度排序）

### 🟡 Minor

1. **[类别 4.1 · visual-hierarchy] 有限脉冲后，可翻牌堆的提示过弱**
   - 出现位置：`src/ui/theme/tokens.css` `gt-pile--scan::after`（约 6671 行）；`GameTable` 的 pending-crab 扫描态。
   - 证据：移动端扫描环为 `gt-pile-scan-ring 800ms ×2`；实测 2.6s 后动画结束，静态环 `opacity: 0.3`；提示条只说“翻看一个弃牌堆”，不指向具体牌堆。
   - 修复建议：静态虚线环提高到 0.55–0.65，或在 pending-crab 期间给两个弃牌堆持续显示“可翻”标签；在纸色/深色皮肤、320/390 视口复核。

2. **[类别 8.1 · feedback] 计分 +N 的起播锚点与动效规范不一致**
   - 出现位置：`GameTable.tsx` 计分快照 effect；`tokens.css` `.gt-score__bump`。
   - 证据：CSS `animation-delay: 0.06s`，锚点是“得分变化 +60ms”；motion-plan 的 draw 编舞要求“flight_end +60ms”。当前得分只在出牌变化，暂未出现与飞行错位的可见冲突。
   - 修复建议：二选一——在 motion-apply 规范登记为已接受偏差（现已记录在 `motion-apply.json` 的 score-bump notes），或把 score-bump 绑定到入手/飞行结束事件后再 +60ms。

## 通过项（已实测）

| 类别 | 结果 |
| --- | --- |
| 链路通畅性 | 抽牌/选牌/行动/结算/弹层/交接均可完成，动画不改变操作路径 |
| 信息架构 | 本轮无导航与层级改动 |
| 组件使用 | 无新增组件；全部 CSS/WAAPI；无新增依赖 |
| 异常态 | reduced-motion 下 0 animations；伪元素环静态；空手牌/安全区/横屏不破 |
| 内容文案 | 本轮无新文案；上一轮抽签/回合条修复仍生效 |
| 响应式 | 飞行 360/270/374ms（宽/竖/横）；弹层 280/260/240；390/393/375×812/320 溢出 0；结束回合/弹窗 dy/dh=0 |
| 无障碍基础 | reduced-motion 全量降级；静态描边保留；焦点与 aria 未受动效影响 |
| 反馈与交互 | 扫光打开弹层即作废且不补播；触屏按压补齐；座位/被偷/扫描/手牌环有限次 |

## 其他核对

- **飞行**：宽屏 360/240ms、竖屏 270/216ms、横屏 374/204ms；弧高按距离 12–46px；短飞不再绕大圈。
- **环形动画**：座位 300/260/220ms；被偷 800×3/700×2；扫描 800×3/800×2/700×2；CSS `infinite` = 0。
- **动效规范**：19 个 element_specs 中 16 个已落地，3 个 P3 可选（日志行、入桌转场、桌面环境光）按计划延后；无 Major/Blocker。
- **测试**：194 单测 + tsc/build 通过。
- **证据**：`assets/verify/motion-pseudo-pc-20261119.png`、`motion-pseudo-m-20261119.png`、`motion-pseudo-ls-20261119.png`、`check-motion-20261119.png`。

## 修复优先级建议

- 必须修复：0 项
- 建议修复：1 项（扫描环静态度，影响 pending-crab 选择；可在 15 分钟内改完并回归）
- 可延后：1 项（计分锚点；当前无可见冲突，已被 motion-apply 记录为偏差）

## 验收建议

- 若选择修复扫描环：在 pending-crab 状态停留 >3s，纸色/深色皮肤、320/390 视口确认两个弃牌堆仍可辨认。
- 若保留计分锚点：把 motion-apply 的偏差说明视为正式决策，不再在后续走查中重复报告。
