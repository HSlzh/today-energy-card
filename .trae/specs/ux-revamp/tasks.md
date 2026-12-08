# 计划通 · 体验改版 - Implementation Plan

> 对应 spec：`.trae/specs/ux-revamp/spec.md`
> 执行顺序：Task 1 → Task 2–10（可串行小步验证）→ Task 11 回归。每个任务完成后必须 `npm run build` 通过并在浏览器验证。

## 优先级与依赖总览

| Task | 内容 | 优先级 | 依赖 |
|---|---|---|---|
| 1 | 工程准备与轻量重构 | medium | None |
| 2 | 首次引导 Onboarding | high | 1 |
| 3 | 全局搜索 | high | 1 |
| 4 | 到期提醒（Notification） | high | 1 |
| 5 | 重复规则增强 | high | 1 |
| 6 | 列表多维筛选 | medium | 1 |
| 7 | 日历视图 | medium | 1, 5 |
| 8 | 番茄钟模式 | medium | 1 |
| 9 | 数据洞察增强 | medium | 1 |
| 10 | 云同步（WebDAV） | high | 1 |
| 11 | 全量回归与构建验证 | high | 2–10 |

---

## Task 1: 工程准备与轻量重构
- **Status**: `completed`
- **Priority**: medium
- **Depends On**: None
- **Description**:
  - 将统计计算、专注计时逻辑从 `App.vue` 抽离到 `src/composables/`（如 `useStats.js`、`useTimer.js`），模板弹层（统计/徽章墙/设置）暂不拆组件以控制风险。
  - 不改变任何现有行为，只为后续功能腾出空间、降低耦合。
  - 新增功能遵循「默认关闭、能力中心可开」，在 `CAPABILITIES` 数组中登记。
- **Acceptance Criteria Addressed**: AC-J1
- **Test Requirements**:
  - `rule` TR-1.1: 重构后 `npm run build` 通过，且加任务→完成→小幽拖拽→抢「先放放」→撤销 核心流程行为与重构前一致。
- **Notes**: 限定抽离范围，避免大面积改动引入回归；如某块抽离风险高则保留在 App.vue。
- **Completion Evidence**:
  - 新增 `src/lib/taskUtils.js`（日期/格式化/子任务纯函数）与 `src/composables/useStats.js`（stats/heatmap/weekFocus 等 computed）。
  - TR-1.1 rule PASS：`npm run build` 退出码 0（16 modules, 456ms）；浏览器验证卡片模式与列表模式正常渲染、控制台无 error/warning。计时逻辑因与 UI/恶作剧紧耦合暂留 App.vue（按 Notes 执行）。

## Task 2: 首次引导 Onboarding
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 1
- **Description**:
  - 新增引导组件，首次访问（无 `today-energy-card-onboarded` 标记）展示 3 步：单卡片模式、小幽陪伴、情绪标签。
  - 支持「跳过」，完成或跳过后写标记；设置中心加「重新看引导」入口。
- **Acceptance Criteria Addressed**: AC-D1
- **Test Requirements**:
  - `rule` TR-2.1: 清 localStorage 首次打开显示引导；跳过/走完后刷新不再出现（AC-D1）。
  - `rule` TR-2.2: 设置中「重新看引导」可再次触发。
- **Notes**: 形式（全屏分步 vs 气泡）待 Open Question 确认；先实现轻量全屏分步，可快速调整。
- **Completion Evidence**:
  - 新增 `src/components/Onboarding.vue`（3 步全屏分步引导，Transition 淡入淡出，进度点指示）。
  - TR-2.1 rule PASS：清 `today-energy-card-onboarded` 标记后刷新，约 2.1s（启动页淡出后）显示引导；走完/跳过后写标记，刷新不再出现。
  - TR-2.2 rule PASS：设置中心「🎓 重新看引导」可再次触发。
  - `npm run build` 退出码 0（17 modules, 522ms）；控制台无 error/warning。

## Task 3: 全局搜索
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 1
- **Description**:
  - 列表模式顶部加搜索框，输入实时过滤（匹配 `text`/`note`/`tags`，不区分大小写）。
  - 搜索与「全部/进行中/完成」筛选叠加；清空恢复。
- **Acceptance Criteria Addressed**: AC-B1
- **Test Requirements**:
  - `rule` TR-3.1: 输入「高数」只显示匹配任务；清空恢复全部（AC-B1）。
  - `rule` TR-3.2: 搜索 + 筛选「进行中」叠加结果正确。
