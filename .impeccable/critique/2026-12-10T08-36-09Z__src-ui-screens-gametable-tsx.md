---
target: 当前 sea-salt-paper 对局页面布局：页面大小、遮挡、交互
total_score: 18
max_score: 40
na_heuristics: 
p0_count: 2
p1_count: 3
target_identity: "file:/Users/qinghang/Documents/QoderWorkSpace/MyApp/sea-salt-paper/src/ui/screens/GameTable.tsx"
target_fingerprint: "sha256:b5d110f312a1f235a3011099f90e00b7ac7d01232bb4db85e08b62cbc727b20a"
target_path: /Users/qinghang/Documents/QoderWorkSpace/MyApp/sea-salt-paper/src/ui/screens/GameTable.tsx
timestamp: 2026-12-10T08-36-09Z
slug: src-ui-screens-gametable-tsx
---
Method: dual-agent (A: assessment-a-design · B: assessment-b-evidence)

# 对局页设计审查

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|---:|---:|---|
| 1 | Visibility of System Status | 2/4 | 关键反馈仅 8.5px；横屏宣言进度被隐藏 |
| 2 | Match System / Real World | 3/4 | 术语准确，但 6–9px 标签和裸色点增加理解成本 |
| 3 | User Control and Freedom | 2/4 | 开局双弹层叠放；键盘焦点进入被遮挡控件 |
| 4 | Consistency and Standards | 2/4 | 同一分数/提示由多个组件重复表达；焦点顺序与视觉顺序相反 |
| 5 | Error Prevention | 2/4 | 结束回合有确认，但开局假卡面与无倒计时的自动开始易误导 |
| 6 | Recognition Rather Than Recall | 2/4 | 小屏卡名和规则被截断；关键操作副标题仅 7–8px |
| 7 | Flexibility and Efficiency | 1/4 | 键盘顺序错乱；5 动作压力测试下操作区拥挤 |
| 8 | Aesthetic and Minimalist Design | 1/4 | 纸感材质优秀，但信息架构重复、字号过小、视觉权重平均 |
| 9 | Error Recovery | 1/4 | 可读的 `.gt-hint/.gt-selected` 被隐藏，替代反馈仅 8.5px |
| 10 | Help and Documentation | 2/4 | 教学文案优秀，但横屏教学卡完全隐藏、聚光会丢失 |
| **Total** |  | **18/40** | **Poor：核心可玩，但可读性、遮挡和横屏体验需重构** |

## Design Specificity Verdict

**LLM assessment：** 视觉材质是专门为这个游戏设计的：纸桌、和纸胶带、封蜡红、宋体、2px 圆角、10 个卡色 token、折纸卡图和卡背都形成了统一语言。问题在信息架构：去掉纸纹后，剩余结构仍像通用仪表盘——顶栏、状态条、统计条、底部按钮。回合状态重复 4 处，分数重复 3 处，颜色条在 43px 内重复；最重要的“再拿一张还是停手”没有成为布局主轴。

**Deterministic scan：** 静态 TSX detector 返回 0 条，但它只覆盖窄规则，无法判断 CSS 布局。浏览器实时 detector 在 21 个状态页面上发现：707 个小字号实例、93 个 nested-card 提示、50 个低对比提示、28 个 dark-glow、12 个 text-occlusion、9 个 portrait side-tab。计数是跨状态重复实例，不等于独立问题数；纸感色板、条纹和卡中卡有相当部分属于有意设计。

**Visual overlays：** detector overlay 已在隔离标签页中成功生成并截图，但没有保留为用户可见标签页；当前没有可直接查看的 overlay。

## Overall Impression

纸感视觉是当前最强资产，抽牌托盘也是最有产品感的交互；但对局页把过多信息压进 6–9px 文字，并在横屏、开局和抽牌阶段出现真实遮挡。最大机会不是重做皮肤，而是重新分配空间：让“当前决策”成为最大、最清晰的区域，把分数、颜色、日志和次要操作降级。

## What's Working

- 纸桌、封蜡、胶带、卡色和折纸卡图形成了一致的专属视觉，不是通用 UI 套壳。
- 抽牌托盘能显示候选牌、得分变化、可成对/即胜角标，并支持点选与拖拽，是当前最成熟的交互。
- 教学文案解释“为什么”，我的牌与日志面板也诚实说明可见性边界，内容质量明显高于常见游戏 UI。

## Priority Issues

### [P0] 开局双弹层叠放并形成焦点陷阱

`# /table` 初始同时渲染 `.starter-draw` 与 `.gt-handoff`，前者 95–100% 覆盖后者；横屏抽签舞台还被上下裁切 23–30px。键盘第一次 Tab 后焦点进入被完全遮挡的“查看手牌”，连续 14 次 Tab 无法离开。

