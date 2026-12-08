// 任务相关的无状态纯函数：日期判定、格式化、子任务计算。
// 从 App.vue 抽离，便于日历视图、数据洞察等模块复用，且不依赖响应式状态。

export const isToday = (ts) => {
  if (!ts) return false
  const d = new Date(ts), n = new Date()
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
}

// 本周一 00:00 的时间戳（周一为一周起点）
export const weekStartTs = () => {
  const n = new Date()
  const day = (n.getDay() + 6) % 7
  return new Date(n.getFullYear(), n.getMonth(), n.getDate() - day).getTime()
}

// 某日期所在周的周一 00:00 时间戳（接受任意 Date/时间戳）
export const weekStartOf = (input) => {
  const n = new Date(input)
  const day = (n.getDay() + 6) % 7
  return new Date(n.getFullYear(), n.getMonth(), n.getDate() - day).getTime()
}

export const dayKey = (d) => {
  const date = d instanceof Date ? d : new Date(d)
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

export const formatFocus = (sec) => {
  if (!sec) return '0'
  if (sec < 60) return `${sec}秒`
  const m = Math.floor(sec / 60)
  if (m < 60) return `${m}分钟`
  const h = Math.floor(m / 60)
  return `${h}小时${m % 60}分`
}

export const formatClock = (sec) => {
  const m = Math.floor(sec / 60).toString().padStart(2, '0')
  const s = (sec % 60).toString().padStart(2, '0')
  return `${m}:${s}`
}

// 截止日期距今天的天数（0=今天，负数=已过期）
export const dueDiffDays = (ts) => {
  if (!ts) return 0
  const now = new Date()
  const due = new Date(ts)
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const due0 = new Date(due.getFullYear(), due.getMonth(), due.getDate())
  return Math.round((due0 - today0) / 86400000)
}

export const formatDue = (ts) => {
  if (!ts) return ''
  const diff = dueDiffDays(ts)
  if (diff < 0) return `已过期 ${-diff} 天`
  if (diff === 0) return '今天到期'
  if (diff === 1) return '明天到期'
  return `还剩 ${diff} 天`
}

export const dueClass = (ts) => {
  if (!ts) return ''
  const diff = dueDiffDays(ts)
  if (diff < 0) return 'due-over'
  if (diff <= 1) return 'due-soon'
  return 'due-normal'
}

export const subtaskDone = (t) => (t.subtasks || []).filter(s => s.done).length

export const subtaskPct = (t) => {
  const list = t.subtasks || []
  if (!list.length) return 0
  return Math.round(subtaskDone(t) / list.length * 100)
}

// 把时间戳转成 <input type="date"> 需要的 YYYY-MM-DD
export const tsToDateInput = (ts) => {
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
