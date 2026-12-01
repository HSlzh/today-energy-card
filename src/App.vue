<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue'

// ===== 情绪标签定义（含排序权重：决定单卡片显示的优先级） =====
const MOODS = [
  { key: 'urgent',  emoji: '🔥', label: 'deadline冲', weight: 1, color: '#ffb3b3', textColor: '#c0392b' },
  { key: 'medium',  emoji: '💪', label: '有点难',     weight: 2, color: '#ffd8a8', textColor: '#b5651d' },
  { key: 'excited', emoji: '✨', label: '期待ing',    weight: 3, color: '#ffeaa7', textColor: '#b7950b' },
  { key: 'easy',    emoji: '😌', label: '摸鱼也能做', weight: 4, color: '#a8d8ea', textColor: '#2c6e8f' },
  { key: 'chill',   emoji: '🛌', label: '摆烂也ok',   weight: 5, color: '#d4c5e0', textColor: '#5b3a70' },
]

// ===== 成就定义 =====
const ACHIEVEMENTS = [
  { id: 'first',   name: '开冲！',   desc: '完成第一件事',          emoji: '🎉', check: (s) => s.total >= 1 },
  { id: 'triple',  name: '三连击',   desc: '完成 3 件事',           emoji: '🏅', check: (s) => s.total >= 3 },
  { id: 'ten',     name: '能量王',   desc: '累计完成 10 件',        emoji: '🏆', check: (s) => s.total >= 10 },
  { id: 'streak3', name: '三天连轴', desc: '连续 3 天有完成记录',   emoji: '🔥', check: (s) => s.streak >= 3 },
]

// ===== 响应式数据 =====
const tasks = ref([])
const newTaskText = ref('')
const selectedMood = ref('easy')
const showAddForm = ref(false)
const filter = ref('all')
const viewMode = ref('card')     // 'card' = 单卡片模式, 'list' = 列表模式
const cardIndex = ref(0)         // 单卡片当前索引
const showCelebration = ref(false) // 完成时的奖励动画
const floatingEmojis = ref([])     // 爆炸动画的 emoji
const showAchievement = ref(null)  // 成就解锁弹窗
const unlockedAchievements = ref([]) // 已解锁的成就 ID

const STORAGE_KEY = 'today-energy-card-tasks'
const ACH_KEY = 'today-energy-card-achievements'

// ===== localStorage =====
const loadTasks = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) tasks.value = JSON.parse(raw)
  } catch (e) { tasks.value = [] }
}

const saveTasks = () => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks.value)) } catch (e) {}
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

watch(tasks, saveTasks, { deep: true })
watch(unlockedAchievements, saveAchievements, { deep: true })

onMounted(() => {
  loadTasks()
  loadAchievements()
  checkAchievements()
})

// ===== 计算属性 =====
const activeTasks = computed(() => {
  // 未完成任务，按情绪标签权重排序（🔥 在前，🛌 在后）
  return tasks.value
    .filter(t => !t.completed)
    .sort((a, b) => {
      const ma = MOODS.find(m => m.key === a.mood)?.weight || 99
      const mb = MOODS.find(m => m.key === b.mood)?.weight || 99
      return ma - mb
    })
})

const filteredTasks = computed(() => {
  switch (filter.value) {
    case 'active':    return tasks.value.filter(t => !t.completed)
    case 'completed': return tasks.value.filter(t => t.completed)
    default:          return tasks.value
  }
})

const currentCard = computed(() => activeTasks.value[cardIndex.value] || null)

const stats = computed(() => {
  const done = tasks.value.filter(t => t.completed).length
  // 计算连续完成天数
  const completedDays = new Set()
  tasks.value.filter(t => t.completedAt).forEach(t => {
    const d = new Date(t.completedAt)
    completedDays.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`)
  })
  let streak = 0
  const today = new Date()
  for (let i = 0; i < 365; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    if (completedDays.has(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`)) streak++
    else if (i > 0) break // 今天没完成就断档
  }
  return { total: done, done, remaining: activeTasks.value.length, streak }
})

// ===== 成就检查 =====
const checkAchievements = () => {
  ACHIEVEMENTS.forEach(a => {
    if (!unlockedAchievements.value.includes(a.id) && a.check(stats.value)) {
      unlockedAchievements.value.push(a.id)
      showAchievement.value = a
      setTimeout(() => { showAchievement.value = null }, 3000)
    }
  })
}

// ===== 操作方法 =====
const addTask = () => {
  const text = newTaskText.value.trim()
  if (!text) return
  const mood = MOODS.find(m => m.key === selectedMood.value)
  tasks.value.unshift({
    id: Date.now(), text,
    mood: selectedMood.value, moodEmoji: mood.emoji, moodLabel: mood.label,
    completed: false, createdAt: Date.now(), completedAt: null,
  })
  newTaskText.value = ''
  selectedMood.value = 'easy'
  showAddForm.value = false
  checkAchievements()
}

const toggleComplete = (id) => {
  const task = tasks.value.find(t => t.id === id)
  if (task) {
    const wasCompleted = task.completed
    task.completed = !task.completed
    task.completedAt = task.completed ? Date.now() : null
    
    if (task.completed && !wasCompleted) {
      celebrate()
      checkAchievements()
      // 自动切到下一张
      nextCard()
    }
  }
}

const deleteTask = (id) => {
  const idx = tasks.value.findIndex(t => t.id === id)
  if (idx > -1) {
    tasks.value.splice(idx, 1)
    if (cardIndex.value >= activeTasks.value.length) {
      cardIndex.value = Math.max(0, activeTasks.value.length - 1)
    }
  }
}

const getMoodStyle = (moodKey) => {
  const m = MOODS.find(x => x.key === moodKey)
  return m ? { background: m.color, color: m.textColor } : {}
}