**Why it matters：** 首屏最重要的“开始/查看手牌”对键盘用户不可达，视觉上也像两个互相争抢的全屏层。

**Fix：** 同一时刻只渲染最上层 modal；抽签完成前不挂载交接层；为 `StarterDraw` 增加焦点陷阱和关闭后的焦点归还；横屏压缩舞台并显示倒计时。

**Suggested command：** `/impeccable harden`

### [P0] 横屏教学完全失效

667×375、844×390 下 `.tutorial-coach` 为 0×0；宣言进度和“明细 ›”也被隐藏。横屏教学只有 DOM 文本，没有可点击教练卡。

**Why it matters：** 手机横屏是卡牌游戏自然持握方式，教学在该模式下完全 no-op。

**Fix：** 为 landscape 增加紧凑教练槽；保留 `6/7` 宣言 chip 和“明细”入口；将教练限制为两行正文，不占手牌/牌堆区域。

**Suggested command：** `/impeccable adapt`

### [P1] 关键文字与触控目标低于可读底线

实测 6–9px 文字广泛存在；390×844 有 85 个低于 11px 的文本节点。`.gt-score` 仅 109×17px，“重选”仅 32×17px，选中手牌在 320 档仅 34×48px。

**Why it matters：** 分数明细、重选和手牌都是核心操作，不是装饰。

**Fix：** 可行动文字至少 12px，辅助标签至少 11px；所有可点击目标至少 44×44；把“明细”改成明确按钮；删除已隐藏的 `.gt-hint/.gt-selected`，或恢复它们并让潮线只负责瞬态事件。

**Suggested command：** `/impeccable typeset`

### [P1] 抽牌托盘遮挡实时控制并重复分数模型

部分状态下托盘覆盖牌堆、日志、分数按钮或底部状态区；390×844 的 21 个状态中曾出现牌堆与托盘完全重叠。托盘又重复显示本轮分、总分和 11 色，而桌面下方已有同信息。

**Why it matters：** 抽牌时最需要保留的牌堆、弃牌堆和手牌目标可能被浮层盖住，且重复信息增加决策负担。

**Fix：** 给托盘分配固定保留槽位，禁止覆盖牌堆/弃牌堆/手牌；分数与颜色只保留一个事实源；紧凑态保留“已保留牌”确认和重选入口。

**Suggested command：** `/impeccable layout`

### [P1] 手牌、操作区和焦点顺序过载

390 档 7 张手牌约 74×101px、相邻步长约 44px，重叠约 40%，卡名被截断；1280 档扇排明显偏右。5 个合法动作的压力测试在 320 档把“结束回合”推到屏外，在桌面档压缩为 37×46px。DOM 顺序与 CSS `order` 相反，键盘顺序与视觉顺序不一致。5 动作数据是合成压力探针，需用真实状态复核。

**Why it matters：** 手牌和结束回合是最高频、最重要的操作，却拥有最差的密度与焦点体验。

**Fix：** 7 张以上在手机使用两行或可展开扇排；操作区最多两行，结束回合永远可见；按视觉顺序重排 DOM；用真实 5 动作状态复测。

**Suggested command：** `/impeccable layout`

## Persona Red Flags

**Jordan（首次玩家）**

- 横屏教练卡完全不可见。
- 选中两张鱼后聚光消失，教练仍提示“去选牌”，而正确动作已经是“打对子”。
- 320 档卡名被截成“对…/集…/色…”，无法从手牌学习牌型。

**Casey（移动端用户）**

- “明细”只有 17px 高，“重选”只有 17px 高。
- 抽牌托盘可能覆盖牌堆、日志和分数入口。
- 320 档手牌只有 34×48px。

**Sam（键盘/低视力用户）**

- 开局焦点进入被遮挡控件并被困住。
- “总分”仅 6px，宣言进度 7–9px。
- 键盘顺序与视觉顺序相反；头像与部分卡章对比度仅 2.1–3.6:1。

## Minor Observations

- 所有测试状态均无页面级横向/纵向滚动，这是当前布局的明确优点。
- 320 档房间标题被截断，座位与潮线重叠约 10px；375/390 档牌堆说明和 `.gt-pairs` 有 3–23px 裁切。
- `.gt-hand__draw-drop` 会完全盖住“手牌为空 · 先拿牌”和“我的牌”摘要。
- 颜色收集在横屏只显示色点和数字；纸感色板、条纹、side-tab 属于有意风格，不应机械删除。
- 未测试深色皮肤、真实安全区、真实 5 动作状态、所有详情 Sheet 以及 LAN/在线双端；headless 结果不能替代真机。

## Questions to Consider

1. 横屏应不应该是一等游戏模式，而不是桌面布局的压缩版？
2. 分数和颜色信息应该属于牌桌，还是属于抽牌托盘？
3. 哪个操作必须永远可见：结束回合、打对子，还是宣言？