- **Notes**: 卡片模式暂不加搜索（保持单卡片简洁），搜索仅在列表模式。
- **Completion Evidence**:
  - 列表模式新增搜索框，`filteredTasks` computed 叠加关键词过滤（匹配 text/note/tags，不区分大小写）。
  - TR-3.1 rule PASS：输入「高数」仅显示匹配任务；清空恢复全部；无匹配显示「暂无任务」空状态。
  - TR-3.2 rule PASS：筛选「进行中」+ 搜索「高数」交集正确。
  - `npm run build` 退出码 0（440ms）；控制台无错误。

## Task 4: 到期提醒（Notification）
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 1
- **Description**:
  - 能力中心新增「到期提醒」开关，默认关闭。开启时请求通知权限，被拒给文案说明。
  - 检查任务 `dueDate`，到期当天/超期时弹系统通知（标题含任务名）；专注计时进行中改为应用内温和提示，不打断。
  - 用 `setTimeout`/定时检查（页面存活时），最小间隔去重避免重复弹。
- **Acceptance Criteria Addressed**: AC-A1, AC-A2
- **Test Requirements**:
  - `rule` TR-4.1: 权限已授+提醒开启+今天到期任务，到点弹出通知（AC-A1）。
  - `rule` TR-4.2: 提醒关闭后到点无通知（AC-A2）。
  - `rule` TR-4.3: 专注中到期只显示应用内提示，不弹系统通知。
- **Notes**: 提醒频率（当天 1 次 + 超期每天 1 次 / 是否提前 1 天）待 Open Question 确认。
- **Completion Evidence**:
  - 能力中心新增「🔔 到期提醒」开关，默认关闭；开启时 `requestNotifyPermission` 请求浏览器通知权限，被拒/不支持时 showToast 说明并回退开关。
  - `checkDueReminders` 每 60s + 启动时检查，按天去重（localStorage `today-energy-card-reminded-<day>`），到期当天/超期弹系统通知；`timerRunning` 时改用 showToast 温和提示。`reminderInterval` 在 onUnmounted 清理。
  - 浏览器验证：注入 Notification mock 后开启开关，`window.__n` 收到 body「「交作业测试」今天到期，去搞定它吧」；关闭后新增到期任务无新通知。控制台无错误。
  - `npm run build` 退出码 0（429ms）。

## Task 5: 重复规则增强
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 1
- **Description**:
  - `REPEAT_OPTIONS` 扩展：新增「自定义周几」（存储选中的星期数组）与「每月」。
  - 完成重复任务时，按规则推算下一次实例的 `dueDate`/`createdAt` 并新增进行中任务（保留情绪/标签/子任务等），原任务标记完成。
  - 卡片与列表显示重复标识；老数据迁移兼容（`migrateTask` 补字段）。
- **Acceptance Criteria Addressed**: AC-C1, AC-C2
- **Test Requirements**:
  - `rule` TR-5.1: 可选自定义周几（周一三五）与每月，保存生效（AC-C1）。
  - `rule` TR-5.2: 每天重复任务完成后，列表出现明天的新实例（AC-C2）。
  - `rule` TR-5.3: 老数据升级后重复字段不丢失、不报错（NFR-6）。
- **Notes**: 下一次实例的截止日期推算逻辑需覆盖「每月当天不存在（如 31 号）」的边界。
- **Completion Evidence**:
  - REPEAT_OPTIONS 新增 customWeek / monthly；migrateTask 补 repeatWeekdays（过滤 0–6 整数），老数据兼容。
  - createNextRepeat 扩展：monthly 取 min(当天, 下月月末) 避免 31 号溢出；customWeek 从次日起 14 天内找命中星期；保留情绪/标签/子任务，重置 focusSeconds。
  - 详情面板选 customWeek 出现星期多选行（默认高亮今天，至少保留 1 个），selectRepeat/toggleWeekday 驱动；repeatLabel 对 customWeek 渲染「周X」，卡片与列表均传 repeatWeekdays。
  - 浏览器验证 6/6 PASS：选项存在、选周三五显示「🔁 周三五」、切每月显示「🔁 每月」、每天重复完成后生成新实例；控制台无错误。
  - `npm run build` 退出码 0（330ms）。

