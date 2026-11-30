---
target: src/ui/screens/GameTable.tsx current game table 390x844 / 1280x800
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
target_identity: "file:/Users/qinghang/Documents/QoderWorkSpace/MyApp/sea-salt-paper/src/ui/screens/GameTable.tsx"
target_fingerprint: "sha256:2beb9d9ad586a70da911edca4d4d7cf02a31619f58b93594abf67b582f95e9c3"
target_path: /Users/qinghang/Documents/QoderWorkSpace/MyApp/sea-salt-paper/src/ui/screens/GameTable.tsx
timestamp: 2026-11-29T14-50-54Z
slug: src-ui-screens-gametable-tsx
---
# 海盐折纸 · 对局页设计走查

Method: dual-agent (A: impeccable-critique-A · B: impeccable-critique-B)
Target: src/ui/screens/GameTable.tsx（当前对局页，390×844 竖屏 / 1280×800 桌面）

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 3 | 状态给得过多且互相竞争；宣言进度固定显示 /7，和真实门槛可能不一致 |
| 2 | Match System / Real World | 3 | 借一张/封牌/潮水很贴题；LAST CHANCE、STEP 02、收集序列缺少白话解释 |
| 3 | User Control and Freedom | 3 | 抽牌是强制两步；打出的对子不可撤销；结束回合要二次确认 |
| 4 | Consistency and Standards | 2 | 虚线同时表示空位/可操作/候选；日志有 3 个显示面 |
| 5 | Error Prevention | 3 | 禁用态与二次确认有效；非法操作只在 3.5 秒 toast 中解释 |
| 6 | Recognition Rather Than Recall | 2 | 11 色轨道在 320 掉标签；对子效果需要记忆 |
| 7 | Flexibility and Efficiency | 2 | 完整日志要两次点击；无键盘抽牌；老玩家没有紧凑 HUD |
| 8 | Aesthetic and Minimalist Design | 2 | 桌面大量空白，空日志卡成为第二视觉主体 |
| 9 | Error Recovery | 2 | 错误提示自动消失，没有持久的“为什么不能这样”解释 |
| 10 | Help and Documentation | 3 | 规则、牌面详情、上下文提示已有，入口清楚 |
| **Total** | | **25/40** | **需要一轮结构收敛，不是换皮** |

## Design Specificity

**LLM assessment**：材料语言和仪式很有作者性：宋体标题、折纸卡、壹/贰牌堆、封牌/潮水/借一张、印章金边。问题在“静止的对局”：牌桌中心让给日志，四周堆了 9 个数字读数；桌面牌堆只占屏约 7%，空手牌槽和空日志卡却占据大面积。它像一套完成度很高的原型，中间还缺一件真正的家具。

**Detector**：CLI 正则扫描 TSX 返回 0（非 DOM 扫描）；浏览器内注入 `detect.js` 真实运行，报告 45 个反模式：`undersized-ui-text` 33、`nested-cards` 5、`low-contrast` 3、`tiny-text` 2、`dark-glow` 1、`text-occlusion` 1，另有 3 条 advisory（cream-palette、bounce-easing、repeating-stripes-gradient）。其中字牌背面 wordmark、缩略卡印刷字、颜色条/右栏面板属于误报；低对比（座位头像 2.2:1/2.9:1）和分数标签遮挡是实锤。Overlay 只在 1280 桌面注入成功，移动端未注入。浏览器无 console error，页面无滚动溢出；但抽牌前空手牌行在 390 宽溢出 46px，弃牌卡内 “0·2·4·6·8·10” 有 25px 横向裁切。

## Overall Impression

这是一款“道具和仪式都做对了，但静止桌面没有编排”的游戏。最强的是材料与偷牌仪式；最弱的是每个事实被印了三遍、真正的牌桌却没有视觉焦点。最大机会是删掉一层状态、合并日志，把注意力还给牌堆和下一步动作。

## What's Working

1. **材料词汇有作者性**：纸纹、宋体、折纸卡、壹/贰、印章，不是通用卡牌壳。
2. **偷牌仪式**：双角色、红绳、封牌、潮水、表情，是真正属于这款游戏的高光。
3. **状态感知文案**：“再选一张螃蟹即可打对子”“宣言需 7 分 · 还差 2 分”知道玩家此刻在做什么。

## Priority Issues

### P0 · 320 紧凑档是“挤”，不是“适配”

- **What**：320×568 下牌堆徽标互相碰撞，卡面说明被裁成“对…”“翻堆…”“额外…”，tide 压到座位行，宣言进度和最后一个色点重叠，顶栏中段被截断。
- **Why**：新手/小屏用户只能靠颜色猜牌，关键操作说明消失；这不是审美问题，是可读性失败。
- **Fix**：≤360 宽只保留一行牌堆说明，去掉每张牌顶部的徽标；牌堆改 3 列纯名称条；颜色只留圆点，宣言进度只留一个数字；让 stage 的 flex 吸收多余高度，不能靠全局缩放。
- **Suggested command**：`/impeccable adapt` + `/impeccable layout`

