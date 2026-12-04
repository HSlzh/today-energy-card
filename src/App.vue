<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import BrandLogo from './components/BrandLogo.vue'
import Mascot from './components/Mascot2D.vue'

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
  { id: 'nightowl', name: '夜猫子',     desc: '晚上 23 点后完成一件事',    emoji: '🌙', check: (s) => s.nightOwl },
  { id: 'weekend',  name: '周末战士',   desc: '周六或周日完成一件事',      emoji: '🎈', check: (s) => s.weekendWarrior },
  { id: 'listmaster',name: '清单控',    desc: '完成一件带子任务的任务',    emoji: '📋', check: (s) => s.subtaskMaster },
]

// ===== 可选的精细化能力（插件式，默认全部关闭） =====
const CAPABILITIES = [
  { key: 'timer',       emoji: '⏱', name: '专注计时', desc: '给每件事计时，记录真实投入时长' },
  { key: 'sortControl', emoji: '🔀', name: '排序调控', desc: '自己决定卡片顺序，或按紧急度自动排' },
  { key: 'dueDate',     emoji: '📅', name: '截止日期', desc: '给任务设 DDL，快到期自动置顶提醒' },
  { key: 'stats',       emoji: '📊', name: '数据统计', desc: '看今日/本周完成数与总专注时长' },
  { key: 'mischief',    emoji: '😈', name: '小幽的恶作剧', desc: '偶尔抢走「先放放」，让你多想一秒' },
]

const DEFAULT_SETTINGS = { timer: false, sortControl: false, dueDate: false, stats: false, mischief: true }

// ===== 排序模式 =====
const SORT_MODES = [
  { key: 'mood',   label: '情绪优先', emoji: '🎭' },
  { key: 'newest', label: '最新优先', emoji: '🆕' },
  { key: 'due',    label: '最急优先', emoji: '⏰' },
  { key: 'manual', label: '手动排序', emoji: '🔀' },
]

// ===== 贴纸池（给单个任务装扮） =====
const STICKERS = ['🍀','⭐','🌙','☀️','🍜','📚','💡','🎧','🧠','🔥','🌸','🐱','🐟','☕','🎮','🏃','💻','📝','🍰','🌊']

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
  { key: 'none',   label: '不重复' },
  { key: 'daily',  label: '每天' },
  { key: 'weekly', label: '每周' },
]

// ===== 响应式数据 =====
const tasks = ref([])
const newTaskText = ref('')
const newTaskDue = ref('')
const selectedMood = ref('easy')
const showAddForm = ref(false)
const filter = ref('all')
const viewMode = ref('card')
const cardIndex = ref(0)
const showCelebration = ref(false)
const floatingEmojis = ref([])
const praiseText = ref('')
const showAchievement = ref(null)
const unlockedAchievements = ref([])

// ===== 品牌启动页 + 吉祥物互动 =====
const showSplash = ref(true)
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

  // 1. 她伸手（切到挥手图 + 跳一下）
  mascotHappy.value = true
  showTimers.push(setTimeout(() => { mascotHappy.value = false }, 900))
  // 2. 标题整排抖一下
  titleShake.value = true
  showTimers.push(setTimeout(() => { titleShake.value = false }, 620))
  // 3. 「今」字被戳掉
  showTimers.push(setTimeout(() => { titleDropped.value = true }, 340))
  showTimers.push(setTimeout(() => { mascotBubble.value = '啊…把字戳掉了' }, 420))
  // 4. 慌忙按回去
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

// 排序
const sortMode = ref('mood')

// 专注计时
const timerTaskId = ref(null)
const timerRunning = ref(false)
const timerSeconds = ref(0)
let timerInterval = null

// 任务详情面板（单个任务的功能化）
const detailTask = ref(null)      // 编辑中的任务副本
const draftTagInput = ref('')
const draftSubInput = ref('')
const draftDue = ref('')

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

const STORAGE_KEY = 'today-energy-card-tasks'
const ACH_KEY = 'today-energy-card-achievements'
const SETTINGS_KEY = 'today-energy-card-settings'
const VERSION_KEY = 'today-energy-card-version'
const DATA_VERSION = 2