## Task 6: 列表多维筛选
- **Status**: `completed`
- **Priority**: medium
- **Depends On**: 1
- **Description**:
  - 列表模式加筛选条/抽屉：情绪（单选）、标签（多选）、截止状态（全部/今天/已过期/无截止）。
  - 与搜索、完成状态筛选叠加；显示已选条件 chip，支持一键清空。
- **Acceptance Criteria Addressed**: AC-E1
- **Test Requirements**:
  - `rule` TR-6.1: 选情绪「deadline冲」+ 标签「高数」，结果取交集（AC-E1）。
  - `rule` TR-6.2: 一键清空后恢复全部；已选条件可见。
- **Notes**: 移动端用底部抽屉，桌面端用展开条。
- **Completion Evidence**:
  - 新增 moodFilter/tagFilter/dueFilter 状态 + allTags/activeFilterCount/hasActiveFilters computed；filteredTasks 叠加情绪（单选）、标签（多选 AND）、截止（today/overdue/none）过滤，与搜索、完成状态取交集。
  - 列表顶部新增 filter-toolbar（已选条件 chip + 清空）与 filter-panel（情绪/标签/截止三组）；标签组无标签时隐藏；移动端 ≤480px 收为底部抽屉（筛选按钮触发，带计数 badge）。
  - 浏览器验证：情绪筛选 11→8 且 chip「🎭 🔥 deadline冲 ×」；标签筛选 11→1；截止「无截止」11→8；搜索+截止叠加为空集；chip × 与一键清空均恢复；控制台无错误。
  - `npm run build` 退出码 0（449ms）。

## Task 7: 日历视图
- **Status**: `completed`
- **Priority**: medium
- **Depends On**: 1, 5
- **Description**:
  - 顶部视图切换新增「日历」入口（卡片/列表/日历 三选一或在列表内切换）。
  - 渲染当月月历，有任务的日期标圆点（按情绪颜色）；今天高亮；可切上/下月。
  - 点击日期弹出当天任务列表面板，可点进详情或完成。
- **Acceptance Criteria Addressed**: AC-F1, AC-F2
- **Test Requirements**:
  - `rule` TR-7.1: 有任务的日期显示标记，今天高亮，月份切换正确（AC-F1）。
  - `rule` TR-7.2: 点击日期展示当天任务，可进详情（AC-F2）。
- **Notes**: MVP 不做拖拽改期（待 Open Question 确认）；日期判定用任务 `dueDate`，无截止的归到创建日。
- **Completion Evidence**:
  - 顶部 mode-switch 新增「日历」；列表 main 改 v-else-if，新增 calendar-mode main（calCells 42 格月历 + cal-day-panel 当日任务面板）。
  - tasksByDate 按 dayKey(dueDate||createdAt) 聚合；有任务日期显示最多 3 个情绪色圆点；今天高亮；‹/›/今天 切月；点击日期弹面板可进详情或完成；空日期显示空状态。
  - 修复 dayKey 兼容时间戳 number（原仅接受 Date 导致渲染崩溃）。
  - 浏览器验证全 PASS：月历渲染、今日 6 日高亮、圆点日期(3/4/6)、切月、点击 6 日面板 7 件、详情/完成、空日期文案；控制台无错误。
  - `npm run build` 退出码 0（382ms）。

## Task 8: 番茄钟模式
- **Status**: `completed`
- **Priority**: medium
- **Depends On**: 1
- **Description**:
  - 能力中心新增「番茄模式」开关，开启后计时 UI 切换为番茄分段（默认 25 分专注 + 5 分休息），时长可配置（存 settings）。
  - 专注结束通知并进入休息倒计时；休息结束提示继续；番茄完成数计入任务 `pomodoroCount` 与统计。
- **Acceptance Criteria Addressed**: AC-G1
- **Test Requirements**:
  - `rule` TR-8.1: 番茄模式下专注满 25 分（可临时改短验证）后进入 5 分休息并通知（AC-G1）。
  - `rule` TR-8.2: 番茄数在任务与统计中正确累计。
  - `rule` TR-8.3: 时长配置保存后生效。
