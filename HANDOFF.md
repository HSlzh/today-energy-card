# 计划通 · 交接说明

> 项目：「计划通 / 今日能量卡」——面向大学生的低压型任务管理 + 专注计时 + 桌宠陪伴，纯前端 Vue 3 + Vite SPA，无后端。
> 本文件是**新接手 AI 的第一入口**，读完即可继续。快照日期 2026-12-08。
> ⚠️ 当前改动已**本地 git 提交备份**（未 push、未部署）。线上公开版本仍是 `af1bbf0`，本地 `main` 领先线上两个提交：`a019a09`（全功能 + Phase 2 备份）、`eb0a91c`（Day 12 回归记录 + 色值清理）。要还原到备份节点用 `git reset --hard a019a09`。

## 0. 一句话接手

进度唯一权威源是 `.trae/specs/ux-revamp/tasks.md`——**Task 1~14 已全部 completed**（含番茄钟、云同步、全量回归、性能优化、PWA/备份/日历导出、今日三件+计划日期），不要重做。

当前 **Phase 2 视觉收口与全量回归走查均已完成**（详见 PROCESS.md 的 Day 10–12），无阻塞。下一步只剩部署（需确认）与延后项，见第 3 节。

## 1. 启动与构建

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # 每个改动完成后必须退出码 0
```

PowerShell 5 注意：不支持 `&&`，用 `;`；npm 必须写 `npm.cmd`（`npm.ps1` 被执行策略拦截）。

## 2. 文件地图

- 主逻辑：`src/App.vue`（单文件 `<script setup>`，约 1800 行，计时/卡片/小幽都在这里）
- 样式：
  - `src/style.css`（基础样式，含历史硬编码，粉色已大部分清理）
  - `src/theme.css`（设计令牌 + 所有工业风覆盖，**追加在末尾**）
  - ⚠️ 引入顺序：`src/main.js` 先 `import './style.css'` 再 `import './theme.css'`，**theme.css 级联在后覆盖 style.css**。要覆盖基础样式，改 theme.css 末尾，不要改 style.css 里的同名规则。
- 组件：`src/components/`：`TaskCard.vue`、`Mascot2D.vue`（小幽，**不许删**）、`MascotSpine.vue`（骨骼测试，`?spine=1` 按需加载）、`LineIcon.vue`（统一线性图标）、`FocusTimer.vue`（计时下沉，避免每秒整页重渲染）、`Onboarding.vue`
- 纯函数 / 逻辑：`src/lib/`：`taskUtils.js`、`quickParse.js`（自然语言快速添加）、`cloudSync.js`（WebDAV）、`backup.js`（本地版本备份）、`ics.js`（日历导出）、`clipPlayer.js`（小幽动作）
- 统计：`src/composables/useStats.js`
- 需求与验收：`.trae/specs/ux-revamp/spec.md`
- 探索日志：`PROCESS.md`（第一人称，Day 1~11，记录决策与踩坑）
- 部署：`deploy.cmd` / `deploy.ps1`（构建→复制到仓库根→commit+push→还原开发版 index.html；GitHub Pages 从根目录读）

## 3. 当前阶段精确断点（重要）

### 已完成：Phase 2 视觉收口（2026-12-06~07）

从早期"马卡龙软萌粉"转向"纸墨 / 工业感"：直角硬边 + 右下硬投影、已装模块高对比实心块、emoji→`LineIcon` 线性图标、热力图与周柱图改读 CSS 变量、贴墙画布网格、顶栏/FAB/弹层工业风统一。
**保留未动**：小幽爱心/腮红（品牌内容色）、任务情绪 emoji、贴纸 emoji（内容色非图标）。

### 已完成：小幽拖拽消失 bug 修复 + 残留粉色清理（2026-12-08）

- 根因：`Mascot2D.vue` 里小幽灵 `gs.x/gs.y` 渲染时无视口钳制，被拖出屏或跟随大吉祥物贴墙时飘出边界。修复：渲染层把最终定位坐标 clamp 在视口内（约 L903-908）。已用注入 PointerEvent 复现并验证四方向拖出都贴边可见。
- `src/style.css` 残留粉色清理 14 处（阴影、浅粉/浅黄背景、渐变、toast 文字、投影、focus 环、装饰亮线）。

### 已完成：Phase 2 全量回归走查（2026-12-08）

- 卡片 / 列表 / 日历 / 贴墙四视图 + 详情 / 新建两弹层，paper、night 双主题逐张截图核对：视觉统一、无粉色残留、无错位。
- 控制台 0 error；构建 exit 0。截图 18 张在 `.screenshots/day12/`（未入库）。
- 顺手收尾：`style.css` 的 `.streak-badge` 粉渐变、热力图基础色阶改读主题变量；今日进度槽 / 统计条槽由奶油色改读 `--border`，修掉夜间发亮。
- 记录详见 PROCESS.md Day 12；色值清理与文档同步在提交 `eb0a91c`。

### 下一步（按优先级）

1. **部署上线**（需用户明确确认）：`deploy.cmd` 会构建、push 并覆盖线上；当前线上仍是 `af1bbf0`。
2. 数据双保险：应用「设置 → 导出备份」存一份 JSON 到磁盘（localStorage 本身与 AI 账号无关）。
3. 延后项（收益一般或需设计确认，别主动做）：
   - 模块在卡内自由摆位（存 `moduleLayout` 坐标）
   - 移动端贴墙：当前按 UA 隐藏入口，需补触摸拖拽体验
   - 夜间模式下 `App.vue` MOODS 马卡龙情绪色对比度复查（内容语义色，改动需谨慎）

## 4. 必须遵守的约束

- 回复用中文，简洁；每次改完必须 `npm.cmd run build` 退出码 0。
- 小步交付，较大改动先跟用户确认；不要一次重写大段模板。
- **不许删 `Mascot2D.vue`**，小幽是品牌灵魂；小幽相关代码除非用户要求否则不碰。
- 不用 emoji 当图标，统一用 `LineIcon.vue`（情绪标签 / 贴纸是内容色，保留）。
- 不主动创建 `.md` / README（用户明确要求时除外）。
- 功能遵循「默认关闭、能力中心可开」，守住情绪标签 / 单卡片 / 小幽互动三个差异化。
- 纯前端无后端，不引重量级第三方库（图表用纯 SVG）。

## 5. 已踩过的坑（别重蹈）

- `dayKey` 已兼容 Date 与 number（时间戳）；传时间戳曾致 `getFullYear is not a function`。
- PowerShell 5：不支持 `&&`；npm 用 `npm.cmd`。
- dev server 只绑 IPv6 `[::1]:5173`，**用 `http://localhost:5173`，`127.0.0.1` 连不上**。
- 浏览器 tab 在后台被节流：截图不可用、`getComputedStyle` 读到的过渡中颜色是起始值（曾误判夜间模式串色）。**以禁用 transition 后重读 / 前台截图为准**，别当成代码 bug。
- 小幽灵元素仅 39×39px，`browser_drag` 命中测试失败且合成事件被大吉祥物 capture 阶段的全局 `onDown` 截走；要拖它，用 `dispatchEvent(new PointerEvent(...))` 直接派发。
- browser_use 验证会在 localStorage 留测试任务；需干净数据时先清 localStorage。
- `vite build` 输出末尾的 recycle_bin 提示是回收 dist 旧文件，**不是错误**；MascotSpine 824KB chunk 警告是良性的。
- Edit 工具结果偶尔混入提示文本，是显示层噪声；判断成功以行号 / 重读为准。
- 若 dev server 显示旧代码：检查根目录 `index.html` 是否被部署产物覆盖（应引用 `/src/main.js` 而非构建后的 hash js）。

