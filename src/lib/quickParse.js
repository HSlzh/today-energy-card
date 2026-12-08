// 轻量中文自然语言解析：只识别确定性的日期 / 重复短语。
// 识别不了就原样留在标题里，不猜测、不打断。

const WEEKDAY_MAP = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 }
const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六']

const startOfDay = (d) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

const endOfDay = (y, m, d) => new Date(y, m, d, 23, 59, 59, 0).getTime()

const formatShortDate = (d) => `${d.getMonth() + 1}月${d.getDate()}日`

const nextWeekday = (target, today, forceNextWeek = false) => {
  const dow = today.getDay()
  if (forceNextWeek) {
    const toNextMonday = ((1 - dow + 7) % 7) || 7
    const monday = new Date(today)
    monday.setDate(monday.getDate() + toNextMonday)
    const d = new Date(monday)
    d.setDate(d.getDate() + ((target - 1 + 7) % 7))
    return d
  }
  const d = new Date(today)
  d.setDate(d.getDate() + ((target - dow + 7) % 7))
  return d
}

const parseWeekdays = (raw) => {
  const nums = []
  for (const ch of String(raw || '').replace(/[\s、,，和]/g, '')) {
    if (/^\d$/.test(ch)) {
      const n = Number(ch)
      if (n >= 1 && n <= 7) nums.push(n === 7 ? 0 : n)
    } else if (WEEKDAY_MAP[ch] !== undefined) {
      nums.push(WEEKDAY_MAP[ch])
    }
  }
  return [...new Set(nums)].sort((a, b) => a - b)
}

const cleanTitle = (text, masked) => {
  let title = ''
  for (let i = 0; i < text.length; i++) {
    if (masked[i] !== '\u0000') title += text[i]
  }
  return title
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,，。;；、]+|[\s,，。;；、]+$/g, '')
    .trim()
}

