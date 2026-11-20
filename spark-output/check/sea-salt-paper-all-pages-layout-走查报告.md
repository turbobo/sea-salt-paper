# 设计走查报告

**走查目标**：海盐折纸全部产品页面（`#/` 首页、`#/table` 对局、`#/rules` 规则、`#/online` 在线大厅、`#/lan` 局域网大厅、`#/history` 战绩），并覆盖对局抽牌弹层与房间密码弹层。
**走查时间**：2026-11-20T12:47:33+08:00
**走查模式**：自动走查（Playwright 多视口实测）+ 尺寸稳定性专项；未读到 Brief 上下文，跳过「与 Brief 一致性」类别，其余类别做了抽样核对。
**开发调试页**：`#/dev/cards` 仅开发使用，不纳入产品页面固定框体规范。

## 尺寸稳定性口径

本次按用户要求新增两条硬标准：

1. **框体尺寸稳定**：同一页面在内容状态变化（公开/密码、空列表/有列表、等待/房间、0/20 条战绩）时，页面高度保持 `100svh`，主容器外框不得随内容增高或缩短。
2. **溢出可滑动**：内容超出时必须有可滚动容器（纸面/页面内滚），内容可触达，不得被 `overflow:hidden` 裁切。

实测视口：1440×900、1024×768、390×844、320×568、844×390。

## 总览

| 严重度 | 数量 |
| --- | --- |
| 🔴 Blocker | 0 |
| 🟠 Major | 4 |
| 🟡 Minor | 2 |
| ✅ 未发现裁切 | 全部页面 |

没有发现不可触达/被裁切的内容；问题集中在「框体被内容拉长」而不是「内容丢失」。

## Findings（按严重度排序）

### 🟠 Major

1. **[响应式 7.1 / 7.2] 在线与局域网大厅主卡高度随状态变化，小屏/横屏把整页撑高**
   - 出现位置：`src/ui/theme/tokens.css` 的 `.lan-page` / `.lan-paper`；`OnlineLobby.tsx`、`LanLobby.tsx` 的大厅/房间内容。
   - 实测：
     - 在线大厅桌面：公开房 `603px` → 密码房 `707px` → 密码房+6 个房间 `862px`；文档高度 `900 → 992px`。
     - 1024×768：密码房文档 `837px`（比视口高 69px）。
     - 320×568：公开 `619px` → 密码 `719px`（比视口高 151px）。
     - 844×390：LAN 房间 2 人时文档 `432px`（比视口高 42px）。
   - 说明：内容本身可滚动到底，但纸面尺寸随内容/人数/列表增长，违反「大小不要变动」。
   - 修复建议：把页面壳固定为视口高度，纸面作为 flex 子项内滚：
     ```css
     .lan-page { height: 100svh; min-height: 0; overflow: hidden; }
     .lan-page > .gt-top { flex: 0 0 auto; }
     .lan-paper {
       flex: 1 1 auto;
       min-height: 0;
       overflow-y: auto;
       scrollbar-gutter: stable;
     }
     ```
     房间密码弹层已是 fixed + 内部滚动，不受影响。

2. **[响应式 7.1] 战绩页列表把页面拉长，`.history__body` 的内滚没有生效**
   - 出现位置：`src/ui/theme/tokens.css` 的 `.history-screen` / `.history__body`。
   - 实测 20 条战绩：桌面屏幕高 `1710px`、390 竖屏 `1735px`、320 小屏 `1696px`；`.history__body` 高 `1644px`，`overflow-y:auto` 但 `clientHeight === scrollHeight === 1644`，实际由文档滚动，不是内滚。
   - 修复建议：
     ```css
     .history-screen { height: 100svh; min-height: 0; overflow: hidden; }
     .history__body { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; }
     ```
     空态与 20 条时屏幕外框都保持视口高度，仅列表在内部滚动。

3. **[响应式 7.1] 规则页纸面高度随内容增长，页面框体不固定**
   - 出现位置：`src/ui/theme/rules.css` 的 `.rules-page` / `.rules-paper`。
   - 实测纸面高度：桌面 `2889px`、390 竖屏 `4901px`、320 小屏 `5319px`、横屏 `2987px`；当前通过文档滚动可读完全部内容，但纸面/页面框体随内容变长。
   - 修复建议：保持纸面为桌面上的固定纸张，内容在纸张内滚动：
     ```css
     .rules-page { height: 100svh; min-height: 0; overflow: hidden; }
     .rules-paper {
       flex: 1 1 auto;
       min-height: 0;
       overflow-y: auto;
       scrollbar-gutter: stable;
     }
     ```
     如希望标题始终可见，可再把 `.rules-paper__head` 设为 sticky。