## 6. 数据与备份

全部数据存浏览器 localStorage，**与 AI 账号无关，换账号不丢**（它存在本机浏览器里）。

- 存储键：`today-energy-card-tasks`（任务）、`today-energy-card-today-picks`（今日三件）、`today-energy-card-achievements`（成就）、`today-energy-card-settings`（设置）、`today-energy-card-cloud`（云同步凭据，已混淆）
- 任务字段：id, text, mood, moodEmoji, moodLabel, completed, createdAt, completedAt, dueDate, startDate, focusSeconds, note, tags, emoji, subtasks, repeat, repeatWeekdays, pomodoroCount, someday, modules, boardX, boardY
- 应用内已有备份能力（设置中心）：**导出 JSON**（合并 / 覆盖导入）、本地自动版本备份（3s 防抖、留 7 份、可恢复）、WebDAV 云同步（手动上传 / 下载、可选自动同步）、`.ics` 日历导出。
- 建议交接前在设置里点一次「导出备份」存一份 JSON 到磁盘，双保险。

## 7. 建议给新对话的第一句话

> 这是一个 Vue3 + Vite 纯前端项目「计划通」。请先读 HANDOFF.md 和 .trae/specs/ux-revamp/tasks.md（Task 1~14 已全部完成，不要重做）。Phase 2 视觉收口与全量回归已完成（PROCESS.md Day 10–12），下一步按 HANDOFF.md 第 3 节处理部署（需确认）与延后项。改动已本地提交（`a019a09`、`eb0a91c`）、未 push、未部署。约束：回复中文、每步 `npm.cmd run build` 通过、不删 Mascot2D.vue、emoji 图标统一用 LineIcon、较大改动先确认。