export function parseQuickInput(input, now = new Date()) {
  const text = String(input || '')
  if (!text.trim()) {
    return { title: '', dueDate: null, repeat: 'none', repeatWeekdays: [], matches: [] }
  }

  const today = startOfDay(now)
  const masked = text.split('')
  const matches = []

  // 在未被占用的文字上匹配，命中后把对应区间涂空，避免重叠识别
  const apply = (re, handler) => {
    const source = masked.join('')
    re.lastIndex = 0
    let mm
    while ((mm = re.exec(source))) {
      if (!mm[0]) { re.lastIndex++; continue }
      const start = mm.index
      const end = start + mm[0].length
      if (masked.slice(start, end).some((c) => c === '\u0000')) continue
      const hit = handler(mm, source)
      if (!hit) continue
      matches.push({ start, end, ...hit })
      for (let i = start; i < end; i++) masked[i] = '\u0000'
    }
  }

  let explicitDate = null

  // ===== 重复规则（先识别，避免“每周三”里的“周三”再被当成日期） =====
  apply(/每月\s*(\d{1,2})\s*[号日]?/g, (mm) => {
    const day = Number(mm[1])
    if (!Number.isInteger(day) || day < 1 || day > 31) return null
    let d = new Date(today.getFullYear(), today.getMonth(), 1)
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
    d.setDate(Math.min(day, lastDay))
    if (d < today) {
      d = new Date(today.getFullYear(), today.getMonth() + 1, 1)
      const lastDay2 = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
      d.setDate(Math.min(day, lastDay2))
    }
    if (!explicitDate) explicitDate = d
    return { type: 'repeat', label: `🔁 每月${day}号`, repeat: 'monthly', repeatWeekdays: [] }
  })

  apply(/每(?:个)?(?:周|星期|礼拜)\s*([一二三四五六日天\d、,，和周星期礼拜\s]+)/g, (mm, source) => {
    if (/[次回遍]/.test(source[mm.index + mm[0].length] || '')) return null
    const wd = parseWeekdays(mm[1])
    if (!wd.length) return null
    const label = wd.map((d) => WEEKDAY_LABELS[d]).join('')
    if (!explicitDate) {
      const d = new Date(today)
      for (let i = 0; i < 7; i++) {
        if (wd.includes(d.getDay())) break
        d.setDate(d.getDate() + 1)
      }
      explicitDate = d
    }
    return { type: 'repeat', label: `🔁 每周${label}`, repeat: 'customWeek', repeatWeekdays: wd }
  })

  apply(/每(?:个)?(?:周|星期|礼拜)(?![一二三四五六日天\d])/g, (mm) => {
    if (!explicitDate) explicitDate = new Date(today)
    return { type: 'repeat', label: `🔁 ${mm[0].trim()}`, repeat: 'weekly', repeatWeekdays: [] }
  })

  apply(/每天|每日|天天/g, (mm) => {
    if (!explicitDate) explicitDate = new Date(today)
    return { type: 'repeat', label: `🔁 ${mm[0]}`, repeat: 'daily', repeatWeekdays: [] }
  })

  apply(/每个?工作日/g, (mm) => {
    if (!explicitDate) explicitDate = new Date(today)
    return { type: 'repeat', label: '🔁 每个工作日', repeat: 'customWeek', repeatWeekdays: [1, 2, 3, 4, 5] }
  })

  // ===== 日期 =====
  const setDate = (d) => {
    if (explicitDate) return false
    explicitDate = d
    return true
  }

  apply(/大后天/g, () => {
    const d = new Date(today); d.setDate(d.getDate() + 3)
    return setDate(d) ? { type: 'date', label: '📅 大后天' } : null
  })
  apply(/明天|明日/g, () => {
    const d = new Date(today); d.setDate(d.getDate() + 1)
    return setDate(d) ? { type: 'date', label: '📅 明天' } : null
  })
  apply(/后天/g, () => {
    const d = new Date(today); d.setDate(d.getDate() + 2)
    return setDate(d) ? { type: 'date', label: '📅 后天' } : null
  })
  apply(/今天|今日/g, () => setDate(new Date(today)) ? { type: 'date', label: '📅 今天' } : null)

  apply(/下(?:个)?(?:周|星期|礼拜)\s*([一二三四五六日天])\s*(?:之?前)?/g, (mm) => {
    const target = WEEKDAY_MAP[mm[1]]
    if (target === undefined) return null
    const d = nextWeekday(target, today, true)
    return setDate(d) ? { type: 'date', label: `📅 下周${WEEKDAY_LABELS[target]}` } : null
  })

  apply(/(?:周|星期|礼拜)\s*([一二三四五六日天])\s*(?:之?前)?/g, (mm) => {
    const target = WEEKDAY_MAP[mm[1]]
    if (target === undefined) return null
    const d = nextWeekday(target, today)
    return setDate(d) ? { type: 'date', label: `📅 周${WEEKDAY_LABELS[target]}` } : null
  })

  apply(/(\d{1,3})\s*天(?:之)?后/g, (mm) => {
    const n = Number(mm[1])
    if (!Number.isInteger(n) || n < 0) return null
    const d = new Date(today); d.setDate(d.getDate() + n)
    return setDate(d) ? { type: 'date', label: `📅 ${n}天后` } : null
  })

  apply(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?\s*(?:之?前)?/g, (mm) => {
    const mon = Number(mm[1])
    const day = Number(mm[2])
    if (mon < 1 || mon > 12 || day < 1 || day > 31) return null
    let d = new Date(today.getFullYear(), mon - 1, day)
    if (d.getMonth() !== mon - 1) return null
    if (d < today) d = new Date(today.getFullYear() + 1, mon - 1, day)
    return setDate(d) ? { type: 'date', label: `📅 ${formatShortDate(d)}` } : null
  })

  apply(/(\d{1,2})\/(\d{1,2})(?!\d)\s*(?:之?前)?/g, (mm) => {
    const mon = Number(mm[1])
    const day = Number(mm[2])
    if (mon < 1 || mon > 12 || day < 1 || day > 31) return null
    let d = new Date(today.getFullYear(), mon - 1, day)
    if (d.getMonth() !== mon - 1) return null
    if (d < today) d = new Date(today.getFullYear() + 1, mon - 1, day)
    return setDate(d) ? { type: 'date', label: `📅 ${formatShortDate(d)}` } : null
  })

  const repeatHit = matches.find((m) => m.type === 'repeat')
  let dueDate = null
  if (explicitDate) {
    const y = explicitDate.getFullYear()
    const m = explicitDate.getMonth()
    const d = explicitDate.getDate()
    dueDate = endOfDay(y, m, d)
  }

  matches.sort((a, b) => a.start - b.start)

  return {
    title: cleanTitle(text, masked),
    dueDate,
    repeat: repeatHit ? repeatHit.repeat : 'none',
    repeatWeekdays: repeatHit ? repeatHit.repeatWeekdays : [],
    matches,
  }
}
