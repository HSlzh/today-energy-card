<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted, defineAsyncComponent, provide } from 'vue'
import { gsap } from 'gsap'
import BrandLogo from './components/BrandLogo.vue'
import Mascot from './components/Mascot2D.vue'
import Onboarding from './components/Onboarding.vue'
import FocusTimer from './components/FocusTimer.vue'
import TaskCard from './components/TaskCard.vue'
import StickerIcon from './components/StickerIcon.vue'
import LineIcon from './components/LineIcon.vue'
import { useStats } from './composables/useStats'
import { STICKER_KEYS, isStickerKey } from './lib/stickers'
import {
  formatFocus, formatClock, dueDiffDays, formatDue, dueClass,
  subtaskDone, subtaskPct, tsToDateInput, dayKey,
} from './lib/taskUtils'
import { parseQuickInput } from './lib/quickParse'
import { loadCloudSettings, saveCloudSettings, uploadBackup, downloadBackup } from './lib/cloudSync'
import { loadBackups, saveBackup, BACKUP_LIMIT } from './lib/backup'
import { downloadICS } from './lib/ics'

// ===== Spine 骨骼动画测试入口：访问 ?spine=1 全屏渲染骨骼版小幽 =====
const showSpineTest = new URLSearchParams(window.location.search).has('spine')
// 骨骼版仅测试入口使用，按需加载，避免 pixi 进入首屏包
const MascotSpine = defineAsyncComponent(() => import('./components/MascotSpine.vue'))

// ===== 情绪标签定义（含排序权重：决定单卡片显示的优先级） =====
const MOODS = [
  { key: 'urgent',  emoji: '🔥', label: 'deadline冲', weight: 1, color: '#ffb3b3', textColor: '#c0392b' },
  { key: 'medium',  emoji: '💪', label: '有点难',     weight: 2, color: '#ffd8a8', textColor: '#b5651d' },
  { key: 'excited', emoji: '✨', label: '期待ing',    weight: 3, color: '#ffeaa7', textColor: '#b7950b' },
  { key: 'easy',    emoji: '😌', label: '摸鱼也能做', weight: 4, color: '#a8d8ea', textColor: '#2c6e8f' },
  { key: 'chill',   emoji: '🛌', label: '摆烂也ok',   weight: 5, color: '#d4c5e0', textColor: '#5b3a70' },
]

// ===== 成就定义（已扩展：任务级 + 趣味方向） =====
const ACHIEVEMENTS = [
  { id: 'first',    name: '开冲！',     desc: '完成第一件事',              emoji: '🎉', check: (s) => s.total >= 1 },
  { id: 'triple',   name: '三连击',     desc: '完成 3 件事',               emoji: '🏅', check: (s) => s.total >= 3 },
  { id: 'ten',      name: '能量王',     desc: '累计完成 10 件',            emoji: '🏆', check: (s) => s.total >= 10 },
  { id: 'streak3',  name: '三天连轴',   desc: '连续 3 天有完成记录',       emoji: '🔥', check: (s) => s.streak >= 3 },
  { id: 'focus25',  name: '专注达人',   desc: '累计专注满 25 分钟',        emoji: '🧠', check: (s) => s.focused >= 1500 },
  { id: 'earlybird',name: '早起鸟',     desc: '早上 8 点前完成一件事',     emoji: '🌅', check: (s) => s.earlyBird },
  { id: 'rhythm',   name: '节奏不错',   desc: '一天内完成 3 件事',         emoji: '🎵', check: (s) => s.todayDone >= 3 },
  { id: 'weekend',  name: '周末战士',   desc: '周六或周日完成一件事',      emoji: '🎈', check: (s) => s.weekendWarrior },
  { id: 'listmaster',name: '清单控',    desc: '完成一件带子任务的任务',    emoji: '📋', check: (s) => s.subtaskMaster },
]

// 老版本可能存过已下线的徽章 id，读取时过滤，避免「9 / 8」这种计数错乱
const validAchievementIds = new Set(ACHIEVEMENTS.map(a => a.id))
const sanitizeAchievements = (list) =>
  Array.isArray(list) ? list.filter(id => validAchievementIds.has(id)) : []

// ===== 可选的精细化能力（插件式，默认全部关闭） =====
const CAPABILITIES = [
  { key: 'timer',       icon: 'clock',    name: '专注计时', desc: '给每件事计时，记录真实投入时长' },
  { key: 'sortControl', icon: 'sort',     name: '排序调控', desc: '自己决定卡片顺序，或按紧急度自动排' },
  { key: 'dueDate',     icon: 'calendar', name: '截止日期', desc: '给任务设 DDL，快到期自动置顶提醒' },
  { key: 'dueReminder', icon: 'bell',     name: '到期提醒', desc: '任务到期时浏览器通知提醒你，专注中只温和提示' },
  { key: 'pomodoro',    icon: 'tomato',   name: '番茄模式', desc: '25 分钟专注 + 5 分钟休息，番茄数自动累计（会一并开启专注计时）' },
  { key: 'stats',       icon: 'chart',    name: '数据统计', desc: '看今日/本周完成数与总专注时长' },
  { key: 'mischief',    icon: 'ghost',    name: '小幽的恶作剧', desc: '偶尔抢走「先放放」，让你多想一秒' },
]

const DEFAULT_SETTINGS = { theme: 'paper', timer: false, sortControl: false, dueDate: false, dueDateKeep: [], dueReminder: false, pomodoro: false, pomodoroFocus: 25, pomodoroBreak: 5, stats: false, mischief: true }

// 番茄常用组合（点一下就换，不用自己算）
const POMO_PRESETS = [
  { label: '15 + 3', focus: 15, rest: 3 },
  { label: '25 + 5', focus: 25, rest: 5 },
  { label: '45 + 10', focus: 45, rest: 10 },
  { label: '50 + 10', focus: 50, rest: 10 },
]

// ===== 排序模式 =====
const SORT_MODES = [
  { key: 'mood',   label: '情绪优先', emoji: '🎭' },
  { key: 'newest', label: '最新优先', emoji: '🆕' },
  { key: 'due',    label: '最急优先', emoji: '⏰' },
  { key: 'manual', label: '手动排序', emoji: '🔀' },
]

// ===== 自绘贴纸池（统一印章风格，替代系统 emoji） =====
const STICKERS = STICKER_KEYS

// ===== 完成夸奖语 =====
const PRAISES = [
  '稳！', '漂亮！', '今天状态不错 ✨', '这一下很关键', '又搞定一件 👏',
  '效率在线 ⚡', '保持这个节奏', '你可以的！', '干得漂亮 🌟', '轻松拿下',
]

// ===== 每日一句鼓励（按日期固定，同一天看到同一句） =====
const DAILY_QUOTES = [
  '不用做很多，先做一件。',
  '今天的你，比昨天多完成一点点就好。',
  '一件小事做完，胜过十件在想。',
  '慢一点也没关系，方向对就行。',
  '累了就歇会儿，歇完再战。',
  '把大的拆小，就没那么吓人了。',
  '你不是懒，只是不知道从哪开始。先做最小的那件。',
  '今天也可以只完成一件事，那也算赢。',
  '状态不好就降低标准，别停就行。',
  '翻一张卡片，做一件事，就这么简单。',
  '难的那件，往往是做完最爽的那件。',
  '允许自己摆烂，也允许自己突然发力。',
]

// ===== 重复规则 =====
const REPEAT_OPTIONS = [
  { key: 'none',       label: '不重复' },
  { key: 'daily',      label: '每天' },
  { key: 'weekly',     label: '每周' },
  { key: 'customWeek', label: '自定义周' },
  { key: 'monthly',    label: '每月' },
]
const WEEKDAY_SHORT = ['日', '一', '二', '三', '四', '五', '六']

// ===== 响应式数据 =====
const tasks = ref([])
const newTaskText = ref('')
const newTaskDue = ref('')
const selectedMood = ref('easy')
const showAddForm = ref(false)
const filter = ref('all')
const searchKeyword = ref('')
const moodFilter = ref('all')
const tagFilter = ref([])
const dueFilter = ref('all')
const showFilterDrawer = ref(false)
// 只用 UA 判断真手机，不用窗口宽度/触屏，避免电脑窄窗口或触屏电脑被误伤
const isMobileDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent)
const initialView = !isMobileDevice && new URLSearchParams(window.location.search).get('view') === 'board' ? 'board' : 'card'
const viewMode = ref(initialView)
const cardIndex = ref(0)
const cardShowMore = ref(false)
const cardSubsExpanded = ref(false)
const showCelebration = ref(false)
const floatingEmojis = ref([])
const praiseText = ref('')
const showAchievement = ref(null)
const unlockedAchievements = ref([])

// ===== 品牌启动页 + 吉祥物互动 =====
const showSplash = ref(true)
const splashLogoEl = ref(null)
const splashTitleEl = ref(null)
const splashSloganEl = ref(null)
const onboardingVisible = ref(false)
const mascotBubble = ref('')
const mascotHappy = ref(false)
const mascotRef = ref(null)
const completeBtnEl = ref(null)
// 「先放放」抢夺：被她没收后一直拿在手里，只有点她才会还
const skipFlying = ref(false)
const skipHeld = ref(false)   // 卡片已经被她拿稳（切到掩嘴偷笑）
const skipPocket = ref(false) // 已经把卡片藏到身后
const skipBtnEl = ref(null)
const skipStealTaskId = ref(null)
// 恶作剧加时：真实加到专注计时上的 5 分钟，点她可撤销
const mischiefPenalty = ref(null) // { taskId, seconds, mode: 'timer' | 'focus' }
const mischiefLeft = ref(-1)      // 幽灵倒计时剩余秒数（-1 = 不显示）
let mischiefTimer = 0
const MISCHIEF_SECONDS = 300
let skipFlyRaf = 0
let skipBaseRect = null
let lastSkipStealAt = 0
let skipStealToken = 0
let mascotTimer = null
const MASCOT_LINES = [
  '今天也可以慢慢来～',
  '我陪你一起搞定它！',
  '完成一件我就夸你一次 ✨',
  '别忘了喝水哦 💧',
  '累了就歇会儿，不丢人',
  '你已经很棒啦',
  '要不先把最难的那件干掉？',
  '翻一张卡片，做一件事就好',
]
// 吉祥物气泡
function setPetBubble(text, ms = 3000) {
  mascotBubble.value = text
  if (mascotTimer) clearTimeout(mascotTimer)
  mascotTimer = setTimeout(() => { mascotBubble.value = '' }, ms)
}

// 点吉祥物 → 手里有没收的「先放放」就先还她；否则冒一句鼓励的话
const pokeMascot = () => {
  if (skipFlying.value) {
    releaseHeldSkip()
    return
  }
  setPetBubble(MASCOT_LINES[Math.floor(Math.random() * MASCOT_LINES.length)], 2800)
}

// 吉祥物自己想说的话（拖拽 / 探头 / 挽留）
const onPetSay = (text) => setPetBubble(text, 3200)

// ===== 待机小剧场：她凑过去戳标题，把「今」字戳掉，再慌忙按回去 =====
const titleShake = ref(false)
const titleDropped = ref(false)
let idleShowTimer = null
let showTimers = []

const playPokeShow = () => {
  if (tasks.value.length > 0) return
  showTimers.forEach(clearTimeout)
  showTimers = []

  // 1. 标题整排轻抖一下；小幽本身不自动跳起
  titleShake.value = true
  showTimers.push(setTimeout(() => { titleShake.value = false }, 620))
  // 2. 「今」字被戳掉
  showTimers.push(setTimeout(() => { titleDropped.value = true }, 340))
  showTimers.push(setTimeout(() => { mascotBubble.value = '啊…把字戳掉了' }, 420))
  // 3. 慌忙按回去
  showTimers.push(setTimeout(() => { titleDropped.value = false }, 1350))
  showTimers.push(setTimeout(() => { mascotBubble.value = '装回去了，呼～' }, 1500))
  showTimers.push(setTimeout(() => { mascotBubble.value = '' }, 3800))
}

// 空状态静置 9 秒后自己演一场；一有任务就取消
watch(
  () => tasks.value.length === 0,
  (isEmpty) => {
    if (idleShowTimer) clearTimeout(idleShowTimer)
    if (isEmpty) idleShowTimer = setTimeout(playPokeShow, 9000)
  },
  { immediate: true }
)

// 能力开关 + 能力中心
const settings = ref({ ...DEFAULT_SETTINGS })
const showSettings = ref(false)

// 关闭「截止日期」时：询问哪些任务保留（只列已经在用的）
const dueKeepPrompt = ref(null)
const dueKeepSelected = ref([])
const confirmDueKeepOff = () => {
  settings.value.dueDate = false
  settings.value.dueDateKeep = [...dueKeepSelected.value]
  dueKeepPrompt.value = null
  dueKeepSelected.value = []
}
const cancelDueKeepOff = () => {
  dueKeepPrompt.value = null
  dueKeepSelected.value = []
}

// 云同步
const cloud = ref({ url: '', user: '', pass: '', auto: false, lastSyncAt: 0 })
const cloudBusy = ref(false)
const cloudStatus = ref({ type: '', text: '' })
let cloudAutoTimer = null
let cloudApplying = false
let cloudAutoReady = false

// 排序
const sortMode = ref('mood')

// 专注计时
const timerTaskId = ref(null)
const timerRunning = ref(false)
const timerSeconds = ref(0)
let timerInterval = null
let reminderInterval = null
const pomoMode = ref('idle')          // 'idle' | 'focus' | 'break'
const pomoSecondsLeft = ref(0)

// 任务详情面板（单个任务的功能化）
const detailTask = ref(null)      // 编辑中的任务副本
const draftTagInput = ref('')
const draftSubInput = ref('')
const draftDue = ref('')
const draftStart = ref('')
const showDetailAdd = ref(false)   // 「添加功能」图标面板
const draftKeepDue = ref(false)    // 总开关关着时，这个任务是否单独启用截止日

// 徽章墙
const showBadgeWall = ref(false)
// 数据统计页
const showStats = ref(false)

// 撤销提示条
const toast = ref(null)
let toastTimer = null

// 导入备份用的隐藏文件选择框
const importFileEl = ref(null)
const importMode = ref('overwrite')
const backupList = ref([])

// ===== 今日三件：主动挑 1–3 件，只在今天有效 =====
const TODAY_PICK_KEY = 'today-energy-card-today-picks'
const dayStamp = () => {
  const d = new Date()
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}
// 取某个时间戳当天的 00:00（本地时区）
const startOfDay = (ms) => {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
const todayPickDate = ref(dayStamp())
const todayPicks = ref([])
const dayTick = ref(0)
const loadTodayPicks = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(TODAY_PICK_KEY) || 'null')
    if (raw && raw.date === dayStamp() && Array.isArray(raw.ids)) {
      todayPickDate.value = raw.date
      todayPicks.value = raw.ids
      return
    }
  } catch (e) {}
  // 跨天自动清空，今天重新选
  todayPickDate.value = dayStamp()
  todayPicks.value = []
  try { localStorage.removeItem(TODAY_PICK_KEY) } catch (e) {}
}
const saveTodayPicks = () => {
  try {
    localStorage.setItem(TODAY_PICK_KEY, JSON.stringify({ date: todayPickDate.value, ids: todayPicks.value }))
  } catch (e) {}
}

const STORAGE_KEY = 'today-energy-card-tasks'
const ACH_KEY = 'today-energy-card-achievements'
const SETTINGS_KEY = 'today-energy-card-settings'
const VERSION_KEY = 'today-energy-card-version'
const DATA_VERSION = 2

// ===== 任务模块：每个任务独立装配，卡片按装配渲染 =====
const MODULES = [
  { key: 'subtasks', icon: 'check',    name: '子任务' },
  { key: 'deadline', icon: 'calendar', name: '截止日' },
  { key: 'note',     icon: 'note',     name: '备注' },
  { key: 'tags',     icon: 'tag',      name: '标签' },
  { key: 'repeat',   icon: 'repeat',   name: '重复' },
]
const MODULE_KEYS = MODULES.map(m => m.key)
// 老数据没有 modules 字段：按已有内容推断它装了哪些模块
const inferModules = (t) => {
  const list = []
  if ((t.subtasks || []).length) list.push('subtasks')
  if (t.dueDate) list.push('deadline')
  if (t.note) list.push('note')
  if ((t.tags || []).length) list.push('tags')
  if (t.repeat && t.repeat !== 'none') list.push('repeat')
  return list
}