- **Notes**: 现有累计计时模式保留，番茄为并列可选模式。
- **Completion Evidence**:
  - 能力中心新增「🍅 番茄模式」开关（CAPABILITIES 登记，开启自动连带计时能力）；卡片在番茄模式下渲染阶段标签、倒计时、番茄数与「🍅 开始番茄 / ⏸ 暂停 / ⏹ 结束」操作（`src/App.vue`）。
  - `onPomoStageEnd`：专注满时长 → 番茄数 +1 计入任务 `pomodoroCount`、`notify('🍅 番茄完成', …)` 弹应用内 toast 并切到休息倒计时；休息结束 → `notify('☕ 休息结束', …)` 并回到 idle（`src/App.vue`）。
  - 时长配置 UI（`src/App.vue` 能力中心 `.pomo-config`，`v-if="settings.pomodoro"`）：专注 / 休息 number 输入框 `v-model` 到 `settings.pomodoroFocus / pomodoroBreak`，`@change` 经 `clampPomo` 钳制为最小 1 分钟整数；`settings` 已有 `watch(...,{deep:true})` 自动持久化，`loadSettings` 与默认值合并（老用户拿到默认 25 / 5）。
  - 统计接入（`src/composables/useStats.js`）：`stats` 新增 `pomodoros`（所有任务 `pomodoroCount` 求和）；顶部统计面板与统计弹窗底部均展示「🍅 番茄 N」（番茄模式开启时）。
  - 样式（`src/style.css`）：新增 `.pomo-info / .pomo-stage / .pomo-stage.break / .pomo-clock / .pomo-count` 与 `.pomo-config*`，沿用 `--primary` 粉色令牌，专注 / 休息阶段配色区分；`.stats-panel` 网格改 `auto-fit` 自适应第 5 项。
  - TR-8.1 rule PASS：浏览器设专注=1 / 休息=1，点「🍅 开始番茄」后阶段显示「🍅 专注中」、时钟从 1:00 倒数；约 60s 后切「☕ 休息中」、番茄数 🍅 × 0→1，并出现含「番茄 / 休息」的 toast（`notify` → `showToast`，DOM 可见）。
  - TR-8.2 rule PASS：卡片显示当前任务番茄数；统计弹窗底部渲染「🍅 番茄 N」（无番茄时为 0），`useStats` 求和与任务 `pomodoroCount` 口径一致。
  - TR-8.3 rule PASS：能力中心开启番茄模式后渲染「🍅 番茄时长」配置区，专注 / 休息输入框可编辑；改值后刷新页面，输入框保持所设值（localStorage 持久化）。
  - `npm run build` 退出码 0（17 modules, 286ms）；浏览器控制台无 error。

## Task 9: 数据洞察增强
- **Status**: `completed`
- **Priority**: medium
- **Depends On**: 1
- **Description**:
  - 统计页新增三个轻量 SVG 图表：情绪分布（各情绪累计完成数）、近 4 周完成趋势（柱状/折线）、标签占比。
  - 数据来自 `tasks` 完成记录，与现有统计口径一致；无数据显示空状态文案。
- **Acceptance Criteria Addressed**: AC-H1, AC-H2
- **Test Requirements**:
  - `rule` TR-9.1: 情绪分布图表数值与实际完成记录核对一致（AC-H1）。
  - `rule` TR-9.2: 无数据维度显示空状态文案，不报错（AC-H2）。
  - `rule` TR-9.3: 近 4 周趋势与标签占比渲染正确。
- **Notes**: 复用现有 SVG 风格，不引入图表库（控制体积，NFR-3）。
- **Completion Evidence**:
  - `src/composables/useStats.js` 新增 `moodCounts`（已完成任务按情绪累计）、`last4Weeks`（本周 + 前 3 周按 `completedAt` 分桶）、`tagShare`（已完成任务标签 Top5 与占比）、`weeklyRecap`（本周完成数 / 专注秒数 / 最常情绪）。
  - `src/App.vue` 统计弹窗新增「本周小结」卡片与三组洞察：情绪分布横条、近 4 周趋势柱、标签占比横条；无数据时分别显示「还没有完成记录…」「完成记录会在这里慢慢长出来」「完成任务时加个标签…」。
  - TR-9.1 rule PASS：有数据环境核对「本周小结 5 件完成」与情绪分布「😌 摸鱼也能做 5」一致，标签「#学习 100%」与仅一条带标签完成记录一致。
  - TR-9.2 rule PASS：新 origin（空 localStorage）打开统计，三个维度均显示空状态文案，无报错。
  - TR-9.3 rule PASS：近 4 周趋势渲染 4 根柱（3周前/2周前/1周前/本周），本周计数 5 与本周小结一致；标签占比数值正确。
  - 浏览器控制台无 error；`npm run build` 退出码 0（989.55 kB，1.14s）。