// ===== 单卡片切换 =====
const prevCard = () => {
  if (cardIndex.value > 0) cardIndex.value--
}
const nextCard = () => {
  if (cardIndex.value < activeTasks.value.length - 1) cardIndex.value++
  else cardIndex.value = 0 // 循环
}

// ===== 完成奖励动画 =====
const CELEBRATION_EMOJIS = ['🎉', '✨', '⭐', '💫', '🌟', '🎊', '🏆', '🔥']

const celebrate = () => {
  showCelebration.value = true
  floatingEmojis.value = []
  
  // 生成随机爆炸 emoji
  for (let i = 0; i < 12; i++) {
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
  }, 1200)
}
</script>

<template>
  <div class="app">
    <!-- 顶部标题 + 模式切换 -->
    <header class="header">
      <div class="header-top">
        <h1>⚡ 今日能量卡</h1>
        <div class="mode-switch">
          <button 
            :class="{ active: viewMode === 'card' }"
            @click="viewMode = 'card'; cardIndex = 0"
          >卡片</button>
          <button 
            :class="{ active: viewMode === 'list' }"
            @click="viewMode = 'list'"
          >列表</button>
        </div>
      </div>
      <p class="subtitle">让任务不再像打卡，像翻一张卡片那样轻松</p>
    </header>

    <!-- 单卡片模式 -->
    <main class="main card-mode" v-if="viewMode === 'card'">
      <!-- 进行中任务：显示卡片 -->
      <template v-if="currentCard">
        <div class="card-nav">
          <button class="nav-btn" :disabled="cardIndex === 0" @click="prevCard">←</button>
          <span class="card-progress">{{ cardIndex + 1 }}/{{ activeTasks.length }}</span>
          <button class="nav-btn" :disabled="cardIndex >= activeTasks.length - 1" @click="nextCard">→</button>
        </div>

        <div 
          class="energy-card" 
          :style="getMoodStyle(currentCard.mood)"
          :class="{ 'card-enter': true }"
        >
          <div class="card-mood-emoji">{{ currentCard.moodEmoji }}</div>
          <p class="card-text">{{ currentCard.text }}</p>
          <span class="card-mood-label">{{ currentCard.moodLabel }}</span>
        </div>

        <div class="card-actions">
          <button class="btn-complete" @click="toggleComplete(currentCard.id)">
            ✅ 搞定了
          </button>
          <button class="btn-skip" @click="toggleComplete(currentCard.id)">
            先放放
          </button>
        </div>
      </template>

      <!-- 所有任务都完成了 -->
      <div v-else-if="stats.total > 0" class="placeholder celebration">
        <span class="emoji">🎊</span>
        <h2>全部搞定了！</h2>
        <p>今天的能量已充满 ⚡</p>
        <button class="btn-add-small" @click="showAddForm = true">再加一件？</button>
      </div>

      <!-- 完全空 -->
      <div v-else class="placeholder">
        <span class="emoji">🌱</span>
        <h2>今天还没任务</h2>
        <p>点下面的按钮，加一件小事开始吧</p>
      </div>
    </main>

    <!-- 列表模式（原有功能） -->
    <main class="main list-mode" v-else>
      <!-- 统计条 -->
      <div class="stats-bar" v-if="tasks.length > 0">
        <span>今日 <strong>{{ stats.done }}</strong>/{{ stats.total + tasks.filter(t => !t.completed).length }}</span>
        <div class="filter-tabs">
          <button 
            v-for="f in [{k:'all', t:'全部'},{k:'active', t:'进行中'},{k:'completed', t:'完成'}]" 
            :key="f.k"
            :class="{ active: filter === f.k }"
            @click="filter = f.k"
          >{{ f.t }}</button>
        </div>
      </div>

      <!-- 任务列表 -->
      <div 
        v-for="task in filteredTasks" 
        :key="task.id" 
        class="task-card"
        :class="{ completed: task.completed }"
      >
        <div class="task-check" @click="toggleComplete(task.id)">
          <span v-if="task.completed">✅</span>
          <span v-else class="circle"></span>
        </div>
        
        <div class="task-body">
          <p class="task-text">{{ task.text }}</p>
          <span class="task-mood" :style="getMoodStyle(task.mood)">
            {{ task.moodEmoji }} {{ task.moodLabel }}
          </span>
        </div>
        
        <button class="task-delete" @click="deleteTask(task.id)">✕</button>
      </div>

      <!-- 空 -->
      <div v-if="filteredTasks.length === 0" class="placeholder">
        <span class="emoji">🌱</span>
        <h2>暂无任务</h2>
        <p>切换筛选或加一件事</p>
      </div>
    </main>

    <!-- 连续天数小徽章 -->
    <div v-if="stats.streak >= 2" class="streak-badge">
      🔥 连续 {{ stats.streak }} 天
    </div>

    <!-- 添加按钮 / 添加表单 -->
    <footer class="footer">
      <div v-if="!showAddForm" class="fab" @click="showAddForm = true">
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
          >
            {{ m.emoji }} {{ m.label }}
          </button>
        </div>

        <div class="form-actions">
          <button class="btn-cancel" @click="showAddForm = false">取消</button>
          <button class="btn-add" @click="addTask" :disabled="!newTaskText.trim()">
            加进去 ✨
          </button>
        </div>
      </div>
    </footer>

    <!-- 完成奖励爆炸动画 -->
    <div v-if="showCelebration" class="celebration-overlay">
      <span 
        v-for="e in floatingEmojis" 
        :key="e.id"
        class="floating-emoji"
        :style="{ 
          left: e.x + '%', 
          top: e.y + '%', 
          animationDelay: e.delay + 's' 
        }"
      >{{ e.emoji }}</span>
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
  </div>
</template>