4. **[响应式 7.2] 首页在桌面有 8px 溢出，320 小屏与手机横屏需要整页滚动**
   - 出现位置：`src/ui/theme/tokens.css` 的 `.lobby` / `.lobby__main` / `.lobby__foot`。
   - 实测文档高度：1440×900 `908px`（+8）、390×844 `851px`（+7）、320×568 `926px`（+358）、844×390 `836px`（+446）。内容可滚动到表单与页脚，但页面框体随内容拉长。
   - 修复建议：固定页面壳，主内容区内滚，页脚保持可见：
     ```css
     .lobby { height: 100svh; min-height: 0; overflow: hidden; }
     .lobby__main { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; }
     ```
     桌面可消除 8px 滚动条；小屏与横屏在内容区滑动，不再拉长整页。

### 🟡 Minor

5. **[响应式 7.1] 对局页在 1024×768 仍有 10px 页面溢出**
   - 出现位置：`src/ui/screens/GameTable.tsx` 对局页根容器 + 对应的桌面/平板高度规则。
   - 实测 1440×900、390×844、320×568、844×390 均为 `scrollHeight === innerHeight`；仅 1024×768 为 `778px`，产生 10px 文档滚动。抽牌弹层在全部视口均完整可见。
   - 修复建议：定位该断点下多出的 10px（优先检查顶部/底部 padding 与 safe-area 叠加），或在固定壳上增加兜底 `overflow-y:auto`；保持抽牌弹层不变。

6. **[响应式 7.1] 所有滚动区未声明稳定滚动条占位**
   - 出现位置：`tokens.css` / `rules.css` 的页面滚动与内滚容器。
   - 说明：macOS 覆盖式滚动条下无宽度变化；Windows/Linux 传统滚动条出现时会占用约 15px 宽，导致切换内容状态时卡片内宽变化，仍属于「尺寸变动」。全仓当前 `scrollbar-gutter` 命中为 0。
   - 修复建议：给上述固定内滚容器统一加 `scrollbar-gutter: stable;`，与第 1–4 条一并落地。

## 通过项与边界

- **对局页**：5 个视口中 4 个文档高度精确等于视口；抽牌弹层完整可见并在超限时内滚，未发现裁切。仅有 1024×768 的 10px 余量。
- **弹层**：房间密码弹层、规则弹层、抽牌弹层均使用固定/受限面板 + 内部滚动；320×568 与 844×390 未见内容丢失。
- **在线列表**：移动端使用固定 44px 抽屉入口，房间数量增加不会改变移动端入口高度；桌面内联列表的增长已计入第 1 条。
- **空态/加载/错误**：在线与 LAN 大厅均有空态、加载与错误文案；历史有空态。
- **裁切扫描**：对 首页/规则/战绩/在线 × 4 视口扫描所有 `overflow: hidden/clip` 且内容溢出的可见元素，命中为 0，因此无 Blocker。
- **未覆盖**：GoEasy 当前网络不可达，在线房间握手未做真实双端；开发调试页 `#/dev/cards` 不纳入产品页面口径；无障碍仅抽样，完整 WCAG 需另跑 `/access`。

## 修复优先级建议

- **必须修复**：第 1、2 条（动态内容导致主框体变化，属于本次需求的核心矛盾）。
- **建议同批修复**：第 3、4 条（静态长页把页面拉长，落地后全部页面统一为固定框体 + 滚动）。
- **可延后**：第 5 条（10px 余量）与第 6 条（跨平台滚动条占位）可随同批 CSS 一起处理。

证据截图：`assets/verify/check-desktop-online-public-20261120.png`、`check-desktop-online-password-20261120.png`、`check-desktop-online-rooms-20261120.png`、`check-small-online-password-20261120.png`、`check-portrait-lan-room2-20261120.png`、`check-landscape-lan-room2-20261120.png`、`check-portrait-history-seeded-20261120.png`、`check-portrait-rules-20261120.png`、`check-small-home-20261120.png`、`check-landscape-home-20261120.png`、`check-tablet-game-setup-20261120.png`、`check-portrait-game-draw-20261120.png`。