// 旧数据迁移：补齐缺失字段，保证老数据也能正常用
const migrateTask = (t) => ({
  id: t.id ?? Date.now() + Math.random(),
  text: String(t.text || ''),
  mood: MOODS.some(m => m.key === t.mood) ? t.mood : 'easy',
  moodEmoji: t.moodEmoji || '😌',
  moodLabel: t.moodLabel || '摸鱼也能做',
  completed: !!t.completed,
  createdAt: t.createdAt || Date.now(),
  completedAt: t.completedAt || null,
  dueDate: t.dueDate || null,
  focusSeconds: t.focusSeconds || 0,
  note: t.note || '',
  tags: Array.isArray(t.tags) ? t.tags : [],
  emoji: t.emoji || '',
  subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
  repeat: t.repeat || 'none',
})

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
const loadAchievements = () => {
  try {
    const raw = localStorage.getItem(ACH_KEY)
    if (raw) unlockedAchievements.value = JSON.parse(raw)
  } catch (e) {}
}
const saveAchievements = () => {
  try { localStorage.setItem(ACH_KEY, JSON.stringify(unlockedAchievements.value)) } catch (e) {}
}
const loadSettings = () => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) settings.value = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch (e) {}
}
const saveSettings = () => {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings.value)) } catch (e) {}
}

watch(tasks, saveTasks, { deep: true })
watch(unlockedAchievements, saveAchievements, { deep: true })
watch(settings, saveSettings, { deep: true })

onMounted(() => {
  loadTasks()
  loadAchievements()
  loadSettings()
  checkAchievements()
  // 品牌启动页：停留约 1.9 秒后淡出
  setTimeout(() => { showSplash.value = false }, 1900)
  nextTick(syncGuard)
  window.addEventListener('resize', syncGuard)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('beforeunload', flushTimer)
  window.addEventListener('pagehide', flushTimer)
})

onUnmounted(() => {
  if (timerInterval) clearInterval(timerInterval)
  if (mascotTimer) clearTimeout(mascotTimer)
  if (toastTimer) clearTimeout(toastTimer)
  stopMischiefCountdown()
  window.removeEventListener('resize', syncGuard)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('beforeunload', flushTimer)
  window.removeEventListener('pagehide', flushTimer)
})

// ===== 计算属性 =====
const moodWeight = (t) => MOODS.find(m => m.key === t.mood)?.weight || 99

