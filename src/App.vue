<script setup>
import { ref, computed, watch, onMounted } from 'vue'

// ===== 情绪标签定义 =====
// 关键设计：用 emoji + 短词替代传统的"高/中/低优先级"
// 这是我们产品和市面上 Todo 工具的最大区别
const MOODS = [
  { key: 'easy',    emoji: '😌', label: '摸鱼也能做', color: '#a8d8ea', textColor: '#2c6e8f' },
  { key: 'medium',  emoji: '💪', label: '有点难',     color: '#ffd8a8', textColor: '#b5651d' },
  { key: 'urgent',  emoji: '🔥', label: 'deadline冲', color: '#ffb3b3', textColor: '#c0392b' },
  { key: 'chill',   emoji: '🛌', label: '摆烂也ok',   color: '#d4c5e0', textColor: '#5b3a70' },
  { key: 'excited', emoji: '✨', label: '期待ing',    color: '#ffeaa7', textColor: '#b7950b' },
]

// ===== 响应式数据 =====
const tasks = ref([])           // 所有任务
const newTaskText = ref('')     // 新任务输入框
const selectedMood = ref('easy') // 默认情绪标签
const showAddForm = ref(false)  // 是否显示添加表单
const filter = ref('all')       // 筛选：all / active / completed

const STORAGE_KEY = 'today-energy-card-tasks'

// ===== localStorage 读写 =====
// 关键：数据存浏览器本地，用户换设备就没了——这是我们主动接受的 trade-off
// 好处：零后端、零成本、隐私好
const loadTasks = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      tasks.value = JSON.parse(raw)
      console.log('📦 从 localStorage 加载了', tasks.value.length, '个任务')
    }
  } catch (e) {
    console.warn('⚠️ localStorage 读取失败:', e)
    tasks.value = []
  }
}

const saveTasks = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks.value))
  } catch (e) {
    console.warn('⚠️ localStorage 保存失败:', e)
  }
}

// 自动保存：tasks 变化时写入 localStorage
watch(tasks, saveTasks, { deep: true })

onMounted(() => {
  loadTasks()
})

// ===== 计算属性：筛选后的任务 =====
const filteredTasks = computed(() => {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  
  // 只显示今天创建的任务（可选，先简单点——显示所有）
  switch (filter.value) {
    case 'active':    return tasks.value.filter(t => !t.completed)
    case 'completed': return tasks.value.filter(t => t.completed)
    default:          return tasks.value
  }
})

// ===== 操作方法 =====
const addTask = () => {
  const text = newTaskText.value.trim()
  if (!text) return
  
  const mood = MOODS.find(m => m.key === selectedMood.value)
  tasks.value.unshift({
    id: Date.now(),
    text,
    mood: selectedMood.value,
    moodEmoji: mood.emoji,
    moodLabel: mood.label,
    completed: false,
    createdAt: Date.now(),
    completedAt: null,
  })
  
  newTaskText.value = ''
  selectedMood.value = 'easy'
  showAddForm.value = false
  console.log('✅ 添加任务:', text, mood.label)
}

const toggleComplete = (id) => {
  const task = tasks.value.find(t => t.id === id)
  if (task) {
    task.completed = !task.completed
    task.completedAt = task.completed ? Date.now() : null
  }
}

const deleteTask = (id) => {
  const idx = tasks.value.findIndex(t => t.id === id)
  if (idx > -1) {
    tasks.value.splice(idx, 1)
  }
}

const getMoodStyle = (moodKey) => {
  const m = MOODS.find(x => x.key === moodKey)
  return m ? { background: m.color, color: m.textColor } : {}
}

// ===== 今日统计 =====
const stats = computed(() => {
  const total = tasks.value.length
  const done = tasks.value.filter(t => t.completed).length
  return { total, done, remaining: total - done }
})
</script>

<template>
  <div class="app">
    <!-- 顶部标题 -->
    <header class="header">
      <h1>⚡ 今日能量卡</h1>
      <p class="subtitle">让任务不再像打卡，像翻一张卡片那样轻松</p>
    </header>

    <!-- 统计条 -->
    <div v-if="tasks.length > 0" class="stats-bar">
      <span>今日 <strong>{{ stats.done }}</strong>/{{ stats.total }}</span>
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
    <main class="main" v-if="filteredTasks.length > 0">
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
    </main>

    <!-- 空状态 -->
    <main v-else class="main">
      <div class="placeholder">
        <span class="emoji">🌱</span>
        <h2>今天还没任务</h2>
        <p>点下面的按钮，加一件小事开始吧</p>
      </div>
    </main>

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
  </div>
</template>