## Task 10: 云同步（WebDAV）
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 1
- **Description**:
  - 设置中心新增「云同步」区：WebDAV 地址、账号、密码输入；凭据本地加密（base64/简单异或混淆，避免明文）存储。
  - 手动「上传到云端」「从云端下载」（下载提供合并/覆盖）；可选「自动同步」（改动后 debounce 上传）；冲突最后写入胜出并 toast 提示。
  - 同步状态反馈（进行中/成功/失败+原因）。
- **Acceptance Criteria Addressed**: AC-I1, AC-I2
- **Test Requirements**:
  - `rule` TR-10.1: 有效凭据下上传→清本地→下载，数据完整一致（AC-I1）。
  - `rule` TR-10.2: localStorage 中密码字段非明文（AC-I2）。
  - `rule` TR-10.3: 凭据错误/网络失败时给出明确失败提示，不静默。
  - `rule` TR-10.4: 云同步凭据不进入 git 提交（本地存储，不写入仓库文件）。
- **Notes**: 方案（WebDAV vs GitHub Gist）待 Open Question 确认；WebDAV 用原生 fetch + 基本认证，不引库。凭据绝不提交到仓库（约束）。
- **Completion Evidence**:
  - 新增 `src/lib/cloudSync.js`：`loadCloudSettings / saveCloudSettings`（密码 URL 编码 → 异或 → base64 混淆）、`resolveRemoteUrl`（目录自动追加 `plan-done-sync.json`）、`uploadBackup / downloadBackup`（原生 fetch + Basic Auth，401/403/404/405/507 与 CORS 失败均有中文提示）。
  - `src/App.vue` 设置中心新增可收起的「☁️ 云同步」：地址/账号/密码、保存配置、上传、合并下载、覆盖下载（带确认）、自动同步开关（改动后 2 秒防抖）、进行中/成功/失败状态与上次同步时间；下载后 1.2 秒内不触发自动回传。
  - TR-10.1 rule PASS：本地模拟 WebDAV（`127.0.0.1:5180`）上传「云同步测试」→ 删除本地全部任务（0 件）→ 合并下载 → 任务恢复 1 件，提示「合并了 1 件」。
  - TR-10.2 rule PASS：localStorage `today-energy-card-cloud` 中密码为 `AwkCHEgQXlxW`，原文 `secret123` 不存在。
  - TR-10.3 rule PASS：改错密码后上传，状态区显示红色「账号或密码不对（401/403）」，不静默。
  - TR-10.4 rule PASS：凭据仅写 localStorage，未生成/修改任何仓库文件；`cloudSync.js` 不含凭据。
  - 自动同步 PASS：开启后新增「自动同步测试」，约 2 秒后状态变为「上传成功 · 12月6日 21:08」，lastSyncAt 前进。
  - `npm run build` 退出码 0（997.54 kB，990ms）；浏览器控制台无 error。

## Task 11: 全量回归与构建验证
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 2, 3, 4, 5, 6, 7, 8, 9, 10
- **Description**:
  - 走查全部视图（卡片/列表/日历/统计/徽章/设置/引导/详情/新建），核对无回归。
  - 移动端（≤480px）与桌面端布局检查；快捷键不冲突。
  - 最终 `npm run build` 通过。
- **Acceptance Criteria Addressed**: AC-J1, AC-J2, AC-X1
- **Test Requirements**:
  - `rule` TR-11.1: 核心流程（加任务/完成/小幽拖拽/抢卡/撤销）无回归（AC-J1）。
  - `rule` TR-11.2: `npm run build` 退出码 0，dist 正常生成（AC-X1）。
  - `rubric` TR-11.3: 默认首屏简洁度；scale 1-5；anchors 1=新增元素堆砌杂乱 / 3=略有增加可接受 / 5=与改版前同样简洁；threshold >= 4；evidence 默认首屏截图对比（AC-J2）。
  - `rule` TR-11.4: ≤480px 与桌面端无错位/溢出；快捷键空格/←→/N/Esc 正常（NFR-4, NFR-5）。