// 旧数据迁移：补齐缺失字段，保证老数据也能正常用
const migrateTask = (t) => {
  const repeat = t.repeat && t.repeat !== 'none' ? t.repeat : 'none'
  // 历史 bug：重复任务被提前勾选到了未来的日期。读到这类数据时退回未完成，
  // 并把开始日设成它本该出现的那天，避免又挤进今天的列表。
  const advFuture = repeat !== 'none' && !!t.dueDate && t.dueDate > endOfToday()
  return {
    id: t.id ?? Date.now() + Math.random(),
    text: String(t.text || ''),
    mood: MOODS.some(m => m.key === t.mood) ? t.mood : 'easy',
    moodEmoji: t.moodEmoji || '😌',
    moodLabel: t.moodLabel || '摸鱼也能做',
    completed: advFuture ? false : !!t.completed,
    createdAt: t.createdAt || Date.now(),
    completedAt: advFuture ? null : (t.completedAt || null),
    dueDate: t.dueDate || null,
    startDate: t.startDate || (advFuture ? startOfDay(t.dueDate) : null),
    focusSeconds: t.focusSeconds || 0,
    note: t.note || '',
    tags: Array.isArray(t.tags) ? t.tags : [],
    // 旧贴纸 tomato 已换成 cherry（Lucide 底稿），读到旧值自动迁移
    emoji: t.emoji === 'tomato' ? 'cherry' : (t.emoji || ''),
    subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
    repeat,
    repeatWeekdays: Array.isArray(t.repeatWeekdays)
      ? t.repeatWeekdays.filter(d => Number.isInteger(d) && d >= 0 && d <= 6)
      : [],
    pomodoroCount: t.pomodoroCount || 0,
    someday: !!t.someday,
    // null = 老数据待迁移；数组 = 这个任务自己的模块装配
    modules: Array.isArray(t.modules) ? t.modules.filter(k => MODULE_KEYS.includes(k)) : null,
    // 便利贴墙上的位置（null = 还没摆过，进墙时自动铺开）
    boardX: Number.isFinite(t.boardX) ? t.boardX : null,
    boardY: Number.isFinite(t.boardY) ? t.boardY : null,
  }
}

// ===== localStorage =====
const loadTasks = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      const list = Array.isArray(parsed) ? parsed : (parsed.tasks || [])
      tasks.value = list.map(migrateTask)
    }
  } catch (e) { tasks.value = [] }
}
let storageWarned = false
const saveTasks = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks.value))
    localStorage.setItem(VERSION_KEY, String(DATA_VERSION))
    storageWarned = false
  } catch (e) {
    // 配额满 / 隐私模式写入失败：明确提示一次，避免用户以为已保存
    if (!storageWarned) {
      storageWarned = true
      showToast('保存失败：浏览器存储不可用或已满，请先导出备份', null)
    }
  }
}
// 模块迁移：只给「今日三件」按现有内容自动装配，其他老任务保持干净
const MODULES_MIGRATED_KEY = 'today-energy-card-modules-migrated'
const migrateModules = () => {
  try {
    if (localStorage.getItem(MODULES_MIGRATED_KEY)) return
    const pickSet = new Set(todayPicks.value)
    let changed = false
    tasks.value.forEach(t => {
      if (Array.isArray(t.modules)) return
      t.modules = pickSet.has(t.id) ? inferModules(t) : []
      changed = true
    })
    if (changed) saveTasks()
    localStorage.setItem(MODULES_MIGRATED_KEY, '1')
  } catch (e) {}
}
const loadAchievements = () => {
  try {
    const raw = localStorage.getItem(ACH_KEY)
    if (raw) unlockedAchievements.value = sanitizeAchievements(JSON.parse(raw))
  } catch (e) {}
}
const saveAchievements = () => {
  try { localStorage.setItem(ACH_KEY, JSON.stringify(unlockedAchievements.value)) } catch (e) {}
}
const loadSettings = () => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) {
      settings.value = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
      // 修正历史脏数据：曾被清空成 1 分钟的番茄，恢复成标准时长
      const f = Number(settings.value.pomodoroFocus)
      settings.value.pomodoroFocus = Number.isFinite(f) && f >= 5 ? Math.min(180, Math.round(f)) : 25
      const b = Number(settings.value.pomodoroBreak)
      settings.value.pomodoroBreak = Number.isFinite(b) && b >= 2 ? Math.min(60, Math.round(b)) : 5
    }
  } catch (e) {}
}
const saveSettings = () => {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings.value)) } catch (e) {}
}

watch(tasks, saveTasks, { deep: true })
watch(unlockedAchievements, saveAchievements, { deep: true })
watch(settings, saveSettings, { deep: true })

// ===== 双主题：纸墨（白天）/ 夜间专注（深色） =====
let themeMedia = null
const applyTheme = () => {
  const mode = settings.value.theme || 'paper'
  const prefersDark = themeMedia ? themeMedia.matches : window.matchMedia('(prefers-color-scheme: dark)').matches
  const theme = mode === 'night' || (mode === 'auto' && prefersDark) ? 'night' : 'paper'
  document.documentElement.dataset.appTheme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'night' ? '#0E0F1C' : '#F2EFE7')
}
watch(() => settings.value.theme, applyTheme, { immediate: true })
onMounted(() => {
  themeMedia = window.matchMedia('(prefers-color-scheme: dark)')
  themeMedia.addEventListener('change', applyTheme)
  applyTheme()
})
onUnmounted(() => {
  if (themeMedia) themeMedia.removeEventListener('change', applyTheme)
})

// ===== 本地自动版本备份：改动后 3 秒落一份快照，保留最近 7 份 =====
let backupTimer = null
const scheduleBackup = () => {
  if (backupTimer) clearTimeout(backupTimer)
  backupTimer = setTimeout(() => {
    backupTimer = null
    if (!tasks.value.length) return
    backupList.value = saveBackup(buildBackup())
  }, 3000)
}
watch([tasks, unlockedAchievements], scheduleBackup, { deep: true })

// 启动页：印章落下 + 标题浮现（GSAP 时间线）
const playSplash = () => {
  if (!splashLogoEl.value) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  gsap.set(splashLogoEl.value, { transformOrigin: '50% 55%' })
  gsap.timeline({ delay: 0.1 })
    .fromTo(splashLogoEl.value, { scale: 1.55, rotate: -14, opacity: 0 }, { duration: 0.34, scale: 1, rotate: 0, opacity: 1, ease: 'power4.in' })
    .to(splashLogoEl.value, { scale: 0.93, duration: 0.08, ease: 'power2.out' })
    .to(splashLogoEl.value, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.5)' })
    .fromTo(splashTitleEl.value, { y: 16, opacity: 0 }, { duration: 0.45, y: 0, opacity: 1, ease: 'power3.out' }, '-=0.3')
    .fromTo(splashSloganEl.value, { y: 10, opacity: 0 }, { duration: 0.4, y: 0, opacity: 1, ease: 'power3.out' }, '-=0.28')
}

onMounted(() => {
  loadTasks()
  loadAchievements()
  loadSettings()
  loadTodayPicks()
  migrateModules()
  cloud.value = loadCloudSettings()
  // 页面刚加载时不要把「读取本地数据」当成改动上传
  setTimeout(() => { cloudAutoReady = true }, 1200)
  checkAchievements()
  // 品牌启动页：停留约 1.9 秒后淡出
  setTimeout(() => { showSplash.value = false }, 1900)
  // 首次访问（无标记）在启动页淡出后展示引导
  setTimeout(() => {
    if (!localStorage.getItem('today-energy-card-onboarded')) onboardingVisible.value = true
  }, 2100)
  nextTick(syncGuard)
  playSplash()
  window.addEventListener('resize', syncGuard)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', flushTimer)
  window.addEventListener('pagehide', flushTimer)
  // 到期提醒：每分钟检查一次，启动时先查一次
  reminderInterval = setInterval(() => {
    dayTick.value++
    checkDueReminders()
  }, 60000)
  checkDueReminders()
})

onUnmounted(() => {
  if (timerInterval) clearInterval(timerInterval)
  if (reminderInterval) clearInterval(reminderInterval)
  if (mascotTimer) clearTimeout(mascotTimer)
  if (toastTimer) clearTimeout(toastTimer)
  if (cloudAutoTimer) clearTimeout(cloudAutoTimer)
  if (backupTimer) clearTimeout(backupTimer)
  stopMischiefCountdown()
  window.removeEventListener('resize', syncGuard)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', flushTimer)
  window.removeEventListener('pagehide', flushTimer)
})

// ===== 计算属性 =====
const moodWeight = (t) => MOODS.find(m => m.key === t.mood)?.weight || 99

// 「计划日期」未到：默认不出现在今天；已完成的任务始终可见
function endOfToday() {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()
}
const isFutureStart = (t) => !!t.startDate && t.startDate > endOfToday() && !t.completed

const activeTasks = computed(() => {
  // 每分钟跟着 dayTick 重算：跨过 0 点后，下一次重复任务自动出现
  dayTick.value
  const list = tasks.value.filter(t => !t.completed && !t.someday && !isFutureStart(t))
  if (!settings.value.sortControl) {
    return [...list].sort((a, b) => moodWeight(a) - moodWeight(b))
  }
  switch (sortMode.value) {
    case 'newest':
      return [...list].sort((a, b) => b.createdAt - a.createdAt)
    case 'due':
      return [...list].sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0
        if (!a.dueDate) return 1
        if (!b.dueDate) return -1
        return a.dueDate - b.dueDate
      })
    case 'manual':
      return list
    default:
      return [...list].sort((a, b) => moodWeight(a) - moodWeight(b))
  }
})

// 今日三件：只统计今天仍然存在的选中任务
const picksActive = computed(() => {
  dayTick.value
  return todayPickDate.value === dayStamp() && todayPicks.value.length > 0
})
const todayPickSet = computed(() => new Set(picksActive.value ? todayPicks.value : []))
const isPickedToday = (t) => todayPickSet.value.has(t.id)
const pickedActiveTasks = computed(() => activeTasks.value.filter(t => todayPickSet.value.has(t.id)))
const cardTasks = computed(() => (picksActive.value ? pickedActiveTasks.value : activeTasks.value))
const pickedExistingCount = computed(() => tasks.value.filter(t => todayPickSet.value.has(t.id) && !t.someday && !isFutureStart(t)).length)
const pickedDoneCount = computed(() => tasks.value.filter(t => todayPickSet.value.has(t.id) && t.completed).length)

// 放到「以后再说」的任务数（卡片模式的轻量入口用）
const somedayCount = computed(() => tasks.value.filter(t => !t.completed && (t.someday || isFutureStart(t))).length)
// 列表统计的分母：不把「以后」和「未到计划日」的任务算进今天
const boardTaskCount = computed(() => tasks.value.filter(t => !t.someday && !isFutureStart(t)).length)

// 卡片被移到「以后」或删除后，索引不能越界
watch(
  () => cardTasks.value.length,
  (n) => { if (cardIndex.value >= n) cardIndex.value = Math.max(0, n - 1) }
)

// ===== 便利贴墙：所有进行中的任务铺在一张大画布上（仅电脑端） =====
const BOARD_WORLD_W = 3600
const BOARD_WORLD_H = 2600
const BOARD_PAD = 48
const BOARD_GAP = 24
const BOARD_GRID = { compact: { w: 210, h: 150 }, full: { w: 330, h: 380 } }
const boardZoom = ref(1)
const boardPan = ref({ x: 0, y: 0 })
const boardCardMode = ref('compact')
const boardViewport = ref(null)
const boardDraggingId = ref(null)
const boardLivePos = ref({})
const boardSelectedIds = ref([])
const boardTopId = ref(null)
const boardSelectedCount = computed(() => boardSelectedIds.value.filter(id => boardItems.value.some(t => t.id === id)).length)
let boardDrag = null
let boardPanDrag = null
let boardRaf = 0

const boardItems = computed(() => activeTasks.value)
const boardWorldStyle = computed(() => ({
  transform: `translate(${boardPan.value.x}px, ${boardPan.value.y}px) scale(${boardZoom.value})`,
}))

const defaultBoardPos = (i) => {
  const g = BOARD_GRID[boardCardMode.value] || BOARD_GRID.compact
  return {
    x: BOARD_PAD + (i % 4) * (g.w + BOARD_GAP),
    y: BOARD_PAD + Math.floor(i / 4) * (g.h + BOARD_GAP),
  }
}

// 拖动中的实时位置优先，其余按已保存位置或默认格位
const boardPosOf = (task, i) => {
  const live = boardLivePos.value[task.id]
  if (live) return live
  if (Number.isFinite(task.boardX) && Number.isFinite(task.boardY)) {
    return { x: task.boardX, y: task.boardY }
  }
  return defaultBoardPos(i)
}

const boardItemStyle = (task, i) => {
  const p = boardPosOf(task, i)
  return { left: p.x + 'px', top: p.y + 'px', '--mood-color': moodColor(task.mood) }
}

const taskBoardModules = (task) => {
  const list = Array.isArray(task.modules) ? task.modules : inferModules(task)
  return MODULES.filter(m => list.includes(m.key))
}

// 第一次进墙（或墙上有新任务）时，把还没摆过的任务按网格铺开
const ensureBoardPositions = () => {
  let changed = false
  activeTasks.value.forEach((t, i) => {
    if (!Number.isFinite(t.boardX) || !Number.isFinite(t.boardY)) {
      const p = defaultBoardPos(i)
      t.boardX = p.x
      t.boardY = p.y
      changed = true
    }
  })
  if (changed) saveTasks()
}

// 自动排列：按当前卡片形态排成整齐的网格
const autoArrangeBoard = () => {
  const g = BOARD_GRID[boardCardMode.value]
  const cols = boardCardMode.value === 'compact' ? 6 : 4
  boardLivePos.value = {}
  activeTasks.value.forEach((t, i) => {
    t.boardX = BOARD_PAD + (i % cols) * (g.w + BOARD_GAP)
    t.boardY = BOARD_PAD + Math.floor(i / cols) * (g.h + BOARD_GAP)
  })
  saveTasks()
}

const resetBoardView = () => {
  boardZoom.value = 1
  boardPan.value = { x: 0, y: 0 }
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

// 12px 网格吸附；紧凑卡片若压到别的贴纸，就近找一块空位
const BOARD_SNAP = 12
const snapBoard = (v) => Math.round(v / BOARD_SNAP) * BOARD_SNAP

const getBoardPositions = (excludeId = null) => {
  const positions = new Map()
  boardItems.value.forEach((t, i) => {
    if (t.id !== excludeId) positions.set(t.id, boardPosOf(t, i))
  })
  return positions
}

const findFreeBoardPos = (x, y, excludeId, occupied = getBoardPositions(excludeId)) => {
  const g = BOARD_GRID[boardCardMode.value]
  const gap = 8
  const maxX = BOARD_WORLD_W - g.w - 8
  const maxY = BOARD_WORLD_H - g.h - 8
  const isFree = (px, py) => {
    for (const p of occupied.values()) {
      if (px < p.x + g.w + gap && px + g.w + gap > p.x && py < p.y + g.h + gap && py + g.h + gap > p.y) {
        return false
      }
    }
    return true
  }
  const candidate = (dx, dy) => ({
    x: clamp(snapBoard(x) + dx * BOARD_SNAP * 2, 8, maxX),
    y: clamp(snapBoard(y) + dy * BOARD_SNAP * 2, 8, maxY),
  })
  const first = candidate(0, 0)
  if (isFree(first.x, first.y)) return first

  // 从目标位置向外一圈圈找，优先离松手点最近的空位
  for (let ring = 1; ring <= 40; ring++) {
    let best = null
    let bestDist = Infinity
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue
        const p = candidate(dx, dy)
        if (!isFree(p.x, p.y)) continue
        const dist = (p.x - x) ** 2 + (p.y - y) ** 2
        if (dist < bestDist) { best = p; bestDist = dist }
      }
    }
    if (best) return best
  }
  return first
}

// Ctrl / Cmd 点选多张，一键把它们紧凑排好；未选中的贴纸保持不动
const toggleBoardSelection = (id) => {
  boardSelectedIds.value = boardSelectedIds.value.includes(id)
    ? boardSelectedIds.value.filter(x => x !== id)
    : [...boardSelectedIds.value, id]
}

