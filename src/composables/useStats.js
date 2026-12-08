// 统计计算 composable：接受 tasks ref，返回统计指标与图表数据。
// 从 App.vue 抽离，行为保持不变；数据洞察增强（Task 9）将在此扩展。
import { computed } from 'vue'
import { isToday, weekStartTs, dayKey } from '../lib/taskUtils'

export const WEEK_DAYS = ['一', '二', '三', '四', '五', '六', '日']

export function useStats(tasks) {
  const stats = computed(() => {
    const completedList = tasks.value.filter(t => t.completed)
    const done = completedList.length
    const todayDone = completedList.filter(t => isToday(t.completedAt)).length
    const ws = weekStartTs()
    const weekDone = completedList.filter(t => t.completedAt && t.completedAt >= ws).length
    const focused = tasks.value.reduce((s, t) => s + (t.focusSeconds || 0), 0)
    const pomodoros = tasks.value.reduce((s, t) => s + (t.pomodoroCount || 0), 0)

    const completedDays = new Set()
    completedList.filter(t => t.completedAt).forEach(t => {
      const d = new Date(t.completedAt)
      completedDays.add(dayKey(d))
    })
    let streak = 0
    const today = new Date()
    for (let i = 0; i < 365; i++) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      if (completedDays.has(dayKey(d))) streak++
      else if (i > 0) break
    }

    const earlyBird = completedList.some(t => t.completedAt && new Date(t.completedAt).getHours() < 8)
    const weekendWarrior = completedList.some(t => {
      if (!t.completedAt) return false
      const d = new Date(t.completedAt).getDay()
      return d === 0 || d === 6
    })
    const subtaskMaster = completedList.some(t => (t.subtasks || []).length > 0)
    const activeDays = completedDays.size

    return {
      total: done, done, todayDone, weekDone, focused, pomodoros, streak, activeDays,
      earlyBird, weekendWarrior, subtaskMaster,
    }
  })

  // 近 12 周（84 天）完成热力图：周一为列起点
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

  // 热力图颜色从主题变量读取，白天/夜间自动适配
  const heatVar = (name) => {
    try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '' } catch (e) { return '' }
  }
  const heatColor = (d) => {
    if (d.future) return 'transparent'
    if (d.count >= 3) return heatVar('--heat-3') || '#49664d'
    if (d.count === 2) return heatVar('--heat-2') || '#8faf86'
    if (d.count === 1) return heatVar('--heat-1') || '#c9d8c4'
    return heatVar('--heat-0') || '#efe9df'
  }

  // 本周每日专注时长（周一~周日）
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

  // ===== 数据洞察（Task 9）：情绪分布 / 近 4 周趋势 / 标签占比 =====
  const moodCounts = computed(() => {
    const map = {}
    tasks.value.forEach(t => {
      if (!t.completed) return
      map[t.mood] = (map[t.mood] || 0) + 1
    })
    return map
  })

  const last4Weeks = computed(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const weekStart = (d) => {
      const x = new Date(d)
      x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
      x.setHours(0, 0, 0, 0)
      return x
    }
    const currentStart = weekStart(today)
    const buckets = []
    for (let i = 3; i >= 0; i--) {
      const start = new Date(currentStart)
      start.setDate(start.getDate() - 7 * i)
      buckets.push({
        label: i === 0 ? '本周' : `${i}周前`,
        start: start.getTime(),
        end: start.getTime() + 7 * 24 * 60 * 60 * 1000,
        count: 0,
      })
    }
    tasks.value.forEach(t => {
      if (!t.completed || !t.completedAt) return
      const b = buckets.find(x => t.completedAt >= x.start && t.completedAt < x.end)
      if (b) b.count++
    })
    return buckets
  })

  const tagShare = computed(() => {
    const map = {}
    tasks.value.forEach(t => {
      if (!t.completed) return
      ;(t.tags || []).forEach(tag => { map[tag] = (map[tag] || 0) + 1 })
    })
    const total = Object.values(map).reduce((a, b) => a + b, 0)
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([tag, count]) => ({ tag, count, pct: total ? Math.round((count / total) * 100) : 0 }))
  })

  const weeklyRecap = computed(() => {
    const ws = weekStartTs()
    const list = tasks.value.filter(t => t.completed && t.completedAt && t.completedAt >= ws)
    const focused = list.reduce((s, t) => s + (t.focusSeconds || 0), 0)
    const moods = {}
    list.forEach(t => { moods[t.mood] = (moods[t.mood] || 0) + 1 })
    const topMood = Object.entries(moods).sort((a, b) => b[1] - a[1])[0]?.[0] || ''
    return { done: list.length, focused, topMood }
  })

  return {
    stats, heatmapDays, heatColor, weekFocus, maxWeekFocus, barHeight, barMinutes, WEEK_DAYS,
    moodCounts, last4Weeks, tagShare, weeklyRecap,
  }
}