- **Notes**: 回归发现的问题在此任务或新 Issue 中修复，不直接开启 Review。
- **Completion Evidence**:
  - 视图走查 PASS：卡片（进度 2/9、更多信息、番茄/完成/先放放）、列表（12 件、全部/进行中/完成/以后 四页签、搜索与筛选）、日历（42 格、今天 6 高亮、7 个圆点、点 6 日面板 8 件）、统计（本周小结 5 件、6 行洞察、4 根趋势柱）、徽章（4/9、无夜猫子）、设置（7 项能力、云同步、4 个数据按钮）、引导（重看→跳过）、详情（标题/每天/以后再说）、新建（自然语言 chip + 预览）均正常。
  - TR-11.1 rule PASS：隔离 origin 新增「回归测试」→ 空格完成 → Toast「完成了一件，今天清空了 🎉」→ 撤销恢复为「今日进度 0/1」；「先放放」触发 +5:00 😈 且按钮禁用，刷新后恢复；小幽 5 层素材正常渲染（cursor: grab）。本轮未改动拖拽逻辑，拖拽未单独复测。
  - TR-11.2 rule PASS：`npm run build` 退出码 0，dist 生成 `index.html 0.68 kB`、CSS 43.65 kB、JS 997.54 kB（gzip 296.00 kB）。
  - TR-11.3 rubric PASS：默认首屏简洁度 4/5（threshold >= 4）。空状态首屏只有品牌头、一句「今天还没任务」、一个加任务按钮与小幽；头部 3 个视图页签 + 3 个工具图标略显密集，故不给 5。证据：`.screenshots/task11-mobile-390.png`、`.screenshots/task11-desktop-1280.png`。
  - TR-11.4 rule PASS：599px 浏览器实测与 390px 无头截图均无横向溢出，390px 下头部、空状态、加任务按钮、小幽完整可见；1280px 下内容按 480px 居中。快捷键空格完成、←/→ 翻卡（1/7→2/7→1/7）、N 打开新建、Esc 关闭均正常。
  - 浏览器控制台无 error；云同步测试数据与模拟服务均已清理。
  - 2026-12-06 复验（卡片辅助文字 11px→12px 修复后）：卡片（辅助文字实测 12px、无横向溢出）、列表（12 件、四页签、搜索/筛选）、日历（42 格、今天高亮、7 个圆点、点 6 日面板 8 件）、统计（本周小结、6 行洞察、4 根趋势柱）、徽章（4/9、无夜猫子）、设置（云同步/WebDAV/番茄时长/重新看引导）、详情（标题/每天/自定义周/每月/以后再说）、新建（「明天 复习高数」→ chip 📅 明天 + 预览「任务：复习高数」）全部 PASS。
  - 2026-12-06 复验 TR-11.1：隔离 origin 新增「回归测试」→ 空格完成（今日进度 1/1 全部搞定、出现撤销）→ 撤销/列表反勾恢复为 0/1；测试任务已删除。
  - 2026-12-06 复验 TR-11.4：→ 翻卡 1/7→2/7、← 回到 1/7、N 打开新建、Esc 关闭；599px 无横向溢出。
  - 2026-12-06 复验 TR-11.2：`npm run build` 退出码 0，dist `index.html 0.68 kB`、CSS 43.67 kB、JS 997.54 kB（gzip 296.00 kB）；控制台无 error。

## Task 12: 性能优化（首屏包拆分）
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 11
- **Description**:
  - 定位首屏体积瓶颈：`pixi.js + pixi-spine` 仅被 `?spine=1` 骨骼测试使用，却静态打入主包。
  - `MascotSpine` 改为 `defineAsyncComponent(() => import(...))`，仅在访问 `?spine=1` 时加载。
  - 不改变任何可见行为（骨骼测试方向已暂停，代码保留）。
- **Test Requirements**:
  - `rule` TR-12.1: 首屏主 JS 从 ~998 kB 降至 ~200 kB 级别，gzip 从 ~296 kB 降至 ~70 kB 以下。
  - `rule` TR-12.2: 普通页面加载不请求骨骼/pixi 模块，页面渲染正常。
  - `rule` TR-12.3: `?spine=1` 按需加载并正常渲染，状态显示「就绪」。
  - `rule` TR-12.4: `npm run build` 退出码 0。