const arrangeSelectedBoard = () => {
  const selected = boardItems.value.filter(t => boardSelectedIds.value.includes(t.id))
  if (selected.length < 2) return

  const withPos = selected.map(t => ({ t, p: boardPosOf(t, boardItems.value.indexOf(t)) }))
  withPos.sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x)
  const originX = snapBoard(Math.min(...withPos.map(x => x.p.x)))
  const originY = snapBoard(Math.min(...withPos.map(x => x.p.y)))
  const cols = Math.ceil(Math.sqrt(withPos.length))
  const g = BOARD_GRID[boardCardMode.value]
  const occupied = getBoardPositions()
  selected.forEach(t => occupied.delete(t.id))
  boardLivePos.value = {}

  withPos.forEach(({ t }, i) => {
    const desiredX = originX + (i % cols) * (g.w + BOARD_GAP)
    const desiredY = originY + Math.floor(i / cols) * (g.h + BOARD_GAP)
    const p = findFreeBoardPos(desiredX, desiredY, t.id, occupied)
    occupied.set(t.id, p)
    t.boardX = p.x
    t.boardY = p.y
  })
  saveTasks()
}

// —— 拖卡片 ——
const startCardDrag = (e, task) => {
  if (e.button !== 0) return
  if (e.target.closest('button, input, textarea, select, a')) return
  e.preventDefault()
  boardTopId.value = task.id
  const i = boardItems.value.indexOf(task)
  const pos = boardPosOf(task, i)
  boardDrag = {
    id: task.id,
    startX: e.clientX,
    startY: e.clientY,
    origX: pos.x,
    origY: pos.y,
    next: null,
    moved: false,
    selectKey: e.ctrlKey || e.metaKey,
  }
  boardDraggingId.value = task.id
  window.addEventListener('pointermove', onCardDragMove)
  window.addEventListener('pointerup', onCardDragEnd)
}

const onCardDragMove = (e) => {
  if (!boardDrag) return
  const dx = (e.clientX - boardDrag.startX) / boardZoom.value
  const dy = (e.clientY - boardDrag.startY) / boardZoom.value
  if (!boardDrag.moved && Math.hypot(e.clientX - boardDrag.startX, e.clientY - boardDrag.startY) > 4) {
    boardDrag.moved = true
  }
  boardDrag.next = {
    x: clamp(boardDrag.origX + dx, 8, BOARD_WORLD_W - 60),
    y: clamp(boardDrag.origY + dy, 8, BOARD_WORLD_H - 60),
  }
  if (boardRaf) return
  boardRaf = requestAnimationFrame(() => {
    boardRaf = 0
    if (!boardDrag || !boardDrag.next) return
    boardLivePos.value = { ...boardLivePos.value, [boardDrag.id]: boardDrag.next }
  })
}

const onCardDragEnd = () => {
  window.removeEventListener('pointermove', onCardDragMove)
  window.removeEventListener('pointerup', onCardDragEnd)
  if (boardRaf) { cancelAnimationFrame(boardRaf); boardRaf = 0 }
  if (boardDrag) {
    const d = boardDrag
    const t = tasks.value.find(x => x.id === d.id)
    if (t && d.moved && d.next) {
      // 紧凑卡片不许重叠；完整卡片允许叠放，只吸附网格
      const g = BOARD_GRID[boardCardMode.value]
      const p = boardCardMode.value === 'full'
        ? {
            x: clamp(snapBoard(d.next.x), 8, BOARD_WORLD_W - g.w - 8),
            y: clamp(snapBoard(d.next.y), 8, BOARD_WORLD_H - g.h - 8),
          }
        : findFreeBoardPos(d.next.x, d.next.y, t.id)
      t.boardX = p.x
      t.boardY = p.y
      boardLivePos.value = { ...boardLivePos.value, [t.id]: p }
      saveTasks()
    } else if (t && !d.moved) {
      // Ctrl / Cmd 点击是多选，普通点击才打开详情
      if (d.selectKey) toggleBoardSelection(t.id)
      else openDetail(t)
    }
  }
  boardDrag = null
  boardDraggingId.value = null
}

// —— 拖空白处平移 + 滚轮缩放 ——
const startBoardPan = (e) => {
  if (e.button !== 0) return
  if (e.target.closest('.board-item, .board-toolbar')) return
  e.preventDefault()
  boardPanDrag = {
    startX: e.clientX,
    startY: e.clientY,
    origX: boardPan.value.x,
    origY: boardPan.value.y,
    moved: false,
  }
  window.addEventListener('pointermove', onBoardPanMove)
  window.addEventListener('pointerup', onBoardPanEnd)
}

const onBoardPanMove = (e) => {
  if (!boardPanDrag) return
  if (Math.hypot(e.clientX - boardPanDrag.startX, e.clientY - boardPanDrag.startY) > 4) {
    boardPanDrag.moved = true
  }
  boardPan.value = {
    x: boardPanDrag.origX + (e.clientX - boardPanDrag.startX),
    y: boardPanDrag.origY + (e.clientY - boardPanDrag.startY),
  }
}

const onBoardPanEnd = () => {
  window.removeEventListener('pointermove', onBoardPanMove)
  window.removeEventListener('pointerup', onBoardPanEnd)
  if (boardPanDrag && !boardPanDrag.moved) boardSelectedIds.value = []
  boardPanDrag = null
}

const onBoardWheel = (e) => {
  const el = boardViewport.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const cx = e.clientX - rect.left
  const cy = e.clientY - rect.top
  const next = clamp(boardZoom.value * (e.deltaY < 0 ? 1.1 : 0.9), 0.45, 1.8)
  const k = next / boardZoom.value
  boardPan.value = {
    x: cx - (cx - boardPan.value.x) * k,
    y: cy - (cy - boardPan.value.y) * k,
  }
  boardZoom.value = next
}

watch(viewMode, (v) => {
  document.body.classList.toggle('board-open', v === 'board')
  if (v === 'board') nextTick(ensureBoardPositions)
}, { immediate: true })

watch(() => activeTasks.value.length, () => {
  if (viewMode.value === 'board') ensureBoardPositions()
})

onUnmounted(() => {
  window.removeEventListener('pointermove', onCardDragMove)
  window.removeEventListener('pointerup', onCardDragEnd)
  window.removeEventListener('pointermove', onBoardPanMove)
  window.removeEventListener('pointerup', onBoardPanEnd)
  if (boardRaf) cancelAnimationFrame(boardRaf)
  document.body.classList.remove('board-open')
})

const filteredTasks = computed(() => {
  let list
  switch (filter.value) {
    case 'active':    list = tasks.value.filter(t => !t.completed && !t.someday && !isFutureStart(t)); break
    case 'completed': list = tasks.value.filter(t => t.completed); break
    case 'someday':   list = tasks.value.filter(t => !t.completed && (t.someday || isFutureStart(t))); break
    default:          list = tasks.value.filter(t => !t.someday && !isFutureStart(t))
  }
  const kw = searchKeyword.value.trim().toLowerCase()
  if (kw) {
    list = list.filter(t =>
      (t.text || '').toLowerCase().includes(kw) ||
      (t.note || '').toLowerCase().includes(kw) ||
      (t.tags || []).some(tag => String(tag).toLowerCase().includes(kw))
    )
  }
  if (moodFilter.value !== 'all') {
    list = list.filter(t => t.mood === moodFilter.value)
  }
  if (tagFilter.value.length) {
    list = list.filter(t => tagFilter.value.every(tag => (t.tags || []).includes(tag)))
  }
  if (dueFilter.value !== 'all') {
    list = list.filter(t => {
      if (dueFilter.value === 'none') return !t.dueDate
      if (!t.dueDate) return false
      const diff = dueDiffDays(t.dueDate)
      if (dueFilter.value === 'today') return diff === 0
      if (dueFilter.value === 'overdue') return diff < 0
      return true
    })
  }
  return list
})

const allTags = computed(() => {
  const s = new Set()
  tasks.value.forEach(t => (t.tags || []).forEach(tag => s.add(tag)))
  return [...s]
})
const activeFilterCount = computed(() => {
  let n = 0
  if (moodFilter.value !== 'all') n++
  n += tagFilter.value.length
  if (dueFilter.value !== 'all') n++
  if (searchKeyword.value.trim()) n++
  return n
})
const hasActiveFilters = computed(() => activeFilterCount.value > 0)
const DUE_FILTER_LABELS = { all: '全部', today: '今天到期', overdue: '已过期', none: '无截止' }
const moodLabel = (key) => {
  const m = MOODS.find(x => x.key === key)
  return m ? `${m.emoji} ${m.label}` : key
}
const moodEmoji = (key) => MOODS.find(x => x.key === key)?.emoji || ''
const toggleTagFilter = (tag) => {
  const i = tagFilter.value.indexOf(tag)
  if (i > -1) tagFilter.value.splice(i, 1)
  else tagFilter.value.push(tag)
}
const clearFilters = () => {
  moodFilter.value = 'all'
  tagFilter.value = []
  dueFilter.value = 'all'
  searchKeyword.value = ''
  showFilterDrawer.value = false
}

// ===== 日历视图 =====
const calCursor = ref(new Date())
const selectedDate = ref(null)
const tasksByDate = computed(() => {
  const map = new Map()
  tasks.value.forEach(t => {
    if (t.someday) return
    const k = dayKey(t.dueDate || t.startDate || t.createdAt)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(t)
  })
  return map
})
const calCells = computed(() => {
  const y = calCursor.value.getFullYear()
  const m = calCursor.value.getMonth()
  const firstWeekday = new Date(y, m, 1).getDay()
  const daysInMonth = new Date(y, m + 1, 0).getDate()
  const prevDays = new Date(y, m, 0).getDate()
  const cells = []
  for (let i = firstWeekday - 1; i >= 0; i--) cells.push({ date: new Date(y, m - 1, prevDays - i), inMonth: false })
  for (let d = 1; d <= daysInMonth; d++) cells.push({ date: new Date(y, m, d), inMonth: true })
  let nd = 1
  while (cells.length < 42) cells.push({ date: new Date(y, m + 1, nd++), inMonth: false })
  const todayKey = dayKey(Date.now())
  cells.forEach(c => {
    const k = dayKey(c.date.getTime())
    c.day = c.date.getDate()
    c.isToday = k === todayKey
    c.tasks = tasksByDate.value.get(k) || []
  })
  return cells
})
const calTitle = computed(() => `${calCursor.value.getFullYear()}年${calCursor.value.getMonth() + 1}月`)
const selectedDateTasks = computed(() => selectedDate.value ? (tasksByDate.value.get(dayKey(selectedDate.value.getTime())) || []) : [])
const moodColor = (key) => {
  const m = MOODS.find(x => x.key === key)
  return m ? m.color : '#ccc'
}
const formatCalDate = (d) => {
  const wd = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()]
  return `${d.getMonth() + 1}月${d.getDate()}日 周${wd}`
}
const prevMonth = () => { calCursor.value = new Date(calCursor.value.getFullYear(), calCursor.value.getMonth() - 1, 1) }
const nextMonth = () => { calCursor.value = new Date(calCursor.value.getFullYear(), calCursor.value.getMonth() + 1, 1) }
const goToday = () => { calCursor.value = new Date(); selectedDate.value = new Date() }

const currentCard = computed(() => cardTasks.value[cardIndex.value] || null)
const currentSort = computed(() => SORT_MODES.find(s => s.key === sortMode.value) || SORT_MODES[0])

// 卡片默认只留核心信息，备注 / 标签 / 截止 / 专注收进「更多」
const hasCardExtra = computed(() => {
  const c = currentCard.value
  if (!c) return false
  return !!(c.note || (c.tags && c.tags.length) ||
    (settings.value.timer && c.focusSeconds) ||
    (settings.value.dueDate && c.dueDate))
})

// 统计指标与图表数据抽离到 composables/useStats，行为保持不变
const {
  stats, heatmapDays, heatColor, weekFocus, barHeight, barMinutes, WEEK_DAYS,
  moodCounts, last4Weeks, tagShare, weeklyRecap,
} = useStats(tasks)

// 数据洞察图表：情绪按 MOODS 顺序展示，趋势取 4 周最大值做比例
const moodChart = computed(() => MOODS.map(m => ({ ...m, count: moodCounts.value[m.key] || 0 })))
const moodMax = computed(() => Math.max(1, ...moodChart.value.map(m => m.count)))
const trendMax = computed(() => Math.max(1, ...last4Weeks.value.map(w => w.count)))

// 今日进度：今天完成的 + 今天还留着的卡片；选了今日三件就只看这三件
const todayBoardTotal = computed(() => stats.value.todayDone + activeTasks.value.length)
const todayPct = computed(() => {
  if (!todayBoardTotal.value) return 0
  return Math.round((stats.value.todayDone / todayBoardTotal.value) * 100)
})
const pickedPct = computed(() => {
  if (!pickedExistingCount.value) return 0
  return Math.round((pickedDoneCount.value / pickedExistingCount.value) * 100)
})

// 每日一句
const dailyQuote = computed(() => {
  const d = new Date()
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
  return DAILY_QUOTES[seed % DAILY_QUOTES.length]
})

// 快速添加：实时识别「明天 / 每周三 / 每月15号」这类确定性短语
const quickParsed = computed(() => parseQuickInput(newTaskText.value))
const removeQuickMatch = (m) => {
  const text = newTaskText.value
  if (!m || m.end > text.length) return
  newTaskText.value = (text.slice(0, m.start) + text.slice(m.end)).replace(/\s{2,}/g, ' ')
}

// 格式化 / 日期 / 子任务计算已抽离到 lib/taskUtils.js
const repeatLabel = (key, weekdays) => {
  if (!key || key === 'none') return ''
  if (key === 'customWeek') {
    const arr = Array.isArray(weekdays) ? weekdays : []
    return arr.length ? '周' + arr.map(d => WEEKDAY_SHORT[d]).join('') : '自定义周'
  }
  const r = REPEAT_OPTIONS.find(x => x.key === key)
  return r ? r.label : ''
}

// 详情面板：选重复规则（切到自定义周时默认选中今天）
const selectRepeat = (key) => {
  if (!detailTask.value) return
  detailTask.value.repeat = key
  if (key === 'customWeek' && (!detailTask.value.repeatWeekdays || !detailTask.value.repeatWeekdays.length)) {
    detailTask.value.repeatWeekdays = [new Date().getDay()]
  }
}
const toggleWeekday = (i) => {
  if (!detailTask.value) return
  const arr = [...(detailTask.value.repeatWeekdays || [])]
  const idx = arr.indexOf(i)
  if (idx > -1) { if (arr.length > 1) arr.splice(idx, 1) } else arr.push(i)
  detailTask.value.repeatWeekdays = arr.sort((a, b) => a - b)
}

// ===== 能力开关 =====
const toggleCapability = (key) => {
  // 截止日期有单任务安装，关闭时先问哪些任务要保留
  if (key === 'dueDate') {
    if (settings.value.dueDate) {
      const used = tasks.value.filter(t => {
        const mods = Array.isArray(t.modules) ? t.modules : inferModules(t)
        return mods.includes('deadline')
      })
      if (used.length) {
        dueKeepPrompt.value = used
        dueKeepSelected.value = []
        return
      }
      settings.value.dueDate = false
      settings.value.dueDateKeep = []
      return
    }
    settings.value.dueDate = true
    settings.value.dueDateKeep = []
    return
  }
  settings.value[key] = !settings.value[key]
  if (key === 'timer' && !settings.value.timer) stopTimer(true)
  if (key === 'sortControl' && !settings.value.sortControl) sortMode.value = 'mood'
  if (key === 'dueReminder' && settings.value.dueReminder) requestNotifyPermission()
  if (key === 'pomodoro' && settings.value.pomodoro && !settings.value.timer) settings.value.timer = true
}

// ===== 首次引导 =====
const finishOnboarding = () => {
  localStorage.setItem('today-energy-card-onboarded', '1')
  onboardingVisible.value = false
}
const replayOnboarding = () => {
  showSettings.value = false
  onboardingVisible.value = true
}

// ===== 到期提醒 =====
const requestNotifyPermission = async () => {
  if (!('Notification' in window)) {
    showToast('当前浏览器不支持通知提醒')
    settings.value.dueReminder = false
    return
  }
  if (Notification.permission === 'granted') { checkDueReminders(); return }
  if (Notification.permission === 'denied') {
    showToast('通知权限被拒了，点地址栏左侧 🔒 恢复后再开')
    settings.value.dueReminder = false
    return
  }
  const res = await Notification.requestPermission()
  if (res === 'granted') checkDueReminders()
  else {
    showToast('没同意通知权限，到期提醒用不了哦')
    settings.value.dueReminder = false
  }
}