const activeTasks = computed(() => {
  const list = tasks.value.filter(t => !t.completed)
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

const filteredTasks = computed(() => {
  switch (filter.value) {
    case 'active':    return tasks.value.filter(t => !t.completed)
    case 'completed': return tasks.value.filter(t => t.completed)
    default:          return tasks.value
  }
})

const currentCard = computed(() => activeTasks.value[cardIndex.value] || null)
const currentSort = computed(() => SORT_MODES.find(s => s.key === sortMode.value) || SORT_MODES[0])

const isToday = (ts) => {
  if (!ts) return false
  const d = new Date(ts), n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
}

const weekStartTs = () => {
  const n = new Date()
  const day = (n.getDay() + 6) % 7
  return new Date(n.getFullYear(), n.getMonth(), n.getDate() - day).getTime()
}

const stats = computed(() => {
  const completedList = tasks.value.filter(t => t.completed)
  const done = completedList.length
  const todayDone = completedList.filter(t => isToday(t.completedAt)).length
  const ws = weekStartTs()
  const weekDone = completedList.filter(t => t.completedAt && t.completedAt >= ws).length
  const focused = tasks.value.reduce((s, t) => s + (t.focusSeconds || 0), 0)

  const completedDays = new Set()
  completedList.filter(t => t.completedAt).forEach(t => {
    const d = new Date(t.completedAt)
    completedDays.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`)
  })
  let streak = 0
  const today = new Date()
  for (let i = 0; i < 365; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    if (completedDays.has(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`)) streak++
    else if (i > 0) break
  }

  // 趣味成就的判定依据
  const earlyBird = completedList.some(t => t.completedAt && new Date(t.completedAt).getHours() < 8)
  const nightOwl = completedList.some(t => t.completedAt && new Date(t.completedAt).getHours() >= 23)
  const weekendWarrior = completedList.some(t => {
    if (!t.completedAt) return false
    const d = new Date(t.completedAt).getDay()
    return d === 0 || d === 6
  })
  const subtaskMaster = completedList.some(t => (t.subtasks || []).length > 0)

  return {
    total: done, done, todayDone, weekDone, focused, streak,
    earlyBird, nightOwl, weekendWarrior, subtaskMaster,
    remaining: activeTasks.value.length,
  }
})

// 每日一句
const dailyQuote = computed(() => {
  const d = new Date()
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
  return DAILY_QUOTES[seed % DAILY_QUOTES.length]
})

// ===== 格式化 =====
const formatFocus = (sec) => {
  if (!sec) return '0'
  if (sec < 60) return `${sec}秒`
  const m = Math.floor(sec / 60)
  if (m < 60) return `${m}分钟`
  const h = Math.floor(m / 60)
  return `${h}小时${m % 60}分`
}
const formatClock = (sec) => {
  const m = Math.floor(sec / 60).toString().padStart(2, '0')
  const s = (sec % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}
const dueDiffDays = (ts) => {
  const now = new Date()
  const due = new Date(ts)
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const due0 = new Date(due.getFullYear(), due.getMonth(), due.getDate())
  return Math.round((due0 - today0) / 86400000)
}
const formatDue = (ts) => {
  if (!ts) return ''
  const diff = dueDiffDays(ts)
  if (diff < 0) return `已过期 ${-diff} 天`
  if (diff === 0) return '今天到期'
  if (diff === 1) return '明天到期'
  return `还剩 ${diff} 天`
}
const dueClass = (ts) => {
  if (!ts) return ''
  const diff = dueDiffDays(ts)
  if (diff < 0) return 'due-over'
  if (diff <= 1) return 'due-soon'
  return 'due-normal'
}
const repeatLabel = (key) => {
  const r = REPEAT_OPTIONS.find(x => x.key === key)
  return r && key !== 'none' ? r.label : ''
}
const subtaskDone = (t) => (t.subtasks || []).filter(s => s.done).length
const subtaskPct = (t) => {
  const list = t.subtasks || []
  if (!list.length) return 0
  return Math.round(subtaskDone(t) / list.length * 100)
}

// ===== 能力开关 =====
const toggleCapability = (key) => {
  settings.value[key] = !settings.value[key]
  if (key === 'timer' && !settings.value.timer) stopTimer(true)
  if (key === 'sortControl' && !settings.value.sortControl) sortMode.value = 'mood'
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
const startTimer = (id) => {
  if (timerTaskId.value !== null && timerTaskId.value !== id) stopTimer(true)
  timerTaskId.value = id
  timerSeconds.value = 0
  timerRunning.value = true
  if (timerInterval) clearInterval(timerInterval)
  timerInterval = setInterval(() => {
    if (timerRunning.value) timerSeconds.value++
  }, 1000)
}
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
  const text = newTaskText.value.trim()
  if (!text) return
  const mood = MOODS.find(m => m.key === selectedMood.value)
  tasks.value.unshift({
    id: Date.now(), text,
    mood: selectedMood.value, moodEmoji: mood.emoji, moodLabel: mood.label,
    completed: false, createdAt: Date.now(), completedAt: null,
    dueDate: settings.value.dueDate && newTaskDue.value
      ? new Date(newTaskDue.value + 'T23:59:59').getTime() : null,
    focusSeconds: 0,
    // 任务级功能化的字段（默认空，向后兼容）
    note: '', tags: [], emoji: '', subtasks: [], repeat: 'none',
  })
  newTaskText.value = ''
  newTaskDue.value = ''
  selectedMood.value = 'easy'
  showAddForm.value = false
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
    if (timerTaskId.value === id) stopTimer(true)
    celebrate(auto ? 'subtask' : 'normal')
    // 重复任务：完成后自动生成下一次
    if (task.repeat && task.repeat !== 'none') createNextRepeat(task)
    checkAchievements()
    nextCard()
    if (detailTask.value && detailTask.value.id === id) closeDetail()
    showToast('完成了一件', () => {
      tasks.value = snapshot
      cardIndex.value = prevIndex
    })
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

const getMoodStyle = (moodKey) => {
  const m = MOODS.find(x => x.key === moodKey)
  return m ? { background: m.color, color: m.textColor } : {}
}

// ===== 重复任务：生成下一次 =====
const createNextRepeat = (task) => {
  const base = task.dueDate || Date.now()
  const next = new Date(base)
  if (task.repeat === 'daily') next.setDate(next.getDate() + 1)
  else if (task.repeat === 'weekly') next.setDate(next.getDate() + 7)
  const copy = JSON.parse(JSON.stringify(task))
  copy.id = Date.now() + Math.random()
  copy.completed = false
  copy.completedAt = null
  copy.createdAt = Date.now()
  copy.dueDate = task.dueDate ? next.getTime() : null
  copy.focusSeconds = 0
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

// ===== 任务详情面板 =====
const tsToDateInput = (ts) => {
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const openDetail = (task) => {
  detailTask.value = JSON.parse(JSON.stringify({
    ...task,
    note: task.note || '',
    tags: [...(task.tags || [])],
    emoji: task.emoji || '',
    subtasks: (task.subtasks || []).map(s => ({ ...s })),
    repeat: task.repeat || 'none',
  }))
  draftTagInput.value = ''
  draftSubInput.value = ''
  draftDue.value = tsToDateInput(task.dueDate)
}
const closeDetail = () => {
  detailTask.value = null
  draftTagInput.value = ''
  draftSubInput.value = ''
  draftDue.value = ''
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
  draftTagInput.value = ''
}
const removeDraftTag = (tag) => {
  if (!detailTask.value) return
  detailTask.value.tags = detailTask.value.tags.filter(t => t !== tag)
}
const addDraftSub = () => {
  const v = draftSubInput.value.trim()
  if (!v || !detailTask.value) return
  detailTask.value.subtasks.push({ id: Date.now() + Math.random(), text: v, done: false })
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
      dueDate: draftDue.value ? new Date(draftDue.value + 'T23:59:59').getTime() : null,
    })
  }
  closeDetail()
}

// ===== 单卡片切换 =====
const prevCard = () => { if (cardIndex.value > 0) cardIndex.value-- }
const nextCard = () => {
  if (cardIndex.value < activeTasks.value.length - 1) cardIndex.value++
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
  const list = activeTasks.value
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
const exportData = () => {
  const payload = {
    version: DATA_VERSION,
    exportedAt: Date.now(),
    tasks: tasks.value,
    achievements: unlockedAchievements.value,
    settings: settings.value,
  }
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
        if (Array.isArray(data.achievements)) unlockedAchievements.value = data.achievements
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

// ===== 数据统计：近 12 周热力图 + 本周每日专注 =====
const WEEK_DAYS = ['一', '二', '三', '四', '五', '六', '日']
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

const heatmapDays = computed(() => {
  const counts = {}
  tasks.value.forEach(t => {
    if (t.completed && t.completedAt) {
      const k = dayKey(new Date(t.completedAt))
      counts[k] = (counts[k] || 0) + 1
    }
  })
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const start = new Date(today)
  start.setDate(start.getDate() - 83)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  const days = []
  for (let i = 0; i < 84; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    days.push({ date: d, count: counts[dayKey(d)] || 0, future: d > today })
  }
  return days
})

const heatColor = (d) => {
  if (d.future) return 'transparent'
  if (d.count >= 3) return '#ff8fa3'
  if (d.count === 2) return '#ffb3c1'
  if (d.count === 1) return '#ffd6de'
  return '#f4ece8'
}

const weekFocus = computed(() => {
  const ws = weekStartTs()
  const arr = Array.from({ length: 7 }, () => 0)
  tasks.value.forEach(t => {
    if (!t.completedAt || !t.focusSeconds || t.completedAt < ws) return
    arr[(new Date(t.completedAt).getDay() + 6) % 7] += t.focusSeconds
  })
  return arr
})

const maxWeekFocus = computed(() => Math.max(60, ...weekFocus.value))
const barHeight = (sec) => Math.round((sec / maxWeekFocus.value) * 90)
const barMinutes = (sec) => `${Math.max(1, Math.round(sec / 60))}分`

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
  <div class="app">
    <!-- 品牌启动页 -->
    <Transition name="splash">
      <div v-if="showSplash" class="splash">
        <BrandLogo :size="104" class="splash-logo" />
        <h1 class="splash-title">计划通</h1>
        <p class="splash-slogan">计划通了，事儿就顺了</p>
      </div>
    </Transition>

    <!-- 顶部 -->
    <header class="header">
      <div class="header-top">
        <div class="brand">
          <BrandLogo :size="30" />
          <h1>计划通</h1>
        </div>
        <div class="header-right">
          <div class="mode-switch">
            <button :class="{ active: viewMode === 'card' }" @click="viewMode = 'card'; cardIndex = 0">卡片</button>
            <button :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'">列表</button>
          </div>
          <button class="gear-btn" @click="showStats = true" title="数据统计">📊</button>
          <button class="gear-btn" @click="showBadgeWall = true" title="徽章墙">🏅</button>
          <button class="gear-btn" @click="showSettings = true" title="能力中心">⚙️</button>
        </div>
      </div>
      <p class="subtitle daily-quote">「{{ dailyQuote }}」</p>
    </header>

    <!-- 数据统计面板 -->
    <div v-if="settings.stats" class="stats-panel">
      <div class="stat-item"><span class="stat-num">{{ stats.todayDone }}</span><span class="stat-label">今日完成</span></div>
      <div class="stat-item"><span class="stat-num">{{ stats.weekDone }}</span><span class="stat-label">本周完成</span></div>
      <div class="stat-item"><span class="stat-num">{{ formatFocus(stats.focused) }}</span><span class="stat-label">总专注</span></div>
      <div class="stat-item"><span class="stat-num">{{ stats.streak }}</span><span class="stat-label">连续天数</span></div>
    </div>

    <!-- ===== 单卡片模式 ===== -->
    <main class="main card-mode" v-if="viewMode === 'card'">
      <template v-if="currentCard">
        <div class="card-nav">
          <button class="nav-btn" :disabled="cardIndex === 0" @click="prevCard">←</button>
          <span class="card-progress">{{ cardIndex + 1 }}/{{ activeTasks.length }}</span>
          <button class="nav-btn" :disabled="cardIndex >= activeTasks.length - 1" @click="nextCard">→</button>
          <button v-if="settings.sortControl" class="sort-btn" @click="cycleSortMode">
            {{ currentSort.emoji }} {{ currentSort.label }}
          </button>
        </div>

        <div class="energy-card" data-seat :style="getMoodStyle(currentCard.mood)">
          <!-- 编辑按钮 -->
          <button class="card-edit" @click="openDetail(currentCard)" title="给这件事加点东西">✏️</button>

          <div class="card-mood-emoji">{{ currentCard.emoji || currentCard.moodEmoji }}</div>
          <p class="card-text">{{ currentCard.text }}</p>

          <div class="card-badges">
            <span class="card-mood-label">{{ currentCard.moodLabel }}</span>
            <span v-if="currentCard.repeat && currentCard.repeat !== 'none'" class="card-repeat">🔁 {{ repeatLabel(currentCard.repeat) }}</span>
          </div>

          <!-- 备注 -->
          <p v-if="currentCard.note" class="card-note">{{ currentCard.note }}</p>

          <!-- 标签 -->
          <div v-if="currentCard.tags && currentCard.tags.length" class="card-tags">
            <span v-for="tag in currentCard.tags" :key="tag" class="card-tag">#{{ tag }}</span>
          </div>

          <!-- 子任务清单 + 进度环 -->
          <div v-if="currentCard.subtasks && currentCard.subtasks.length" class="subtask-box">
            <div class="subtask-head">
              <span class="subtask-title">小步骤 {{ subtaskDone(currentCard) }}/{{ currentCard.subtasks.length }}</span>
              <svg class="progress-ring" viewBox="0 0 36 36">
                <circle class="ring-bg" cx="18" cy="18" r="15.9155" pathLength="100" />
                <circle
                  class="ring-fg" cx="18" cy="18" r="15.9155" pathLength="100"
                  :style="{ strokeDasharray: subtaskPct(currentCard) + ' 100' }"
                />
              </svg>
            </div>
            <div
              v-for="s in currentCard.subtasks"
              :key="s.id"
              class="subtask-row"
              @click="toggleSubtask(currentCard.id, s.id)"
            >
              <span class="subtask-check" :class="{ done: s.done }">{{ s.done ? '✓' : '' }}</span>
              <span class="subtask-text" :class="{ done: s.done }">{{ s.text }}</span>
            </div>
          </div>

          <!-- 截止日期 -->
          <div v-if="settings.dueDate && currentCard.dueDate" class="card-due" :class="dueClass(currentCard.dueDate)">
            📅 {{ formatDue(currentCard.dueDate) }}
          </div>

          <!-- 累计专注 -->
          <div v-if="settings.timer && currentCard.focusSeconds" class="card-focus-total">
            ⏱ 已专注 {{ formatFocus(currentCard.focusSeconds) }}
          </div>
        </div>

        <!-- 计时器 -->
        <div v-if="settings.timer" class="timer-box">
          <template v-if="timerTaskId === currentCard.id">
            <span class="timer-clock" :class="{ running: timerRunning }">{{ formatClock(timerSeconds) }}</span>
            <button class="timer-btn" @click="toggleTimerRunning">{{ timerRunning ? '⏸ 暂停' : '▶ 继续' }}</button>
            <button class="timer-btn stop" @click="stopTimer(true)">⏹ 结束</button>
          </template>
          <button v-else class="btn-timer" @click="startTimer(currentCard.id)">⏱ 开始专注</button>
        </div>

        <div class="card-actions">
          <div v-if="settings.sortControl && sortMode === 'manual'" class="manual-order">
            <button @click="moveTask(currentCard.id, -1)" :disabled="cardIndex === 0">↑</button>
            <button @click="moveTask(currentCard.id, 1)" :disabled="cardIndex >= activeTasks.length - 1">↓</button>
          </div>
          <button ref="completeBtnEl" class="btn-complete" data-seat @click="completeTask(currentCard.id)">✅ 搞定了</button>
          <button ref="skipBtnEl" class="btn-skip" data-seat :disabled="skipFlying" @click="onSkipClick">
            先放放<span v-if="skipFlying" class="skip-penalty">+5:00 😈</span>
          </button>
        </div>
      </template>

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
    <main class="main list-mode" v-else>
      <div class="stats-bar" v-if="tasks.length > 0">
        <span>今日 <strong>{{ stats.todayDone }}</strong>/{{ tasks.length }}</span>
        <div class="filter-tabs">
          <button
            v-for="f in [{k:'all', t:'全部'},{k:'active', t:'进行中'},{k:'completed', t:'完成'}]"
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
          <span v-if="task.completed">✅</span>
          <span v-else class="circle"></span>
        </div>

        <div class="task-body" @click="openDetail(task)">
          <p class="task-text">
            <span v-if="task.emoji" class="task-emoji">{{ task.emoji }}</span>
            {{ task.text }}
          </p>
          <div class="task-meta">
            <span class="task-mood" :style="getMoodStyle(task.mood)">{{ task.moodEmoji }} {{ task.moodLabel }}</span>
            <span v-if="task.subtasks && task.subtasks.length" class="task-chip">📋 {{ subtaskDone(task) }}/{{ task.subtasks.length }}</span>
            <span v-if="task.tags && task.tags.length" class="task-chip">#{{ task.tags.join(' #') }}</span>
            <span v-if="task.repeat && task.repeat !== 'none'" class="task-chip">🔁 {{ repeatLabel(task.repeat) }}</span>
            <span v-if="settings.dueDate && task.dueDate" class="task-due" :class="dueClass(task.dueDate)">📅 {{ formatDue(task.dueDate) }}</span>
            <span v-if="settings.timer && task.focusSeconds" class="task-focus">⏱ {{ formatFocus(task.focusSeconds) }}</span>
          </div>
        </div>

        <button class="task-delete" @click="deleteTask(task.id)">✕</button>
      </div>

      <div v-if="filteredTasks.length === 0" class="placeholder" data-seat>
        <span class="emoji">🌱</span>
        <h2>暂无任务</h2>
        <p>切换筛选或加一件事</p>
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

    <!-- 连续天数徽章 -->
    <div v-if="stats.streak >= 2" class="streak-badge">🔥 连续 {{ stats.streak }} 天</div>

    <!-- 添加按钮 / 添加表单 -->
    <footer class="footer">
      <div v-if="!showAddForm" class="fab" data-seat @click="showAddForm = true">
        <span class="plus">+</span>
        <span class="fab-text">加一件事</span>
      </div>

      <div v-else class="add-form">
        <textarea
          v-model="newTaskText"
          placeholder="今天想做什么？"
          rows="2"
          @keydown.enter.prevent="addTask"
          autofocus
        ></textarea>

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
          <button class="btn-add" @click="addTask" :disabled="!newTaskText.trim()">加进去 ✨</button>
        </div>
      </div>
    </footer>

    <!-- ===== 任务详情面板（单个任务功能化） ===== -->
    <div v-if="detailTask" class="settings-overlay" @click.self="closeDetail">
      <div class="settings-sheet detail-sheet">
        <div class="settings-header">
          <h2>✏️ 这件事</h2>
          <button class="sheet-close" @click="closeDetail">✕</button>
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
          >{{ st }}</button>
        </div>

        <!-- 备注 -->
        <label class="field-label">备注</label>
        <textarea class="field-textarea" v-model="detailTask.note" rows="2" placeholder="补充点细节，比如在哪做、需要准备什么…"></textarea>

        <!-- 标签 -->
        <label class="field-label">标签</label>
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
            <button class="tag-x" @click="removeDraftTag(tag)">✕</button>
          </span>
        </div>

        <!-- 子任务 -->
        <label class="field-label">拆成小步骤</label>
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
            <span class="subtask-check" :class="{ done: s.done }" @click="toggleDraftSub(s.id)">{{ s.done ? '✓' : '' }}</span>
            <span class="subtask-text" :class="{ done: s.done }">{{ s.text }}</span>
            <button class="draft-sub-x" @click="removeDraftSub(s.id)">✕</button>
          </div>
        </div>

        <!-- 截止日期 -->
        <template v-if="settings.dueDate">
          <label class="field-label">截止日期</label>
          <input class="field-input" type="date" v-model="draftDue" />
        </template>

        <!-- 重复 -->
        <label class="field-label">要不要重复</label>
        <div class="repeat-row">
          <button
            v-for="r in REPEAT_OPTIONS"
            :key="r.key"
            class="repeat-btn"
            :class="{ active: detailTask.repeat === r.key }"
            @click="detailTask.repeat = r.key"
          >{{ r.label }}</button>
        </div>

        <div class="form-actions detail-actions">
          <button class="btn-cancel" @click="closeDetail">取消</button>
          <button class="btn-add" @click="saveDetail">保存 ✓</button>
        </div>
      </div>
    </div>

    <!-- ===== 徽章墙 ===== -->
    <div v-if="showBadgeWall" class="settings-overlay" @click.self="showBadgeWall = false">
      <div class="settings-sheet">
        <div class="settings-header">
          <h2>🏅 徽章墙</h2>
          <button class="sheet-close" @click="showBadgeWall = false">✕</button>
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
          <h2>📊 数据统计</h2>
          <button class="sheet-close" @click="showStats = false">✕</button>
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
              fill="#ff8fa3"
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

        <p class="settings-footer">已累计完成 {{ stats.total }} 件 · 专注 {{ formatFocus(stats.focused) }}</p>
      </div>
    </div>

    <!-- ===== 能力中心 ===== -->
    <div v-if="showSettings" class="settings-overlay" @click.self="showSettings = false">
      <div class="settings-sheet">
        <div class="settings-header">
          <h2>🧩 能力中心</h2>
          <button class="sheet-close" @click="showSettings = false">✕</button>
        </div>
        <p class="settings-hint">默认只给你最简单的体验。需要更精细的控制？打开下面的开关，随时可以关掉。</p>

        <div v-for="cap in CAPABILITIES" :key="cap.key" class="cap-item" :class="{ on: settings[cap.key] }">
          <div class="cap-icon">{{ cap.emoji }}</div>
          <div class="cap-info">
            <div class="cap-name">{{ cap.name }}</div>
            <div class="cap-desc">{{ cap.desc }}</div>
          </div>
          <button class="cap-switch" :class="{ on: settings[cap.key] }" @click="toggleCapability(cap.key)">
            <span></span>
          </button>
        </div>

        <div class="data-tools">
          <button class="data-btn" @click="exportData">⬇️ 导出备份</button>
          <button class="data-btn" @click="pickImport('merge')">🔀 合并导入</button>
          <button class="data-btn" @click="pickImport('overwrite')">⬆️ 覆盖导入</button>
          <button class="data-btn" @click="showStats = true; showSettings = false">📊 看数据统计</button>
          <input
            ref="importFileEl"
            type="file"
            accept=".json,application/json"
            class="hidden-file"
            @change="handleImportFile"
          />
        </div>

        <p class="settings-footer">💡 简单是默认，精细是选择。全部关闭 = 回到极简模式。<br>点卡片上的 ✏️ 可以给单件事加贴纸、备注、标签和小步骤。<br>⌨️ 快捷键：空格 完成 · ←/→ 翻卡 · N 新建 · Esc 关闭</p>
      </div>
    </div>

    <!-- 完成奖励动画 + 夸奖语 -->
    <div v-if="showCelebration" class="celebration-overlay">
      <span
        v-for="e in floatingEmojis"
        :key="e.id"
        class="floating-emoji"
        :style="{ left: e.x + '%', top: e.y + '%', animationDelay: e.delay + 's' }"
      >{{ e.emoji }}</span>
      <div v-if="praiseText" class="praise-text">{{ praiseText }}</div>
    </div>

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