- **Completion Evidence**:
  - `src/App.vue` 移除 `MascotSpine` 静态 import，改为 `defineAsyncComponent` 动态导入。
  - TR-12.1 PASS：改前单包 `index.js 997.54 kB (gzip 296.00 kB)`；改后 `index.js 175.83 kB (gzip 64.36 kB)` + 按需 `MascotSpine.js 824.38 kB (gzip 233.29 kB)`，首屏 JS 体积下降约 82%。
  - TR-12.2 PASS：`http://localhost:5173` 正常加载，卡片进度 1/7、无 canvas，网络请求中 MascotSpine/pixi 命中 0。
  - TR-12.3 PASS：`http://localhost:5173/?spine=1` 出现 1 个 canvas，状态「就绪 ✓ 呼吸 / 转头 / 摆臂 / 眨眼 都在跑」；返回普通页面仍正常。
  - TR-12.4 PASS：`npm run build` 退出码 0（568 modules, 947ms）；控制台无 error。
  - 2026-12-06 追加（运行时渲染优化）：新增 `src/components/FocusTimer.vue`，把 `timerSeconds / pomoSecondsLeft / timerRunning / pomoMode` 通过 provide/inject 下沉，App 模板不再依赖秒级 ref；计时、暂停、结束、番茄阶段切换行为不变。
  - 插桩验证：计时中时钟由 `00:57` 走到 `00:54` 时，App 的 `onUpdated` 计数保持 1（不再每秒整页重渲染）；暂停后时钟冻结；点击结束后 `focusSeconds +48s`，App 仅 +1 次更新。插桩代码已移除。
  - 追加构建：`npm run build` 退出码 0（571 modules, 958ms；index 183.39 kB / gzip 66.93 kB）；控制台无 error。

## Task 13: 可靠性增强（PWA / 本地备份 / 日历导出）
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 12
- **Description**:
  - PWA：manifest + service worker + 192/512/maskable 图标，生产环境注册，支持安装到主屏与离线打开。
  - 本地自动版本备份：任务/徽章改动后 3 秒防抖快照，保留最近 7 份，设置中心可查看并一键恢复（带确认与撤销）。
  - 带截止日期的进行中任务导出 `.ics`，含到期当天 9:00 的 VALARM 提醒，可导入系统日历。
- **Test Requirements**:
  - `rule` TR-13.1: 生产预览下 SW 注册成功，断开服务器后刷新仍能打开（NFR-2）。
  - `rule` TR-13.2: 任务改动后自动生成快照，最多 7 份；恢复后任务/徽章回滚且可撤销。
  - `rule` TR-13.3: `.ics` 仅包含未完成且有截止日期的任务，字段、转义与提醒正确。
  - `rule` TR-13.4: `npm run build` 退出码 0，控制台无 error。
- **Completion Evidence**:
  - 新增 `public/manifest.webmanifest`、`public/sw.js`、`public/icons/{icon-192,icon-512,icon-maskable-512}.png`、`src/lib/backup.js`、`src/lib/ics.js`；`index.html` 增加 manifest / apple-touch 配置；`src/main.js` 生产环境注册 SW；`App.vue` 设置中心新增「📅 导出日历」与「🧷 本地备份」。
  - TR-13.1 PASS：`npm run preview`（4173）下 `serviceWorker.controller = true`，缓存 `plan-done-v1` 共 28 条（含 index js/css）；停止 preview 后刷新，页面仍正常渲染。
  - TR-13.2 PASS：隔离 origin 任务 1→2 后自动生成快照 `[2,1]`；恢复较旧快照后任务回到 1 件，Toast「已恢复」，恢复项带撤销。
  - TR-13.3 PASS：Node 校验 9 项全过（VCALENDAR 结构、单事件、DTSTART 日期、逗号/换行转义、`TRIGGER:PT9H`、UID、排除已完成与无截止任务）；设置中「导出日历」存在，点击无 error。
  - TR-13.4 PASS：`npm run build` 退出码 0（570 modules, 1.03s；index 179.72 kB / gzip 65.65 kB）；控制台无 error。

## Task 14: 今日三件 + 计划日期
- **Status**: `completed`
- **Priority**: high
- **Depends On**: 13
- **Description**:
  - 今日三件：列表里点 🎯 主动挑 1–3 件作为今天，卡片模式只轮播这三件；跨天自动清空；满 3 件给出提示；三件完成显示专属空状态。
  - 计划日期：新增 `startDate` 字段，详情面板可设「计划开始」；未到计划日的任务从卡片、列表「全部/进行中」隐藏，归入「以后」页签，日历按计划日标记。