const checkDueReminders = () => {
  if (!settings.value.dueReminder) return
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const today = new Date()
  const dayKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`
  const storeKey = `today-energy-card-reminded-${dayKey}`
  let reminded = []
  try { reminded = JSON.parse(localStorage.getItem(storeKey) || '[]') } catch { reminded = [] }
  tasks.value.forEach(t => {
    if (t.completed || !t.dueDate || reminded.includes(t.id)) return
    const diff = dueDiffDays(t.dueDate)
    if (diff <= 0) {
      const tip = diff < 0 ? '已过期' : '今天到期'
      if (timerRunning.value) {
        showToast(`📌「${t.text}」${tip}啦，专心搞定它`)
      } else {
        try {
          new Notification('计划通 · 任务到期', { body: `「${t.text}」${tip}，去搞定它吧`, icon: new URL('favicon.svg', document.baseURI).href })
        } catch {}
      }
      reminded.push(t.id)
    }
  })
  localStorage.setItem(storeKey, JSON.stringify(reminded))
}

const cycleSortMode = () => {
  const i = SORT_MODES.findIndex(s => s.key === sortMode.value)
  sortMode.value = SORT_MODES[(i + 1) % SORT_MODES.length].key
}

// ===== 成就 =====
const checkAchievements = () => {
  ACHIEVEMENTS.forEach(a => {
    if (!unlockedAchievements.value.includes(a.id) && a.check(stats.value)) {
      unlockedAchievements.value.push(a.id)
      showAchievement.value = a
      setTimeout(() => { showAchievement.value = null }, 3000)
    }
  })
}

// ===== 专注计时 =====
const notify = (title, body) => {
  showToast(body)
  if ('Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body, icon: '/favicon.svg' }) } catch {}
  }
}
const startTimer = (id) => {
  if (timerTaskId.value !== null && timerTaskId.value !== id) stopTimer(true)
  timerTaskId.value = id
  timerSeconds.value = 0
  if (settings.value.pomodoro) {
    pomoMode.value = 'focus'
    pomoSecondsLeft.value = Math.max(1, settings.value.pomodoroFocus || 25) * 60
  } else {
    pomoMode.value = 'idle'
    pomoSecondsLeft.value = 0
  }
  timerRunning.value = true
  if (timerInterval) clearInterval(timerInterval)
  timerInterval = setInterval(() => {
    if (!timerRunning.value) return
    timerSeconds.value++
    if (settings.value.pomodoro && pomoMode.value !== 'idle') {
      pomoSecondsLeft.value--
      if (pomoSecondsLeft.value <= 0) onPomoStageEnd()
    }
  }, 1000)
}
const onPomoStageEnd = () => {
  if (pomoMode.value === 'focus') {
    const t = tasks.value.find(x => x.id === timerTaskId.value)
    if (t) t.pomodoroCount = (t.pomodoroCount || 0) + 1
    notify('🍅 番茄完成', `「${t ? t.text : '专注'}」搞定一个番茄，休息一下吧`)
    pomoMode.value = 'break'
    pomoSecondsLeft.value = Math.max(1, settings.value.pomodoroBreak || 5) * 60
  } else if (pomoMode.value === 'break') {
    notify('☕ 休息结束', '充好电了，继续下一个番茄吧')
    pomoMode.value = 'idle'
    pomoSecondsLeft.value = 0
    timerRunning.value = false
  }
}
// 秒级计时状态注入给 FocusTimer，让 App 的模板不依赖每秒变化的 ref
provide('focusTimerState', { timerTaskId, timerRunning, timerSeconds, pomoMode, pomoSecondsLeft })
provide('focusTimerApi', {
  start: (id) => startTimer(id),
  toggle: () => toggleTimerRunning(),
  stop: () => stopTimer(true),
  setPomo: (focus, rest) => {
    const f = Math.round(Number(focus))
    const r = Math.round(Number(rest))
    settings.value.pomodoroFocus = Number.isFinite(f) && f >= 5 ? Math.min(180, f) : 25
    settings.value.pomodoroBreak = Number.isFinite(r) && r >= 1 ? Math.min(60, r) : 5
  },
})

const toggleTimerRunning = () => { timerRunning.value = !timerRunning.value }
const stopTimer = (save = true) => {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null }
  if (save && timerTaskId.value !== null && timerSeconds.value > 0) {
    const t = tasks.value.find(x => x.id === timerTaskId.value)
    if (t) t.focusSeconds = (t.focusSeconds || 0) + timerSeconds.value
  }
  timerTaskId.value = null
  timerRunning.value = false
  timerSeconds.value = 0
  pomoMode.value = 'idle'
  pomoSecondsLeft.value = 0
}
// 番茄时长输入钳制：专注最少 5 分钟，休息最少 1 分钟，空值回退默认
const clampPomo = (key, def) => {
  const v = Math.round(Number(settings.value[key]))
  const min = key === 'pomodoroFocus' ? 5 : 1
  settings.value[key] = Number.isFinite(v) && v >= min ? Math.min(180, v) : def
}
const applyPomoPreset = (preset) => {
  settings.value.pomodoroFocus = preset.focus
  settings.value.pomodoroBreak = preset.rest
}

// 关闭/刷新页面前，把正在计时的时长先落盘，避免丢专注记录
const flushTimer = () => {
  if (timerTaskId.value !== null && timerSeconds.value > 0) {
    stopTimer(true)
    saveTasks()
  }
}

// ===== 任务 CRUD =====
const addTask = () => {
  const parsed = parseQuickInput(newTaskText.value)
  const text = parsed.title.trim()
  if (!text) return
  const mood = MOODS.find(m => m.key === selectedMood.value)
  const dateHit = parsed.matches.some(m => m.type === 'date')
  const id = Date.now()
  const dueDate = settings.value.dueDate && newTaskDue.value
    ? new Date(newTaskDue.value + 'T23:59:59').getTime()
    : parsed.dueDate
  // 输入里点名的日期 / 选过的截止日：直接给这张卡装上截止日模块
  const showDue = !!(newTaskDue.value || dateHit)
  const modules = []
  if (showDue && dueDate) modules.push('deadline')
  if (parsed.repeat && parsed.repeat !== 'none') modules.push('repeat')
  tasks.value.unshift({
    id, text,
    mood: selectedMood.value, moodEmoji: mood.emoji, moodLabel: mood.label,
    completed: false, createdAt: id, completedAt: null,
    dueDate,
    startDate: null,
    focusSeconds: 0,
    // 任务级功能化的字段（默认空，向后兼容）
    note: '', tags: [], emoji: '', subtasks: [],
    repeat: parsed.repeat, repeatWeekdays: parsed.repeatWeekdays,
    someday: false,
    modules,   // 新任务从干净的一张卡开始，按需装模块
  })
  // 截止日总开关关着时，单独记住这张卡的截止日
  if (showDue && dueDate && !settings.value.dueDate) {
    const keep = new Set(settings.value.dueDateKeep || [])
    keep.add(id)
    settings.value.dueDateKeep = [...keep]
  }
  newTaskText.value = ''
  newTaskDue.value = ''
  selectedMood.value = 'easy'
  showAddForm.value = false
  if (filter.value === 'someday') filter.value = 'all'
  checkAchievements()
}

const completeTask = (id, auto = false) => {
  const task = tasks.value.find(t => t.id === id)
  if (!task) return
  const snapshot = JSON.parse(JSON.stringify(tasks.value))
  const prevIndex = cardIndex.value
  const wasCompleted = task.completed
  task.completed = !task.completed
  task.completedAt = task.completed ? Date.now() : null

  if (task.completed && !wasCompleted) {
    task.someday = false
    if (timerTaskId.value === id) stopTimer(true)
    celebrate(auto ? 'subtask' : 'normal')
    // 重复任务：完成后自动生成下一次
    if (task.repeat && task.repeat !== 'none') createNextRepeat(task)
    checkAchievements()
    nextCard()
    if (detailTask.value && detailTask.value.id === id) closeDetail()
    const left = activeTasks.value.length
    showToast(
      left > 0 ? `完成了一件，还剩 ${left} 件` : '完成了一件，今天清空了 🎉',
      () => {
        tasks.value = snapshot
        cardIndex.value = prevIndex
      }
    )
  }
}

const deleteTask = (id) => {
  if (timerTaskId.value === id) stopTimer(false)
  const idx = tasks.value.findIndex(t => t.id === id)
  if (idx > -1) {
    const snapshot = JSON.parse(JSON.stringify(tasks.value))
    const prevIndex = cardIndex.value
    tasks.value.splice(idx, 1)
    if (cardIndex.value >= activeTasks.value.length) {
      cardIndex.value = Math.max(0, activeTasks.value.length - 1)
    }
    showToast('删除了一件', () => {
      tasks.value = snapshot
      cardIndex.value = prevIndex
    })
  }
}

// 「以后再说」：把任务从今天移出去，随时可以移回来
const toggleSomeday = (id) => {
  const t = tasks.value.find(x => x.id === id)
  if (!t) return
  t.someday = !t.someday
  if (t.someday && timerTaskId.value === id) stopTimer(true)
  showToast(t.someday ? '放到以后了 🌙' : '移回今天了 ☀️', () => {
    t.someday = !t.someday
  })
}

// 今日三件：主动挑 1–3 件，只在今天有效
const toggleTodayPick = (id) => {
  const t = tasks.value.find(x => x.id === id)
  if (!t || t.completed) return
  if (t.someday || isFutureStart(t)) {
    showToast('先把它移回今天，再选今日三件', null)
    return
  }
  if (todayPickDate.value !== dayStamp()) {
    todayPickDate.value = dayStamp()
    todayPicks.value = []
  }
  // 清掉已经删除的旧 id，避免占位
  todayPicks.value = todayPicks.value.filter(x => tasks.value.some(task => task.id === x))
  const prev = [...todayPicks.value]
  const picked = todayPicks.value.includes(id)
  if (!picked && todayPicks.value.length >= 3) {
    showToast('今日三件已经满了，先移掉一件', null)
    return
  }
  todayPicks.value = picked ? todayPicks.value.filter(x => x !== id) : [...todayPicks.value, id]
  saveTodayPicks()
  if (cardIndex.value >= cardTasks.value.length) cardIndex.value = 0
  showToast(
    picked ? '已从今日三件移除' : `加入今日三件 ${todayPicks.value.length}/3 🎯`,
    () => { todayPicks.value = prev; saveTodayPicks() }
  )
}

const getMoodStyle = (moodKey) => {
  const m = MOODS.find(x => x.key === moodKey)
  return m ? { background: m.color, color: m.textColor } : {}
}

// ===== 重复任务：生成下一次 =====
const createNextRepeat = (task) => {
  const base = task.dueDate || Date.now()
  const next = new Date(base)
  if (task.repeat === 'daily') {
    next.setDate(next.getDate() + 1)
  } else if (task.repeat === 'weekly') {
    next.setDate(next.getDate() + 7)
  } else if (task.repeat === 'monthly') {
    const targetDay = next.getDate()
    next.setMonth(next.getMonth() + 1, 1)
    const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
    next.setDate(Math.min(targetDay, lastDay))
  } else if (task.repeat === 'customWeek') {
    const wd = task.repeatWeekdays || []
    let found = false
    for (let i = 1; i <= 14; i++) {
      const d = new Date(base)
      d.setDate(d.getDate() + i)
      if (wd.includes(d.getDay())) { next.setTime(d.getTime()); found = true; break }
    }
    if (!found) next.setDate(next.getDate() + 7)
  }
  next.setHours(23, 59, 59, 0)
  const copy = JSON.parse(JSON.stringify(task))
  copy.id = Date.now() + Math.random()
  copy.completed = false
  copy.completedAt = null
  copy.createdAt = Date.now()
  copy.dueDate = task.dueDate ? next.getTime() : null
  // 下一次的「开始日」= 它该出现的那天 0 点：
  // 当天完成的任务不会立刻冒出来，等到第二天 / 下周 / 下月才重新出现在列表
  copy.startDate = startOfDay(next.getTime())
  copy.focusSeconds = 0
  // 番茄数属于这一次，不能带进下一次，否则累计统计会重复
  copy.pomodoroCount = 0
  copy.someday = false
  copy.repeatWeekdays = task.repeatWeekdays || []
  copy.subtasks = (task.subtasks || []).map(s => ({ ...s, id: Date.now() + Math.random(), done: false }))
  tasks.value.unshift(copy)
}

// ===== 子任务 =====
const toggleSubtask = (taskId, subId) => {
  const t = tasks.value.find(x => x.id === taskId)
  if (!t || !t.subtasks) return
  const s = t.subtasks.find(x => x.id === subId)
  if (!s) return
  s.done = !s.done
  // 子任务全部完成 → 自动完成主任务（触发彩蛋）
  if (t.subtasks.length > 0 && t.subtasks.every(x => x.done) && !t.completed) {
    setTimeout(() => completeTask(t.id, true), 300)
  }
}

// ===== 卡片上添加单个任务的模块（只影响这张任务） =====
const installTaskModule = (taskId, key) => {
  const t = tasks.value.find(x => x.id === taskId)
  if (!t) return
  if (!Array.isArray(t.modules)) t.modules = inferModules(t)
  if (!t.modules.includes(key)) t.modules.push(key)
  // 总开关关着时，单任务也能用自己的截止日
  if (key === 'deadline' && !settings.value.dueDate) {
    const keep = new Set(settings.value.dueDateKeep || [])
    keep.add(t.id)
    settings.value.dueDateKeep = [...keep]
  }
  saveTasks()
}

// ===== 卡片快捷编辑保存：按改动的字段自动装上对应模块 =====
const quickUpdateTask = (taskId, patch) => {
  const t = tasks.value.find(x => x.id === taskId)
  if (!t) return
  if (!Array.isArray(t.modules)) t.modules = inferModules(t)
  Object.assign(t, patch)
  const ensure = (key, on) => {
    if (on && !t.modules.includes(key)) t.modules.push(key)
  }
  if ('dueDate' in patch) ensure('deadline', !!patch.dueDate)
  if ('note' in patch) ensure('note', !!patch.note)
  if ('tags' in patch) ensure('tags', (patch.tags || []).length > 0)
  if ('subtasks' in patch) ensure('subtasks', (patch.subtasks || []).length > 0)
  if ('dueDate' in patch && patch.dueDate && !settings.value.dueDate) {
    const keep = new Set(settings.value.dueDateKeep || [])
    keep.add(t.id)
    settings.value.dueDateKeep = [...keep]
  }
  saveTasks()
}

// 拖动装配 / 排序：顺序直接存进这个任务自己的 modules 数组
const reorderTaskModules = (taskId, sourceKey, targetKey) => {
  const t = tasks.value.find(x => x.id === taskId)
  if (!t || !MODULE_KEYS.includes(sourceKey) || !MODULE_KEYS.includes(targetKey)) return
  if (!Array.isArray(t.modules)) t.modules = inferModules(t)
  const next = t.modules.filter(k => k !== sourceKey)
  const targetIndex = next.indexOf(targetKey)
  if (targetIndex >= 0) next.splice(targetIndex, 0, sourceKey)
  else next.push(sourceKey)
  t.modules = next
  saveTasks()
}

// ===== 任务详情面板 =====
const openDetail = (task) => {
  detailTask.value = JSON.parse(JSON.stringify({
    ...task,
    note: task.note || '',
    tags: [...(task.tags || [])],
    emoji: task.emoji || '',
    subtasks: (task.subtasks || []).map(s => ({ ...s })),
    repeat: task.repeat || 'none',
    repeatWeekdays: [...(task.repeatWeekdays || [])],
    modules: Array.isArray(task.modules) ? [...task.modules] : inferModules(task),
  }))
  draftTagInput.value = ''
  draftSubInput.value = ''
  draftDue.value = tsToDateInput(task.dueDate)
  draftStart.value = tsToDateInput(task.startDate)
  showDetailAdd.value = false
  draftKeepDue.value = (settings.value.dueDateKeep || []).includes(task.id)
}
const closeDetail = () => {
  detailTask.value = null
  draftTagInput.value = ''
  draftSubInput.value = ''
  draftDue.value = ''
  draftStart.value = ''
  showDetailAdd.value = false
  draftKeepDue.value = false
}
const setDraftMood = (key) => {
  if (!detailTask.value) return
  const m = MOODS.find(x => x.key === key)
  if (!m) return
  detailTask.value.mood = m.key
  detailTask.value.moodEmoji = m.emoji
  detailTask.value.moodLabel = m.label
}
const addDraftTag = () => {
  const v = draftTagInput.value.trim()
  if (!v || !detailTask.value) return
  if (!detailTask.value.tags.includes(v)) detailTask.value.tags.push(v)
  addDraftModule('tags')
  draftTagInput.value = ''
}
const removeDraftTag = (tag) => {
  if (!detailTask.value) return
  detailTask.value.tags = detailTask.value.tags.filter(t => t !== tag)
}
// ===== 单任务模块装配（按需添加，不一股脑铺开） =====
const draftModuleVisible = (key) => {
  if (!detailTask.value) return false
  const mods = detailTask.value.modules || []
  if (!mods.includes(key)) return false
  if (key === 'deadline') return !!settings.value.dueDate || draftKeepDue.value
  return true
}
const addableDraftModules = computed(() => MODULES.filter(m => !draftModuleVisible(m.key)))

const addDraftModule = (key) => {
  if (!detailTask.value) return
  if (!Array.isArray(detailTask.value.modules)) detailTask.value.modules = []
  if (!detailTask.value.modules.includes(key)) detailTask.value.modules.push(key)
  if (key === 'deadline' && !settings.value.dueDate) draftKeepDue.value = true
}
const addDraftFeature = (key) => {
  addDraftModule(key)
  showDetailAdd.value = false
}
const removeDraftModule = (key) => {
  if (!detailTask.value || !Array.isArray(detailTask.value.modules)) return
  detailTask.value.modules = detailTask.value.modules.filter(k => k !== key)
  if (key === 'deadline') draftKeepDue.value = false
}
const addDraftSub = () => {
  const v = draftSubInput.value.trim()
  if (!v || !detailTask.value) return
  detailTask.value.subtasks.push({ id: Date.now() + Math.random(), text: v, done: false })
  addDraftModule('subtasks')
  draftSubInput.value = ''
}
const removeDraftSub = (id) => {
  if (!detailTask.value) return
  detailTask.value.subtasks = detailTask.value.subtasks.filter(s => s.id !== id)
}
const toggleDraftSub = (id) => {
  if (!detailTask.value) return
  const s = detailTask.value.subtasks.find(x => x.id === id)
  if (s) s.done = !s.done
}
const saveDetail = () => {
  if (!detailTask.value) return
  const t = tasks.value.find(x => x.id === detailTask.value.id)
  if (t) {
    Object.assign(t, {
      text: detailTask.value.text.trim() || t.text,
      mood: detailTask.value.mood,
      moodEmoji: detailTask.value.moodEmoji,
      moodLabel: detailTask.value.moodLabel,
      note: detailTask.value.note,
      tags: detailTask.value.tags,
      emoji: detailTask.value.emoji,
      subtasks: detailTask.value.subtasks,
      repeat: detailTask.value.repeat,
      repeatWeekdays: detailTask.value.repeat === 'customWeek'
        ? (detailTask.value.repeatWeekdays || [])
        : [],
      dueDate: draftDue.value ? new Date(draftDue.value + 'T23:59:59').getTime() : null,
      startDate: draftStart.value ? new Date(draftStart.value + 'T00:00:00').getTime() : null,
      someday: !!detailTask.value.someday,
      modules: Array.isArray(detailTask.value.modules) ? [...detailTask.value.modules] : [],
    })
    // 总开关关着时，记住这个任务是否单独启用截止日
    if (!settings.value.dueDate) {
      const keep = new Set(settings.value.dueDateKeep || [])
      const hasDeadline = (detailTask.value.modules || []).includes('deadline')
      if (hasDeadline && draftKeepDue.value) keep.add(t.id)
      if (!hasDeadline) keep.delete(t.id)
      settings.value.dueDateKeep = [...keep]
    }
  }
  closeDetail()
}

// ===== 单卡片切换 =====
const prevCard = () => { if (cardIndex.value > 0) cardIndex.value-- }
const nextCard = () => {
  if (cardIndex.value < cardTasks.value.length - 1) cardIndex.value++
  else cardIndex.value = 0
}

// ===== 抢「先放放」 =====
const onSkipClick = (e) => {
  const card = currentCard.value
  if (!card || skipFlying.value) return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const canSteal =
    settings.value.mischief &&
    !reduce &&
    skipStealTaskId.value !== card.id &&
    Date.now() - lastSkipStealAt > 30000
  if (!canSteal) {
    nextCard()
    return
  }
  skipStealTaskId.value = card.id
  lastSkipStealAt = Date.now()
  playSkipSteal(e.currentTarget)
}

// ===== 抢「先放放」+ 恶作剧加时 =====
// 恶作剧：真实给当前任务的专注计时加 5 分钟（计时在跑就加到计时上，否则计入累计专注）
const applyMischiefPenalty = (card) => {
  if (!card) return
  if (timerTaskId.value === card.id && timerRunning.value) {
    timerSeconds.value += MISCHIEF_SECONDS
    mischiefPenalty.value = { taskId: card.id, seconds: MISCHIEF_SECONDS, mode: 'timer' }
  } else {
    const t = tasks.value.find((x) => x.id === card.id)
    if (!t) return
    t.focusSeconds = (t.focusSeconds || 0) + MISCHIEF_SECONDS
    mischiefPenalty.value = { taskId: card.id, seconds: MISCHIEF_SECONDS, mode: 'focus' }
  }
  startMischiefCountdown()
}

// 小幽灵变成倒计时：跟着她一起走，一秒一跳
const startMischiefCountdown = () => {
  stopMischiefCountdown()
  mischiefLeft.value = MISCHIEF_SECONDS
  mischiefTimer = setInterval(() => {
    if (mischiefLeft.value > 0) mischiefLeft.value -= 1
    // 五分钟到，她玩够了主动还回来
    else if (skipFlying.value) releaseHeldSkip()
  }, 1000)
}

const stopMischiefCountdown = () => {
  if (mischiefTimer) clearInterval(mischiefTimer)
  mischiefTimer = 0
  mischiefLeft.value = -1
}

const revertMischiefPenalty = () => {
  const p = mischiefPenalty.value
  if (!p) return
  const t = tasks.value.find((x) => x.id === p.taskId)
  if (p.mode === 'timer' && timerTaskId.value === p.taskId) {
    timerSeconds.value = Math.max(0, timerSeconds.value - p.seconds)
  } else if (t) {
    t.focusSeconds = Math.max(0, (t.focusSeconds || 0) - p.seconds)
  }
  mischiefPenalty.value = null
  stopMischiefCountdown()
}

const stopHeldTracking = () => {
  if (skipFlyRaf) {
    cancelAnimationFrame(skipFlyRaf)
    skipFlyRaf = 0
  }
}

// 逐帧把被没收的按钮贴到小幽手上（弹簧跟随，位移全程连续，不触发整页重渲染）
const heldAnchor = { x: 0, y: 0, vx: 0, vy: 0, scale: 1, rot: 0, ready: false }
const trackHeldSkip = (dt = 0.016) => {
  const el = skipBtnEl.value
  const target = mascotRef.value?.getAnchor?.(skipPocket.value ? 'pocket' : '')
  if (!el || !target || !skipBaseRect) return
  if (!heldAnchor.ready) {
    // 起点就是按钮当前位置，从第一帧开始接管，避免和 CSS 过渡交接时闪一下
    heldAnchor.x = skipBaseRect.left + skipBaseRect.width / 2
    heldAnchor.y = skipBaseRect.top + skipBaseRect.height / 2
    heldAnchor.vx = 0
    heldAnchor.vy = 0
    heldAnchor.scale = 1
    heldAnchor.rot = 0
    heldAnchor.ready = true
  }
  // 弹簧：k 决定速度，c 决定回弹，接近临界阻尼，滑过去不弹跳
  const k = 90
  const c = 18
  heldAnchor.vx += (k * (target.x - heldAnchor.x) - c * heldAnchor.vx) * dt
  heldAnchor.vy += (k * (target.y - heldAnchor.y) - c * heldAnchor.vy) * dt
  heldAnchor.x += heldAnchor.vx * dt
  heldAnchor.y += heldAnchor.vy * dt
  heldAnchor.scale += (0.58 - heldAnchor.scale) * Math.min(1, dt * 6)
  heldAnchor.rot += (-10 - heldAnchor.rot) * Math.min(1, dt * 6)

  const dx = heldAnchor.x - (skipBaseRect.left + skipBaseRect.width / 2)
  const dy = heldAnchor.y - (skipBaseRect.top + skipBaseRect.height / 2)
  el.style.transform = `translate(${dx}px, ${dy}px) rotate(${heldAnchor.rot.toFixed(2)}deg) scale(${heldAnchor.scale.toFixed(3)})`
  // 藏到身后时压到小幽图层下面，只露出一点点边，像真的塞到背后了
  el.style.zIndex = skipPocket.value ? '1' : '80'
}

const startHeldTracking = () => {
  stopHeldTracking()
  let last = performance.now()
  const tick = (now) => {
    if (!skipFlying.value) return
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000))
    last = now
    trackHeldSkip(dt)
    skipFlyRaf = requestAnimationFrame(tick)
  }
  skipFlyRaf = requestAnimationFrame(tick)
}

const playSkipSteal = (btn) => {
  if (!btn) return
  const card = currentCard.value
  const rect = btn.getBoundingClientRect()
  skipBaseRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  ++skipStealToken
  heldAnchor.ready = false
  skipFlying.value = true
  btn.style.position = 'relative'
  btn.style.zIndex = '80'
  btn.style.transition = 'none'
  // 恶作剧核心：真实加 5 分钟
  applyMischiefPenalty(card)
  setPetBubble('诶嘿嘿～这个先没收！', 2200)
  // 全程用弹簧跟随：先飞到她手边，再顺势藏到身后，中间没有交接
  startHeldTracking()
  setTimeout(() => {
    if (skipFlying.value) skipPocket.value = true
  }, 560)
}

// 点小幽：归还按钮 + 撤销加时
const releaseHeldSkip = () => {
  if (!skipFlying.value) return
  stopHeldTracking()
  skipFlying.value = false
  skipHeld.value = false
  skipPocket.value = false
  revertMischiefPenalty()
  setPetBubble('哼，还你啦～', 2400)
  const el = skipBtnEl.value
  if (!el) return
  el.style.transition = 'transform .45s cubic-bezier(.4,0,.2,1)'
  el.style.zIndex = '80'
  el.style.transform = 'translate(0,0) rotate(0deg) scale(1)'
  setTimeout(() => {
    el.style.transition = ''
    el.style.transform = ''
    el.style.position = ''
    el.style.zIndex = ''
  }, 460)
}

// 卡片切换时中止未完成的抢夺，避免状态落到新卡片
watch(
  () => currentCard.value?.id,
  () => {
    skipStealToken++
    stopHeldTracking()
    revertMischiefPenalty()
    skipFlying.value = false
    skipHeld.value = false
    skipPocket.value = false
    cardShowMore.value = false
    cardSubsExpanded.value = false
    const el = skipBtnEl.value
    if (el) {
      el.style.transition = ''
      el.style.transform = ''
      el.style.position = ''
      el.style.zIndex = ''
    }
  }
)

// ===== 守「搞定了」：她站到完成按钮旁边，点击时原地庆祝 =====
const syncGuard = () => {
  const el = completeBtnEl.value
  if (viewMode.value === 'card' && currentCard.value && el) {
    mascotRef.value?.guardAt?.(el)
  } else {
    mascotRef.value?.releaseGuard?.()
  }
}

watch(
  [() => currentCard.value?.id, viewMode],
  () => nextTick(syncGuard)
)

// ===== 手动排序 =====
const moveTask = (id, dir) => {
  const list = picksActive.value ? cardTasks.value : activeTasks.value
  const i = list.findIndex(t => t.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return
  const ia = tasks.value.findIndex(t => t.id === list[i].id)
  const ib = tasks.value.findIndex(t => t.id === list[j].id)
  if (ia < 0 || ib < 0) return
  const tmp = tasks.value[ia]
  tasks.value[ia] = tasks.value[ib]
  tasks.value[ib] = tmp
  cardIndex.value = j
}

// ===== 完成奖励动画 + 夸奖语 =====
const CELEBRATION_EMOJIS = ['🎉', '✨', '⭐', '💫', '🌟', '🎊', '🏆', '🔥']
const celebrate = (type = 'normal') => {
  mascotHappy.value = true
  setTimeout(() => { mascotHappy.value = false }, 700)
  setPetBubble(type === 'subtask' ? '清单清空！' : '又搞定一件！', 1800)
  praiseText.value = type === 'subtask'
    ? '清单全部清空！太强了 🎯'
    : PRAISES[Math.floor(Math.random() * PRAISES.length)]
  showCelebration.value = true
  floatingEmojis.value = []
  const count = type === 'subtask' ? 20 : 12
  for (let i = 0; i < count; i++) {
    floatingEmojis.value.push({
      id: i,
      emoji: CELEBRATION_EMOJIS[Math.floor(Math.random() * CELEBRATION_EMOJIS.length)],
      x: 50 + (Math.random() - 0.5) * 80,
      y: 50 + (Math.random() - 0.5) * 60,
      delay: Math.random() * 0.3,
    })
  }
  setTimeout(() => {
    showCelebration.value = false
    floatingEmojis.value = []
    praiseText.value = ''
  }, 1400)
}

// ===== 撤销提示条 =====
const showToast = (text, undo) => {
  if (toastTimer) clearTimeout(toastTimer)
  toast.value = { text, undo }
  toastTimer = setTimeout(() => { toast.value = null }, 5000)
}
const undoLast = () => {
  if (toast.value && toast.value.undo) toast.value.undo()
  if (toastTimer) clearTimeout(toastTimer)
  toast.value = null
}

// ===== 数据备份：导出 / 导入 =====
const buildBackup = () => ({
  version: DATA_VERSION,
  exportedAt: Date.now(),
  tasks: tasks.value,
  achievements: unlockedAchievements.value,
  settings: settings.value,
})

const exportData = () => {
  const payload = buildBackup()
  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const d = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    const a = document.createElement('a')
    a.href = url
    a.download = `plan-done-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setPetBubble('备份已导出～', 2200)
  } catch (e) {
    setPetBubble('导出失败了…', 2200)
  }
}