### P1 · 同一条指令被打印三遍

- **What**：`tideText` 在当前没有事件时回退到 `hint`，于是 `.gt-tide__text` 与 `.gt-hint__text` 同时显示同一句“点牌库抽 2 选 1…”，并且两者都挂了 live region；ribbon 还有第三条 aria-label。
- **Why**：视觉上重复，读屏会重复播报；玩家会怀疑两条提示是不是不同来源。
- **Fix**：tide 只在第三方事件/结果时出现，否则返回空；hint 只保留“你的下一步”；只保留一个 `role=status`。让 ribbon 只负责谁在行动。
- **Suggested command**：`/impeccable clarify`

### P1 · 日志面过多，且“入手”卡挡住日志和牌堆

- **What**：PileLogBar、mobile ticker、rail 三套日志 + 两个日志入口；390 宽日志卡 96px 只放 2 条，留出大块空白；抽牌后的“入手”卡在 390/1280 都覆盖日志与牌堆中心约 3 秒。
- **Why**：玩家最想看的“发生了什么”被挡住；空日志卡成了第二视觉主体。
- **Fix**：收敛为一个 GameLog 组件；rail 只在宽屏出现，移动端只保留牌堆下条；空/少记录时压到 28px 单行；入口只留一个“日志 N”。入手卡改为不遮挡牌桌的角落 toast，或停靠在日志上方，不覆盖牌堆。
- **Suggested command**：`/impeccable distill`

### P1 · 字太小、低对比、遮挡

- **What**：33 处 undersized text（8–10px），座位头像“你/小”对比度 2.2:1/2.9:1，“本轮”被数字遮挡；移动端“0·2·4·6·8·10”被裁切。
- **Why**：新手和低视力用户读不到关键读数；这不是“紧凑”，是信息不可用。
- **Fix**：正文最小 11px，优先删标签而不是继续缩小；座位头像换深色字/浅色底；分数标签和数字重排；缩略卡只保留必要信息，完整信息进牌面详情。
- **Suggested command**：`/impeccable typeset` + `/impeccable audit`

### P2 · 桌面没有焦点，宣言门槛还会说谎

- **What**：1280×800 时牌堆只占屏约 7%，左侧空桌面、底部空手牌槽、右侧 218px 空日志栏一起占据大面积；`gt-goal` 可见 `/7` 与 aria-label 固定“需 7 分”，但真实 `declareThreshold` 在宝藏箱等规则下会变化。
- **Why**：桌面像一块未布置的舞台；读屏用户会得到错误规则。
- **Fix**：把 mat 限制在约 900px 并居中，牌堆放大到主视觉；空手牌槽缩到 52px，首张牌出现后扩展；宣言文案和 aria-label 全部绑定 `declareThreshold`。
- **Suggested command**：`/impeccable layout` + `/impeccable harden`

## Persona Red Flags

**Jordan（第一次玩）**：第一次点击前已经看到 9 个数字；分不清本轮/总分/宣言进度；320 下牌面说明被截断，只能靠颜色猜；不知道中间的大日志卡是干什么的。

**Alex（熟练玩家）**：每次抽牌都被强制走两步弹窗；完整日志要两次点击；右侧 218px 永远留给 8 条已读记录；没有键盘抽牌或紧凑 HUD。

**热座小组（共用一部手机）**：HandoffOverlay 写着“请把设备交给阿福”，但桌子下面仍显示上一位玩家的分数和日志，隐私门与可见状态不一致。

## Minor Observations

- 3.5 秒自动消失的错误 toast 没有留下“为什么不能这样”的持久说明。
- 5 行日志按视口高度选择，不按内容；4 人局会被强制降到 3 行，即使空间充足。
- 表情反应放在分数按钮内，社交信号没有自己的位置。
- 空手牌“手牌为空 · 先拿牌”写在鬼牌位里，看起来像 5 张可点的牌。
- 虚线同时代表空位、可操作、候选三种语义。
- 顶栏 `?`/`…`/主题三个圆形按钮没有文字标签。

## Questions to Consider

1. 如果牌桌中心是游戏发生的地方，为什么默认住在那里的是日志？
2. 删掉整条 tide，把它的职责分给 ribbon 和日志，真的会损失什么？
3. 你愿意让一个弃牌堆的唯一说明是“对…”吗？
4. 安静回合里，你最想玩家看的那一件事，为什么不是屏幕上最大的东西？