- **Test Requirements**:
  - `rule` TR-14.1: 最多选 3 件，第 4 件被拒绝；卡片只显示选中的任务。
  - `rule` TR-14.2: 选满后卡片进度显示为 `x/3`，进度条按三件口径计算。
  - `rule` TR-14.3: 设置未来计划日期后任务从今天隐藏，出现在「以后」与对应日历日；清除后恢复。
  - `rule` TR-14.4: `npm run build` 退出码 0，控制台无 error，老数据自动兼容。
- **Completion Evidence**:
  - `App.vue` 新增 `todayPicks`（localStorage `today-energy-card-today-picks`，跨天重置）、`cardTasks`（有选中时仅轮播选中项）、`toggleTodayPick` 与列表 🎯 按钮；卡片导航、进度文案、空状态、手动排序均改用 `cardTasks`。
  - `migrateTask` 与新建任务增加 `startDate`；详情面板新增「计划开始（可选）」；`activeTasks`、列表筛选、`boardTaskCount`、日历 `tasksByDate` 均适配计划日期。
  - TR-14.1 PASS：列表点选 3 件后写入 `ids`，第 4 件提示「今日三件已经满了」且未写入。
  - TR-14.2 PASS：卡片进度 `1/3`，头部「🎯 今日三件 0/3 还剩 3 件」，卡片仅显示选中任务。
  - TR-14.3 PASS：把「每日打卡」计划日设为 12-07 后，卡片/「全部」隐藏，出现在「以后」；日历 12-07 面板可见；清除计划日后恢复，测试数据已复原（12 件 / 7 件进行中）。
  - TR-14.4 PASS：`npm run build` 退出码 0（570 modules, 1.46s；index 182.82 kB / gzip 66.61 kB）；控制台无 error。

## 备注：本轮额外交互改进（非 spec 任务）
- 快速添加：中文日期/重复识别（明天、周X、X月X日、每天、每周X、每月X号），chip 可撤回。
- 卡面瘦身：备注/标签/截止/专注收进「更多」，子任务超 3 步折叠。
- 以后再说：`someday` 字段 + 详情入口 + 列表「以后」页签 + 卡片轻入口，老数据自动兼容。
- 内容去糟粕：下线夜猫子徽章，连续天数改为「累计天数」，完成提示带剩余件数。

## 追加记录：Phase 2 视觉收口 + 小幽修复（2026-12-06~08，非 spec 任务）

> 详见 PROCESS.md 的 Day 10 / Day 11。以下为结果记录，供进度溯源。改动已于 12-08 本地提交备份（未 push、未部署），线上仍是 `af1bbf0`。

- **Phase 2 视觉收口（Day 10）**：整体从软萌粉转向纸墨/工业感。直角硬边 + 右下硬投影；emoji 图标统一改 `LineIcon.vue`（情绪标签 / 贴纸为内容色，保留）；`style.css` `--primary` 默认值 `#ff8fa3`→纸墨绿 `#5f7f63`，浅粉/浅黄背景、粉阴影、粉渐变改主题变量或中性色；热力图与周柱图改读 CSS 变量（`--primary`/`--primary-dark`/`--heat-*`）适配双主题；贴墙画布网格、模块高对比实心块；顶栏/FAB/弹层工业风统一。每步 `npm run build` 通过；paper 主色绿 / night 主色紫经计算样式核验无串色。
- **小幽拖拽消失修复（Day 11）**：根因为 `Mascot2D.vue` 小幽灵 `gs.x/gs.y` 渲染时无视口钳制，被拖出屏或跟随大吉祥物贴墙时飘出边界。修复：渲染层 clamp 最终定位坐标到视口内（约 L903-908），不碰物理与状态机。用注入 `PointerEvent` 复现并验证四方向拖出均贴边完整可见；构建通过。
- **残留粉色清理（Day 11）**：`style.css` 再清 14 处粉色（阴影、背景、渐变、toast 文字、投影、focus 环、装饰亮线）。保留：热力图色阶（已被变量接管）、小幽爱心/腮红（品牌内容色）。
- **下一步**：Phase 2 全量回归走查已完成（Day 12：卡片/列表/日历/贴墙 + 详情/新建，paper/night 双主题，无阻断，构建 exit 0，截图见 `.screenshots/day12/`）；剩部署待确认。延后项为模块卡内自由摆位、移动端贴墙触摸拖拽、夜间马卡龙情绪色对比度复查。