const pickImport = (mode = 'overwrite') => {
  importMode.value = mode
  importFileEl.value?.click()
}

const handleImportFile = (e) => {
  const file = e.target.files && e.target.files[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    window.alert('备份文件超过 5MB，请确认是否选对了文件。')
    e.target.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || ''))
      const list = Array.isArray(data) ? data : data.tasks
      if (!Array.isArray(list)) throw new Error('bad data')
      const merge = importMode.value === 'merge'
      const tip = merge
        ? `合并导入 ${list.length} 条数据？（同 id 的跳过，现有任务保留）`
        : '导入会覆盖当前的本地数据，确定继续吗？'
      if (!window.confirm(tip)) return
      const prev = {
        tasks: JSON.parse(JSON.stringify(tasks.value)),
        achievements: [...unlockedAchievements.value],
        settings: { ...settings.value },
      }
      const undo = () => {
        tasks.value = prev.tasks
        unlockedAchievements.value = prev.achievements
        settings.value = prev.settings
        cardIndex.value = 0
      }
      const incoming = list.map(migrateTask)
      if (merge) {
        const ids = new Set(tasks.value.map(t => t.id))
        const added = incoming.filter(t => !ids.has(t.id))
        tasks.value = [...tasks.value, ...added]
        closeDetail()
        showToast(`合并了 ${added.length} 件`, undo)
      } else {
        tasks.value = incoming
        if (Array.isArray(data.achievements)) unlockedAchievements.value = sanitizeAchievements(data.achievements)
        if (data.settings && typeof data.settings === 'object') {
          settings.value = { ...DEFAULT_SETTINGS, ...data.settings }
        }
        // 导入的设置可能把计时能力关掉，别让计时器留在后台空转
        if (!settings.value.timer && timerTaskId.value !== null) stopTimer(true)
        cardIndex.value = 0
        closeDetail()
        checkAchievements()
        showToast(`已导入 ${incoming.length} 件`, undo)
      }
      setPetBubble('数据搬回来啦～', 2400)
    } catch (err) {
      window.alert('这个文件看不懂，可能不是本应用的备份。')
    }
  }
  reader.readAsText(file)
  e.target.value = ''
}

// ===== 本地版本备份 & 日历导出 =====
const formatBackupTime = (ts) => {
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const refreshBackups = () => { backupList.value = loadBackups() }
watch(showSettings, (open) => { if (open) refreshBackups() })

const restoreBackup = (entry) => {
  if (!entry) return
  if (!window.confirm(`恢复到 ${formatBackupTime(entry.ts)} 的备份？当前任务会被覆盖。`)) return
  const prev = {
    tasks: JSON.parse(JSON.stringify(tasks.value)),
    achievements: [...unlockedAchievements.value],
    settings: { ...settings.value },
  }
  const undo = () => {
    tasks.value = prev.tasks
    unlockedAchievements.value = prev.achievements
    settings.value = prev.settings
    cardIndex.value = 0
  }
  tasks.value = (entry.tasks || []).map(migrateTask)
  unlockedAchievements.value = sanitizeAchievements(entry.achievements)
  if (entry.settings && typeof entry.settings === 'object') {
    settings.value = { ...DEFAULT_SETTINGS, ...entry.settings }
  }
  if (!settings.value.timer && timerTaskId.value !== null) stopTimer(true)
  cardIndex.value = 0
  closeDetail()
  checkAchievements()
  refreshBackups()
  showToast(`已恢复 ${tasks.value.length} 件`, undo)
}

const exportCalendar = () => {
  const count = tasks.value.filter((t) => !t.completed && t.dueDate).length
  if (!count) {
    showToast('没有带截止日期的进行中任务', null)
    return
  }
  downloadICS(tasks.value)
  setPetBubble(`导出 ${count} 个截止日～`, 2200)
}

// ===== WebDAV 云同步 =====
const formatSyncTime = (ts) => {
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const setCloudStatus = (type, text) => { cloudStatus.value = { type, text } }
const cloudLastSyncText = computed(() => cloud.value.lastSyncAt ? formatSyncTime(cloud.value.lastSyncAt) : '')
const cloudReady = () => !!(cloud.value.url.trim() && cloud.value.user.trim() && cloud.value.pass)

const saveCloudConfig = () => {
  cloud.value.url = cloud.value.url.trim()
  cloud.value.user = cloud.value.user.trim()
  if (!cloud.value.url) { setCloudStatus('error', '先填 WebDAV 服务器地址'); return }
  if (saveCloudSettings(cloud.value)) {
    cloudAutoReady = true
    setCloudStatus('success', '配置已保存在本机')
  } else {
    setCloudStatus('error', '保存失败：浏览器存储不可用')
  }
}

const uploadCloud = async (silent = false) => {
  if (cloudBusy.value) return
  if (!cloudReady()) {
    if (!silent) setCloudStatus('error', '先把地址、账号、密码填完整')
    return
  }
  cloudBusy.value = true
  setCloudStatus('working', '正在上传…')
  try {
    await uploadBackup(cloud.value, buildBackup())
    const at = Date.now()
    cloud.value.lastSyncAt = at
    saveCloudSettings(cloud.value)
    setCloudStatus('success', `上传成功 · ${formatSyncTime(at)}`)
    if (!silent) {
      showToast('已上传到云端 ☁️')
      setPetBubble('云端备份好啦～', 2200)
    }
  } catch (e) {
    setCloudStatus('error', e.message || '上传失败')
    if (!silent) showToast(`上传失败：${e.message || '未知错误'}`, null)
  } finally {
    cloudBusy.value = false
  }
}

const downloadCloud = async (mode = 'merge') => {
  if (cloudBusy.value) return
  if (!cloudReady()) { setCloudStatus('error', '先把地址、账号、密码填完整'); return }
  if (mode === 'overwrite' && !window.confirm('会覆盖当前本地数据，确定从云端恢复吗？')) return
  cloudBusy.value = true
  setCloudStatus('working', '正在下载…')
  try {
    const data = await downloadBackup(cloud.value)
    const list = Array.isArray(data) ? data : data.tasks
    if (!Array.isArray(list)) throw new Error('云端文件不是计划通备份')
    const incoming = list.map(migrateTask)
    const prev = {
      tasks: JSON.parse(JSON.stringify(tasks.value)),
      achievements: [...unlockedAchievements.value],
      settings: { ...settings.value },
    }
    cloudApplying = true
    if (mode === 'merge') {
      const ids = new Set(tasks.value.map(t => t.id))
      const added = incoming.filter(t => !ids.has(t.id))
      tasks.value = [...tasks.value, ...added]
      closeDetail()
      showToast(`合并了 ${added.length} 件`, () => { tasks.value = prev.tasks })
    } else {
      tasks.value = incoming
      if (Array.isArray(data.achievements)) unlockedAchievements.value = sanitizeAchievements(data.achievements)
      if (data.settings && typeof data.settings === 'object') {
        settings.value = { ...DEFAULT_SETTINGS, ...data.settings }
      }
      if (!settings.value.timer && timerTaskId.value !== null) stopTimer(true)
      cardIndex.value = 0
      closeDetail()
      checkAchievements()
      showToast(`已从云端恢复 ${incoming.length} 件`, () => {
        tasks.value = prev.tasks
        unlockedAchievements.value = prev.achievements
        settings.value = prev.settings
        cardIndex.value = 0
      })
    }
    const at = Date.now()
    cloud.value.lastSyncAt = at
    saveCloudSettings(cloud.value)
    setCloudStatus('success', `下载成功 · ${formatSyncTime(at)}`)
    setPetBubble('数据搬回来啦～', 2400)
  } catch (e) {
    setCloudStatus('error', e.message || '下载失败')
    showToast(`下载失败：${e.message || '未知错误'}`, null)
  } finally {
    cloudBusy.value = false
    // 下载引起的 tasks/settings 变化不要立刻又自动传回云端
    setTimeout(() => { cloudApplying = false }, 1200)
  }
}

const scheduleCloudAuto = () => {
  if (!cloudAutoReady || cloudApplying) return
  if (!cloud.value.auto || !cloudReady()) return
  if (cloudAutoTimer) clearTimeout(cloudAutoTimer)
  cloudAutoTimer = setTimeout(() => { uploadCloud(true) }, 2000)
}
watch([tasks, settings, unlockedAchievements], scheduleCloudAuto, { deep: true })

// 数据统计：heatmapDays / heatColor / weekFocus / barHeight / barMinutes / WEEK_DAYS 已由 useStats 提供

// ===== 键盘快捷键 =====
const isTypingTarget = (el) => {
  if (!el) return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable
}
const anyOverlayOpen = () =>
  !!(detailTask.value || showStats.value || showBadgeWall.value || showSettings.value)

const onKeydown = (e) => {
  if (e.key === 'Escape') {
    if (detailTask.value) return closeDetail()
    if (showStats.value) { showStats.value = false; return }
    if (showBadgeWall.value) { showBadgeWall.value = false; return }
    if (showSettings.value) { showSettings.value = false; return }
    if (showAddForm.value) {
      // 有未保存文字时先确认，防止 Esc 误丢草稿
      if (newTaskText.value.trim() && !window.confirm('关闭后未保存的文字会丢失，确定关闭吗？')) return
      showAddForm.value = false
      return
    }
    return
  }
  if (isTypingTarget(e.target)) return
  if (anyOverlayOpen()) return
  if (showAddForm.value) return

  if (e.code === 'Space') {
    if (viewMode.value === 'card' && currentCard.value) {
      e.preventDefault()
      completeTask(currentCard.value.id)
    }
  } else if (e.key === 'ArrowLeft') {
    if (viewMode.value === 'card') prevCard()
  } else if (e.key === 'ArrowRight') {
    if (viewMode.value === 'card') nextCard()
  } else if (e.key === 'n' || e.key === 'N') {
    showAddForm.value = true
  }
}
</script>

<template>
  <div class="app" :class="'view-' + viewMode">
    <!-- 品牌启动页 -->
    <Transition name="splash">
      <div v-if="showSplash" class="splash">
        <div ref="splashLogoEl" class="splash-logo"><BrandLogo :size="104" /></div>
        <h1 ref="splashTitleEl" class="splash-title">计划通</h1>
        <p ref="splashSloganEl" class="splash-slogan">计划通了，事儿就顺了</p>
      </div>
    </Transition>

    <!-- 顶部 -->
    <header class="header">
      <div class="header-top">
        <div class="brand">
          <BrandLogo :size="30" interactive />
          <h1>计划通</h1>
        </div>
        <div class="header-right">
          <div class="mode-switch">
            <button :class="{ active: viewMode === 'card' }" @click="viewMode = 'card'; cardIndex = 0">卡片</button>
            <button :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'">列表</button>
            <button :class="{ active: viewMode === 'calendar' }" @click="viewMode = 'calendar'">日历</button>
            <button v-if="!isMobileDevice" class="board-entry" :class="{ active: viewMode === 'board' }" @click="viewMode = 'board'">贴墙</button>
          </div>
          <button class="gear-btn" @click="showStats = true" title="数据统计"><LineIcon name="chart" :size="17" /></button>
          <button class="gear-btn" @click="showBadgeWall = true" title="徽章墙"><LineIcon name="award" :size="17" /></button>
          <button class="gear-btn" @click="showSettings = true" title="能力中心"><LineIcon name="settings" :size="17" /></button>
        </div>
      </div>
      <p class="subtitle daily-quote">「{{ dailyQuote }}」</p>
    </header>

    <!-- 数据统计面板 -->
    <div v-if="settings.stats" class="stats-panel">
      <div class="stat-item"><span class="stat-num">{{ stats.todayDone }}</span><span class="stat-label">今日完成</span></div>
      <div class="stat-item"><span class="stat-num">{{ stats.weekDone }}</span><span class="stat-label">本周完成</span></div>
      <div class="stat-item"><span class="stat-num">{{ formatFocus(stats.focused) }}</span><span class="stat-label">总专注</span></div>
      <div class="stat-item"><span class="stat-num">{{ stats.activeDays }}</span><span class="stat-label">累计天数</span></div>
      <div v-if="settings.pomodoro" class="stat-item"><span class="stat-num">{{ stats.pomodoros }}</span><span class="stat-label">🍅 番茄</span></div>
    </div>

    <!-- ===== 单卡片模式 ===== -->
    <main class="main card-mode" v-if="viewMode === 'card'">
      <div v-if="todayBoardTotal" class="today-progress">
        <div class="today-progress-head">
          <span v-if="picksActive">🎯 今日三件 {{ pickedDoneCount }}/{{ pickedExistingCount }}</span>
          <span v-else>今日进度 {{ stats.todayDone }}/{{ todayBoardTotal }}</span>
          <span>{{ cardTasks.length ? `还剩 ${cardTasks.length} 件` : (picksActive ? '今日三件已完成' : '全部搞定') }}</span>
        </div>
        <div class="today-progress-track"><i :style="{ width: (picksActive ? pickedPct : todayPct) + '%' }"></i></div>
      </div>
      <template v-if="currentCard">
        <div class="card-nav">
          <button class="nav-btn" :disabled="cardIndex === 0" @click="prevCard">←</button>
          <span class="card-progress">{{ cardIndex + 1 }}/{{ cardTasks.length }}</span>
          <button class="nav-btn" :disabled="cardIndex >= cardTasks.length - 1" @click="nextCard">→</button>
          <button v-if="settings.sortControl" class="sort-btn" @click="cycleSortMode">
            {{ currentSort.emoji }} {{ currentSort.label }}
          </button>
          <button class="today-pick-entry" @click="viewMode = 'list'; filter = 'all'">
            {{ picksActive ? `🎯 今日 ${pickedExistingCount}/3` : '🎯 选今日三件' }}
          </button>
          <button v-if="somedayCount" class="someday-entry" @click="viewMode = 'list'; filter = 'someday'">
            🌙 以后 {{ somedayCount }}
          </button>
        </div>

        <TaskCard
          :task="currentCard"
          :settings="settings"
          :mood-color="moodColor"
          :due-class="dueClass"
          :format-due="formatDue"
          :repeat-label="repeatLabel"
          :subtask-done="subtaskDone"
          :subtask-pct="subtaskPct"
          @open-detail="openDetail"
          @subtask-toggle="toggleSubtask"
          @add-module="installTaskModule"
          @reorder-module="reorderTaskModules"
          @quick-update="quickUpdateTask"
        />

        <!-- 计时器：独立组件，避免每秒整页重渲染 -->
        <FocusTimer v-if="settings.timer" :task="currentCard" :settings="settings" />

        <div class="card-actions">
          <div v-if="settings.sortControl && sortMode === 'manual'" class="manual-order">
            <button @click="moveTask(currentCard.id, -1)" :disabled="cardIndex === 0">↑</button>
            <button @click="moveTask(currentCard.id, 1)" :disabled="cardIndex >= cardTasks.length - 1">↓</button>
          </div>
          <button ref="completeBtnEl" class="btn-complete" data-seat @click="completeTask(currentCard.id)">✅ 搞定了</button>
          <button ref="skipBtnEl" class="btn-skip" data-seat :disabled="skipFlying" @click="onSkipClick">
            先放放<span v-if="skipFlying" class="skip-penalty">+5:00 😈</span>
          </button>
        </div>
      </template>

      <div v-else-if="picksActive" class="placeholder celebration" data-seat>
        <span class="emoji">🎯</span>
        <h2>今日三件完成啦</h2>
        <p>这三件都搞定了，状态不错</p>
        <button class="btn-add-small" @click="viewMode = 'list'; filter = 'all'">看看其他任务</button>
      </div>

      <div v-else-if="stats.total > 0" class="placeholder celebration" data-seat>
        <span class="emoji">🎊</span>
        <h2>全部搞定了！</h2>
        <p>今天的能量已充满 ⚡</p>
        <button class="btn-add-small" @click="showAddForm = true">再加一件？</button>
      </div>

      <div v-else class="placeholder" data-seat>
        <h2 :class="{ 'title-shake': titleShake }">
          <span
            v-for="(ch, i) in ['今', '天', '还', '没', '任', '务']"
            :key="i"
            class="title-char"
            :class="{ 'char-fall': titleDropped && i === 0 }"
          >{{ ch }}</span>
        </h2>
        <p>点下面的按钮，加一件小事开始吧</p>
      </div>
    </main>

    <!-- ===== 列表模式 ===== -->
    <main class="main list-mode" v-else-if="viewMode === 'list'">
      <div class="list-search" v-if="tasks.length > 0">
        <div class="search-wrap">
          <LineIcon name="search" :size="15" />
          <input v-model="searchKeyword" type="text" placeholder="搜索任务…" class="search-input" />
        </div>
      </div>

      <div class="filter-toolbar" v-if="tasks.length > 0">
        <button class="filter-toggle" @click="showFilterDrawer = !showFilterDrawer">
          筛选 <span v-if="activeFilterCount" class="filter-badge">{{ activeFilterCount }}</span>
        </button>
        <div class="active-chips">
          <span v-if="moodFilter !== 'all'" class="filter-chip">{{ moodLabel(moodFilter) }} <i @click="moodFilter = 'all'">×</i></span>
          <span v-for="tag in tagFilter" :key="'af-'+tag" class="filter-chip">#{{ tag }} <i @click="toggleTagFilter(tag)">×</i></span>
          <span v-if="dueFilter !== 'all'" class="filter-chip"><LineIcon name="calendar" :size="12" /> {{ DUE_FILTER_LABELS[dueFilter] }} <i @click="dueFilter = 'all'">×</i></span>
        </div>
        <button v-if="hasActiveFilters" class="filter-clear" @click="clearFilters">清空</button>
      </div>

      <div class="filter-panel" :class="{ open: showFilterDrawer }" v-if="tasks.length > 0">
        <div class="filter-group">
          <span class="filter-group-label">情绪</span>
          <div class="chip-row">
            <button :class="{ active: moodFilter === 'all' }" @click="moodFilter = 'all'">全部</button>
            <button v-for="m in MOODS" :key="m.key" :class="{ active: moodFilter === m.key }" @click="moodFilter = moodFilter === m.key ? 'all' : m.key">{{ m.emoji }} {{ m.label }}</button>
          </div>
        </div>
        <div class="filter-group" v-if="allTags.length">
          <span class="filter-group-label">标签</span>
          <div class="chip-row">
            <button v-for="tag in allTags" :key="tag" :class="{ active: tagFilter.includes(tag) }" @click="toggleTagFilter(tag)">#{{ tag }}</button>
          </div>
        </div>
        <div class="filter-group">
          <span class="filter-group-label">截止</span>
          <div class="chip-row">
            <button v-for="d in [{k:'all',t:'全部'},{k:'today',t:'今天到期'},{k:'overdue',t:'已过期'},{k:'none',t:'无截止'}]" :key="d.k" :class="{ active: dueFilter === d.k }" @click="dueFilter = d.k">{{ d.t }}</button>
          </div>
        </div>
      </div>

      <div class="stats-bar" v-if="tasks.length > 0">
        <span>今日 <strong>{{ stats.todayDone }}</strong>/{{ boardTaskCount }}<em v-if="picksActive" class="pick-count"><LineIcon name="target" :size="12" /> {{ pickedExistingCount }}/3</em></span>
        <div class="filter-tabs">
          <button
            v-for="f in [{k:'all', t:'全部'},{k:'active', t:'进行中'},{k:'completed', t:'完成'},{k:'someday', t:'以后'}]"
            :key="f.k"
            :class="{ active: filter === f.k }"
            @click="filter = f.k"
          >{{ f.t }}</button>
        </div>
      </div>

      <div
        v-for="task in filteredTasks"
        :key="task.id"
        class="task-card"
        data-seat
        :class="{ completed: task.completed }"
      >
        <div class="task-check" @click="completeTask(task.id)">
          <LineIcon v-if="task.completed" name="check" :size="16" />
          <span v-else class="circle"></span>
        </div>

        <div class="task-body" @click="openDetail(task)">
          <p class="task-text">
            <span v-if="task.emoji" class="task-emoji">
              <StickerIcon v-if="isStickerKey(task.emoji)" :name="task.emoji" :size="14" />
              <template v-else>{{ task.emoji }}</template>
            </span>
            {{ task.text }}
          </p>
          <div class="task-meta">
            <span class="task-mood" :style="getMoodStyle(task.mood)">{{ task.moodLabel }}</span>
            <span v-if="task.subtasks && task.subtasks.length" class="task-chip"><LineIcon name="check" :size="11" /> {{ subtaskDone(task) }}/{{ task.subtasks.length }}</span>
            <span v-if="task.tags && task.tags.length" class="task-chip">#{{ task.tags.join(' #') }}</span>
            <span v-if="task.repeat && task.repeat !== 'none'" class="task-chip"><LineIcon name="repeat" :size="11" /> {{ repeatLabel(task.repeat, task.repeatWeekdays) }}</span>
            <span v-if="task.dueDate && (settings.dueDate || (settings.dueDateKeep || []).includes(task.id))" class="task-due" :class="dueClass(task.dueDate)"><LineIcon name="calendar" :size="11" /> {{ formatDue(task.dueDate) }}</span>
            <span v-if="settings.timer && task.focusSeconds" class="task-focus"><LineIcon name="clock" :size="11" /> {{ formatFocus(task.focusSeconds) }}</span>
          </div>
        </div>

        <button
          v-if="!task.completed"
          class="task-pin"
          :class="{ on: isPickedToday(task) }"
          :title="isPickedToday(task) ? '移出今日三件' : '加入今日三件'"
          @click.stop="toggleTodayPick(task.id)"
        ><LineIcon name="target" :size="15" /></button>
        <button class="task-delete" @click="deleteTask(task.id)"><LineIcon name="close" :size="14" /></button>
      </div>

      <div v-if="filteredTasks.length === 0" class="placeholder" data-seat>
        <span class="emoji">🌱</span>
        <h2>暂无任务</h2>
        <p>切换筛选或加一件事</p>
      </div>
    </main>

    <!-- ===== 日历模式 ===== -->
    <main class="main calendar-mode" v-else-if="viewMode === 'calendar'">
      <div class="cal-header">
        <button class="cal-nav" @click="prevMonth">‹</button>
        <span class="cal-title">{{ calTitle }}</span>
        <button class="cal-nav" @click="nextMonth">›</button>
        <button class="cal-today" @click="goToday">今天</button>
      </div>
      <div class="cal-weekdays">
        <span v-for="d in ['日','一','二','三','四','五','六']" :key="d">{{ d }}</span>
      </div>
      <div class="cal-grid">
        <button
          v-for="(cell, i) in calCells"
          :key="i"
          class="cal-cell"
          :class="{ 'out-month': !cell.inMonth, today: cell.isToday, selected: selectedDate && dayKey(cell.date.getTime()) === dayKey(selectedDate.getTime()) }"
          @click="selectedDate = cell.date"
        >
          <span class="cal-day-num">{{ cell.day }}</span>
          <div class="cal-dots" v-if="cell.tasks.length">
            <span v-for="(t, j) in cell.tasks.slice(0, 3)" :key="j" class="cal-dot" :style="{ background: moodColor(t.mood) }"></span>
          </div>
        </button>
      </div>
      <div class="cal-day-panel" v-if="selectedDate">
        <div class="cal-day-panel-head">
          <span>{{ formatCalDate(selectedDate) }} · {{ selectedDateTasks.length }} 件</span>
          <button class="cal-close" @click="selectedDate = null"><LineIcon name="close" :size="15" /></button>
        </div>
        <div v-if="selectedDateTasks.length" class="cal-day-list">
          <div v-for="t in selectedDateTasks" :key="t.id" class="cal-day-task" :class="{ completed: t.completed }">
            <button class="cal-check" @click="completeTask(t.id)"><LineIcon v-if="t.completed" name="check" :size="12" /></button>
            <div class="cal-task-main" @click="openDetail(t)">
              <span class="cal-task-text">{{ t.text }}</span>
              <div class="cal-task-meta">
                <span v-if="t.repeat && t.repeat !== 'none'" class="cal-meta-chip">
                  <LineIcon name="repeat" :size="10" /> {{ repeatLabel(t.repeat, t.repeatWeekdays) }}
                </span>
                <span v-if="t.subtasks && t.subtasks.length" class="cal-meta-chip">
                  {{ t.subtasks.filter(s => s.done).length }}/{{ t.subtasks.length }} 步
                </span>
                <span v-if="t.note" class="cal-meta-note">{{ t.note }}</span>
                <span v-for="tag in (t.tags || [])" :key="tag" class="cal-meta-tag">#{{ tag }}</span>
              </div>
            </div>
            <span class="cal-task-mood" :style="{ background: moodColor(t.mood) }"></span>
          </div>
        </div>
        <div v-else class="cal-day-empty">这天没有任务，歇着也挺好</div>
      </div>
    </main>

    <!-- ===== 便利贴墙（仅电脑端） ===== -->
    <main class="main board-mode" v-else-if="viewMode === 'board'">
      <div class="board-toolbar">
        <div class="board-mode-toggle">
          <button :class="{ active: boardCardMode === 'compact' }" @click="boardCardMode = 'compact'">紧凑</button>
          <button :class="{ active: boardCardMode === 'full' }" @click="boardCardMode = 'full'">完整</button>
        </div>
        <button class="board-tool-btn" @click="autoArrangeBoard"><LineIcon name="sort" :size="14" /> 自动排列</button>
        <button class="board-tool-btn" :disabled="boardSelectedCount < 2" @click="arrangeSelectedBoard">
          整理所选<span v-if="boardSelectedCount">（{{ boardSelectedCount }}）</span>
        </button>
        <button class="board-tool-btn" @click="resetBoardView">重置视图</button>
        <span class="board-hint">拖动摆放 · Ctrl 多选 · 空白平移 · 滚轮缩放</span>
        <span class="board-count">{{ boardItems.length }} 件</span>
      </div>

      <div
        ref="boardViewport"
        class="board-viewport"
        @pointerdown="startBoardPan"
        @wheel.prevent="onBoardWheel"
      >
        <div class="board-world" :style="boardWorldStyle">
          <div class="board-grid-bg" aria-hidden="true"></div>

          <div
            v-for="(task, i) in boardItems"
            :key="task.id"
            class="board-item"
            :class="['mode-' + boardCardMode, { dragging: boardDraggingId === task.id, selected: boardSelectedIds.includes(task.id), 'board-top': boardTopId === task.id }]"
            :style="boardItemStyle(task, i)"
            @pointerdown.stop="startCardDrag($event, task)"
          >
            <template v-if="boardCardMode === 'compact'">
              <div class="note-emoji">
                <StickerIcon v-if="isStickerKey(task.emoji)" :name="task.emoji" :size="34" />
                <template v-else>{{ task.emoji || task.moodEmoji }}</template>
              </div>
              <p class="note-text">{{ task.text }}</p>
              <div class="note-foot">
                <span class="note-mood">{{ task.moodLabel }}</span>
                <span class="note-mods">
                  <LineIcon v-for="m in taskBoardModules(task)" :key="m.key" :name="m.icon" :size="12" />
                </span>
              </div>
              <span class="note-pin"></span>
            </template>

            <TaskCard
              v-else
              :task="task"
              :settings="settings"
              :mood-color="moodColor"
              :due-class="dueClass"
              :format-due="formatDue"
              :repeat-label="repeatLabel"
              :subtask-done="subtaskDone"
              :subtask-pct="subtaskPct"
              @open-detail="openDetail"
              @subtask-toggle="toggleSubtask"
              @add-module="installTaskModule"
              @reorder-module="reorderTaskModules"
              @quick-update="quickUpdateTask"
            />
          </div>

          <div v-if="boardItems.length === 0" class="board-empty">墙上还没有任务，先加一件吧</div>
        </div>
      </div>
    </main>

    <!-- 连续物理角色：可抓手 / 抓脚 / 抓身体拖拽 -->
    <Mascot
      ref="mascotRef"
      :happy="mascotHappy"
      :bubble="mascotBubble"
      :has-tasks="activeTasks.length > 0"
      :receiving="skipFlying && !skipHeld"
      :smug="skipHeld && !skipPocket"
      :pocketed="skipPocket"
      :ghost-timer="skipFlying ? mischiefLeft : -1"
      @poke="pokeMascot"
      @say="onPetSay"
    />

    <!-- Spine 骨骼版测试：?spine=1 时全屏覆盖，不影响主应用 -->
    <MascotSpine v-if="showSpineTest" />

    <!-- 累计天数徽章（不强调连续，断了也不清零） -->
    <div v-if="stats.activeDays >= 2" class="streak-badge"><LineIcon name="award" :size="13" /> 已累计 {{ stats.activeDays }} 天</div>

    <!-- 添加按钮 / 添加表单 -->
    <footer class="footer">
      <div v-if="!showAddForm" class="fab" data-seat @click="showAddForm = true">
        <span class="plus">+</span>
        <span class="fab-text">加一件事</span>
      </div>

      <div v-else class="add-form">
        <textarea
          v-model="newTaskText"
          placeholder="今天想做什么？可以直接写「明天交高数」「每周三跑步」"
          rows="2"
          @keydown.enter.prevent="addTask"
          autofocus
        ></textarea>

        <div v-if="quickParsed.matches.length" class="quick-chips">
          <span v-for="(m, i) in quickParsed.matches" :key="i" class="quick-chip" :class="m.type">
            {{ m.label }}
            <button class="quick-chip-x" title="不识别这个" @click="removeQuickMatch(m)"><LineIcon name="close" :size="11" /></button>
          </span>
          <span v-if="quickParsed.title" class="quick-title-preview">任务：{{ quickParsed.title }}</span>
        </div>

        <div class="mood-picker">
          <span class="mood-label">什么心情：</span>
          <button
            v-for="m in MOODS"
            :key="m.key"
            :class="{ selected: selectedMood === m.key }"
            :style="selectedMood === m.key ? { background: m.color, color: m.textColor, borderColor: m.textColor } : {}"
            @click="selectedMood = m.key"
          >{{ m.emoji }} {{ m.label }}</button>
        </div>

        <div v-if="settings.dueDate" class="due-picker">
          <span class="mood-label">截止日期（可选）：</span>
          <input type="date" v-model="newTaskDue" />
        </div>

        <div class="form-actions">
          <button class="btn-cancel" @click="showAddForm = false">取消</button>
          <button class="btn-add" @click="addTask" :disabled="!quickParsed.title.trim()">加进去</button>
        </div>
      </div>
    </footer>

    <!-- ===== 任务详情面板（单个任务功能化） ===== -->
    <div v-if="detailTask" class="settings-overlay" @click.self="closeDetail">
      <div class="settings-sheet detail-sheet">
        <div class="settings-header">
          <h2><LineIcon name="edit" :size="18" /> 这件事</h2>
          <button class="sheet-close" @click="closeDetail"><LineIcon name="close" :size="15" /></button>
        </div>

        <!-- 任务名 -->
        <label class="field-label">写的是什么</label>
        <input class="field-input" v-model="detailTask.text" />

        <!-- 心情 -->
        <label class="field-label">现在的心情</label>
        <div class="mood-picker detail-mood">
          <button
            v-for="m in MOODS"
            :key="m.key"
            :class="{ selected: detailTask.mood === m.key }"
            :style="detailTask.mood === m.key ? { background: m.color, color: m.textColor, borderColor: m.textColor } : {}"
            @click="setDraftMood(m.key)"
          >{{ m.emoji }} {{ m.label }}</button>
        </div>

        <!-- 贴纸装扮 -->
        <label class="field-label">给它一个贴纸</label>
        <div class="sticker-row">
          <button
            class="sticker-btn"
            :class="{ active: !detailTask.emoji }"
            @click="detailTask.emoji = ''"
          >原样</button>
          <button
            v-for="st in STICKERS"
            :key="st"
            class="sticker-btn"
            :class="{ active: detailTask.emoji === st }"
            @click="detailTask.emoji = st"
            :title="st"
          >
            <StickerIcon :name="st" :size="22" :lit="detailTask.emoji === st" />
          </button>
        </div>

        <!-- 已装功能：只显示这个任务装了的 -->
        <template v-if="draftModuleVisible('subtasks')">
          <div class="field-label-row">
            <span class="field-label">拆成小步骤</span>
            <button class="module-remove" @click="removeDraftModule('subtasks')">卸下</button>
          </div>
          <div class="tag-row">
            <input
              class="field-input tag-input"
              v-model="draftSubInput"
              placeholder="输入一步，回车添加"
              @keydown.enter.prevent="addDraftSub"
            />
            <button class="mini-add" @click="addDraftSub">+</button>
          </div>
          <div v-if="detailTask.subtasks.length" class="draft-subs">
            <div v-for="s in detailTask.subtasks" :key="s.id" class="draft-sub-row">
              <span class="subtask-check" :class="{ done: s.done }" @click="toggleDraftSub(s.id)"><LineIcon v-if="s.done" name="check" :size="11" /></span>
              <span class="subtask-text" :class="{ done: s.done }">{{ s.text }}</span>
              <button class="draft-sub-x" @click="removeDraftSub(s.id)"><LineIcon name="close" :size="11" /></button>
            </div>
          </div>
        </template>

        <template v-if="draftModuleVisible('deadline')">
          <div class="field-label-row">
            <span class="field-label">截止日期</span>
            <button class="module-remove" @click="removeDraftModule('deadline')">卸下</button>
          </div>
          <label class="field-label field-label-sub">计划开始（可选）</label>
          <input class="field-input" type="date" v-model="draftStart" />
          <p class="settings-hint">到这一天才会出现在今天的卡片里；不填就一直在</p>
          <label class="field-label field-label-sub">截止日期</label>
          <input class="field-input" type="date" v-model="draftDue" />
        </template>

        <template v-if="draftModuleVisible('note')">
          <div class="field-label-row">
            <span class="field-label">备注</span>
            <button class="module-remove" @click="removeDraftModule('note')">卸下</button>
          </div>
          <textarea class="field-textarea" v-model="detailTask.note" rows="2" placeholder="补充点细节，比如在哪做、需要准备什么…"></textarea>
        </template>

        <template v-if="draftModuleVisible('tags')">
          <div class="field-label-row">
            <span class="field-label">标签</span>
            <button class="module-remove" @click="removeDraftModule('tags')">卸下</button>
          </div>
          <div class="tag-row">
            <input
              class="field-input tag-input"
              v-model="draftTagInput"
              placeholder="输入后回车添加，如：高数"
              @keydown.enter.prevent="addDraftTag"
            />
            <button class="mini-add" @click="addDraftTag">+</button>
          </div>
          <div v-if="detailTask.tags.length" class="tag-list">
            <span v-for="tag in detailTask.tags" :key="tag" class="tag-pill">
              #{{ tag }}
              <button class="tag-x" @click="removeDraftTag(tag)"><LineIcon name="close" :size="11" /></button>
            </span>
          </div>
        </template>

        <template v-if="draftModuleVisible('repeat')">
          <div class="field-label-row">
            <span class="field-label">要不要重复</span>
            <button class="module-remove" @click="removeDraftModule('repeat')">卸下</button>
          </div>
          <div class="repeat-row">
            <button
              v-for="r in REPEAT_OPTIONS"
              :key="r.key"
              class="repeat-btn"
              :class="{ active: detailTask.repeat === r.key }"
              @click="selectRepeat(r.key)"
            >{{ r.label }}</button>
          </div>
          <div v-if="detailTask.repeat === 'customWeek'" class="weekday-row">
            <button
              v-for="(d, i) in WEEKDAY_SHORT"
              :key="i"
              class="weekday-btn"
              :class="{ active: (detailTask.repeatWeekdays || []).includes(i) }"
              @click="toggleWeekday(i)"
            >{{ d }}</button>
          </div>
        </template>

        <!-- 添加功能：点开后所有能装的功能图标都在这里 -->
        <div class="feature-add-wrap">
          <button
            v-if="addableDraftModules.length"
            class="feature-add-btn"
            @click="showDetailAdd = !showDetailAdd"
          >
            <span class="slot-plus">+</span> 添加功能
          </button>
          <div v-if="showDetailAdd && addableDraftModules.length" class="feature-add-grid">
            <button
              v-for="m in addableDraftModules"
              :key="m.key"
              class="feature-add-item"
              @click="addDraftFeature(m.key)"
            >
              <LineIcon :name="m.icon" :size="18" />
              <span>{{ m.name }}</span>
            </button>
          </div>
          <p v-if="!addableDraftModules.length" class="settings-hint">这个任务的功能都装上了。</p>
          <p v-else-if="!settings.dueDate" class="settings-hint">总开关关着也可以单独装；只对这件事生效。</p>
        </div>

        <!-- 以后再说 -->
        <label class="field-label">今天先不做？</label>
        <div class="someday-toggle">
          <button
            class="someday-btn"
            :class="{ active: detailTask.someday }"
            @click="detailTask.someday = !detailTask.someday"
          >
            <template v-if="detailTask.someday"><LineIcon name="sun" :size="13" /> 移回今天</template>
            <template v-else><LineIcon name="moon" :size="13" /> 以后再说</template>
          </button>
          <span class="someday-hint">{{ detailTask.someday ? '它现在不在今天的卡片里' : '先放到「以后」，不占今天的位置' }}</span>
        </div>

        <div class="form-actions detail-actions">
          <button class="btn-cancel" @click="closeDetail">取消</button>
          <button class="btn-add" @click="saveDetail">保存 <LineIcon name="check" :size="13" /></button>
        </div>
      </div>
    </div>

    <!-- ===== 徽章墙 ===== -->
    <div v-if="showBadgeWall" class="settings-overlay" @click.self="showBadgeWall = false">
      <div class="settings-sheet">
        <div class="settings-header">
          <h2><LineIcon name="award" :size="18" /> 徽章墙</h2>
          <button class="sheet-close" @click="showBadgeWall = false"><LineIcon name="close" :size="15" /></button>
        </div>
        <p class="settings-hint">已解锁 {{ unlockedAchievements.length }} / {{ ACHIEVEMENTS.length }} 枚徽章</p>
        <div class="badge-grid">
          <div
            v-for="a in ACHIEVEMENTS"
            :key="a.id"
            class="badge-card"
            :class="{ locked: !unlockedAchievements.includes(a.id) }"
          >
            <span class="badge-emoji">{{ a.emoji }}</span>
            <span class="badge-name">{{ a.name }}</span>
            <span class="badge-desc">{{ a.desc }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 数据统计 ===== -->
    <div v-if="showStats" class="settings-overlay" @click.self="showStats = false">
      <div class="settings-sheet stats-sheet">
        <div class="settings-header">
          <h2><LineIcon name="chart" :size="18" /> 数据统计</h2>
          <button class="sheet-close" @click="showStats = false"><LineIcon name="close" :size="15" /></button>
        </div>

        <!-- 本周小结 -->
        <div class="recap-card">
          <div class="recap-head"><span>本周小结</span><span>每周一重新开始</span></div>
          <div class="recap-grid">
            <div class="recap-item"><strong>{{ weeklyRecap.done }}</strong><span>件完成</span></div>
            <div class="recap-item"><strong>{{ formatFocus(weeklyRecap.focused) }}</strong><span>专注</span></div>
            <div class="recap-item"><strong>{{ moodEmoji(weeklyRecap.topMood) || '—' }}</strong><span>最常情绪</span></div>
          </div>
          <p v-if="!weeklyRecap.done" class="recap-empty">这周还没完成记录，从现在开始也算。</p>
        </div>

        <p class="settings-hint">最近 12 周 · 每完成一件事点亮一格</p>
        <svg class="heatmap" viewBox="0 0 195 111" role="img" aria-label="近十二周完成热力图">
          <rect
            v-for="(d, i) in heatmapDays"
            :key="i"
            :x="Math.floor(i / 7) * 16"
            :y="(i % 7) * 15"
            width="13" height="13" rx="3"
            :fill="heatColor(d)"
          />
        </svg>
        <div class="heat-scale">
          <span>少</span>
          <i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i>
          <span>多</span>
        </div>

        <p class="settings-hint stats-sub">本周每日专注时长</p>
        <svg class="week-bars" viewBox="0 0 280 130" role="img" aria-label="本周每日专注时长">
          <g v-for="(sec, i) in weekFocus" :key="i">
            <rect
              :x="i * 40 + 8"
              :y="110 - barHeight(sec)"
              width="24"
              :height="barHeight(sec)"
              rx="6"
              fill="currentColor"
            />
            <text x="i * 40 + 20" y="124" text-anchor="middle" class="bar-label">{{ WEEK_DAYS[i] }}</text>
            <text
              v-if="sec > 0"
              x="i * 40 + 20"
              :y="104 - barHeight(sec)"
              text-anchor="middle"
              class="bar-value"
            >{{ barMinutes(sec) }}</text>
          </g>
        </svg>

        <p class="settings-hint stats-sub">情绪分布 · 累计完成</p>
        <div v-if="stats.total" class="insight-list">
          <div v-for="m in moodChart" :key="m.key" class="insight-row">
            <span class="insight-name"><i class="insight-dot" :style="{ background: m.color }"></i>{{ m.label }}</span>
            <span class="insight-track"><i :style="{ width: (m.count / moodMax * 100) + '%', background: m.color }"></i></span>
            <span class="insight-num">{{ m.count }}</span>
          </div>
        </div>
        <p v-else class="insight-empty">还没有完成记录，完成一件就能看到分布。</p>

        <p class="settings-hint stats-sub">近 4 周完成趋势</p>
        <div class="trend-chart">
          <div v-for="w in last4Weeks" :key="w.label" class="trend-col">
            <span class="trend-num">{{ w.count || '' }}</span>
            <span class="trend-bar" :style="{ height: Math.max(4, w.count / trendMax * 90) + 'px' }"></span>
            <span class="trend-label">{{ w.label }}</span>
          </div>
        </div>
        <p v-if="!stats.total" class="insight-empty">完成记录会在这里慢慢长出来。</p>

        <p class="settings-hint stats-sub">标签占比</p>
        <div v-if="tagShare.length" class="insight-list">
          <div v-for="t in tagShare" :key="t.tag" class="insight-row">
            <span class="insight-name">#{{ t.tag }}</span>
            <span class="insight-track"><i :style="{ width: t.pct + '%' }"></i></span>
            <span class="insight-num">{{ t.pct }}%</span>
          </div>
        </div>
        <p v-else class="insight-empty">完成任务时加个标签，就能看到占比。</p>

        <p class="settings-footer">已累计完成 {{ stats.total }} 件 · 专注 {{ formatFocus(stats.focused) }}<template v-if="settings.pomodoro"> · <LineIcon name="tomato" :size="13" /> 番茄 {{ stats.pomodoros }}</template></p>
      </div>
    </div>

    <!-- ===== 能力中心 ===== -->
    <div v-if="showSettings" class="settings-overlay" @click.self="showSettings = false">
      <div class="settings-sheet">
        <div class="settings-header">
          <h2><LineIcon name="puzzle" :size="17" /> 能力中心</h2>
          <button class="sheet-close" @click="showSettings = false"><LineIcon name="close" :size="15" /></button>
        </div>
        <p class="settings-hint">默认只给你最简单的体验。需要更精细的控制？打开下面的开关，随时可以关掉。</p>

        <div class="theme-label">外观</div>
        <div class="theme-picker">
          <button :class="{ active: settings.theme === 'paper' }" @click="settings.theme = 'paper'">
            <LineIcon name="sun" :size="15" />纸墨
          </button>
          <button :class="{ active: settings.theme === 'night' }" @click="settings.theme = 'night'">
            <LineIcon name="moon" :size="15" />夜间
          </button>
          <button :class="{ active: settings.theme === 'auto' }" @click="settings.theme = 'auto'">
            <LineIcon name="auto" :size="15" />跟随系统
          </button>
        </div>

        <div v-for="cap in CAPABILITIES" :key="cap.key" class="cap-item" :class="{ on: settings[cap.key] }">
          <div class="cap-icon"><LineIcon :name="cap.icon" :size="18" /></div>
          <div class="cap-info">
            <div class="cap-name">{{ cap.name }}</div>
            <div class="cap-desc">{{ cap.desc }}</div>
          </div>
          <button class="cap-switch" :class="{ on: settings[cap.key] }" @click="toggleCapability(cap.key)">
            <span></span>
          </button>
        </div>

        <!-- 番茄时长配置（仅番茄模式开启时显示） -->
        <div v-if="settings.pomodoro" class="pomo-config">
          <div class="pomo-config-title"><LineIcon name="tomato" :size="15" /> 番茄怎么用</div>
          <p class="pomo-config-hint">专注一段、休息一段，每完成一个专注就记 1 个番茄。默认 25 分钟专注 + 5 分钟休息，也可以直接用下面的常用组合。</p>
          <div class="pomo-presets">
            <button
              v-for="p in POMO_PRESETS"
              :key="p.label"
              class="pomo-preset"
              :class="{ active: settings.pomodoroFocus === p.focus && settings.pomodoroBreak === p.rest }"
              @click="applyPomoPreset(p)"
            >{{ p.label }}</button>
          </div>
          <div class="pomo-config-row">
            <label>专注
              <input type="number" min="5" v-model.number="settings.pomodoroFocus" @change="clampPomo('pomodoroFocus', 25)" />
              分
            </label>
            <label>休息
              <input type="number" min="1" v-model.number="settings.pomodoroBreak" @change="clampPomo('pomodoroBreak', 5)" />
              分
            </label>
          </div>
          <p class="pomo-config-hint">时长在下次开始番茄时生效</p>
        </div>

        <div class="data-tools">
          <button class="data-btn" @click="exportData"><LineIcon name="download" :size="15" /> 导出备份</button>
          <button class="data-btn" @click="exportCalendar"><LineIcon name="calendar" :size="15" /> 导出日历</button>
          <button class="data-btn" @click="pickImport('merge')"><LineIcon name="merge" :size="15" /> 合并导入</button>
          <button class="data-btn" @click="pickImport('overwrite')"><LineIcon name="upload" :size="15" /> 覆盖导入</button>
          <button class="data-btn" @click="showStats = true; showSettings = false"><LineIcon name="chart" :size="15" /> 看数据统计</button>
          <input
            ref="importFileEl"
            type="file"
            accept=".json,application/json"
            class="hidden-file"
            @change="handleImportFile"
          />
        </div>

        <!-- 本地版本备份：自动保留最近 7 份，可一键恢复 -->
        <details class="backup-box" @toggle="refreshBackups">
          <summary>
            <span class="summary-title"><LineIcon name="archive" :size="15" /> 本地备份</span>
            <span class="cloud-summary-hint">{{ backupList.length }} / {{ BACKUP_LIMIT }} 份</span>
          </summary>
          <div class="backup-body">
            <p class="settings-hint">改动后自动保留最近 7 份快照，只存在本机。恢复会覆盖当前任务与徽章。</p>
            <p v-if="!backupList.length" class="settings-hint">还没有快照，增加或修改任务后会自动生成。</p>
            <div v-for="b in backupList" :key="b.ts" class="backup-row">
              <span class="backup-time">{{ formatBackupTime(b.ts) }}</span>
              <span class="backup-count">{{ (b.tasks || []).length }} 件</span>
              <button class="data-btn backup-restore" @click="restoreBackup(b)">恢复</button>
            </div>
          </div>
        </details>

        <!-- 云同步：默认收起，避免能力中心变成表单堆 -->
        <details class="cloud-box">
          <summary>
            <span class="summary-title"><LineIcon name="cloud" :size="15" /> 云同步</span>
            <span class="cloud-summary-hint">{{ cloudLastSyncText ? '上次 ' + cloudLastSyncText : 'WebDAV' }}</span>
          </summary>
          <div class="cloud-body">
            <p class="settings-hint">备份到你自己的 WebDAV 云盘（如坚果云）。密码只做本地混淆后存储，不会写进仓库。</p>
            <input class="field-input cloud-input" v-model="cloud.url" placeholder="服务器地址，如 https://dav.jianguoyun.com/dav/" />
            <div class="cloud-row">
              <input class="field-input" v-model="cloud.user" placeholder="账号" autocomplete="username" />
              <input class="field-input" v-model="cloud.pass" type="password" placeholder="密码 / 应用密码" autocomplete="current-password" />
            </div>
            <label class="cloud-auto">
              <input type="checkbox" v-model="cloud.auto" />
              <span>改动后自动上传（2 秒防抖）</span>
            </label>
            <div class="cloud-actions">
              <button class="data-btn" :disabled="cloudBusy" @click="saveCloudConfig">保存配置</button>
              <button class="data-btn" :disabled="cloudBusy" @click="uploadCloud(false)">⬆️ 上传</button>
              <button class="data-btn" :disabled="cloudBusy" @click="downloadCloud('merge')">🔀 合并下载</button>
              <button class="data-btn" :disabled="cloudBusy" @click="downloadCloud('overwrite')">⬇️ 覆盖下载</button>
            </div>
            <p v-if="cloudStatus.text" class="cloud-status" :class="cloudStatus.type">{{ cloudStatus.text }}</p>
            <p v-if="cloudLastSyncText" class="cloud-last">上次同步：{{ cloudLastSyncText }}</p>
            <p class="settings-hint">服务器需要允许跨域（CORS）；坚果云请使用「应用密码」。</p>
          </div>
        </details>

        <div class="settings-extra">
          <button class="data-btn" @click="replayOnboarding">🎓 重新看引导</button>
        </div>

        <p class="settings-footer">💡 简单是默认，精细是选择。全部关闭 = 回到极简模式。<br>点卡片上的 ✏️ 可以给单件事加贴纸、备注、标签和小步骤。<br>⌨️ 快捷键：空格 完成 · ←/→ 翻卡 · N 新建 · Esc 关闭</p>
      </div>
    </div>

    <!-- ===== 关闭「截止日期」：询问哪些任务保留 ===== -->
    <div v-if="dueKeepPrompt" class="settings-overlay" @click.self="cancelDueKeepOff">
      <div class="settings-sheet due-keep-sheet">
        <div class="settings-header">
          <h2><LineIcon name="calendar" :size="17" /> 关闭「截止日期」</h2>
          <button class="sheet-close" @click="cancelDueKeepOff"><LineIcon name="close" :size="15" /></button>
        </div>
        <p class="settings-hint">这些任务已经在用截止日。勾选要保留的，其余任务会隐藏截止日（数据不会删除，重新打开总开关还会回来）。</p>
        <label v-for="t in dueKeepPrompt" :key="t.id" class="due-keep-row">
          <input type="checkbox" :value="t.id" v-model="dueKeepSelected" />
          <span class="due-keep-text">{{ t.text }}</span>
          <span v-if="t.dueDate" class="due-keep-date">{{ formatDue(t.dueDate) }}</span>
        </label>
        <div class="form-actions">
          <button class="btn-cancel" @click="cancelDueKeepOff">取消</button>
          <button class="btn-add" @click="confirmDueKeepOff">确认关闭</button>
        </div>
      </div>
    </div>

    <!-- ===== 完成奖励动画 + 夸奖语 ===== -->
    <div v-if="showCelebration" class="celebration-overlay">
      <span
        v-for="e in floatingEmojis"
        :key="e.id"
        class="floating-emoji"
        :style="{ left: e.x + '%', top: e.y + '%', animationDelay: e.delay + 's' }"
      >{{ e.emoji }}</span>
      <div v-if="praiseText" class="praise-text">{{ praiseText }}</div>
    </div>

    <!-- 首次引导 -->
    <Onboarding :visible="onboardingVisible" @done="finishOnboarding" />

    <!-- 成就解锁弹窗 -->
    <div v-if="showAchievement" class="achievement-popup">
      <div class="achievement-inner">
        <span class="achievement-emoji">{{ showAchievement.emoji }}</span>
        <p class="achievement-title">🎉 成就解锁！</p>
        <h3>{{ showAchievement.name }}</h3>
        <p class="achievement-desc">{{ showAchievement.desc }}</p>
      </div>
    </div>

    <!-- 撤销提示条 -->
    <div v-if="toast" class="undo-toast">
      <span>{{ toast.text }}</span>
      <button v-if="toast.undo" @click="undoLast">撤销</button>
    </div>
  </div>
</template>
