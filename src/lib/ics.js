// 把带截止日期的未完成任务导出为 .ics，可导入手机系统日历。
const pad = (n) => String(n).padStart(2, '0')
const dateStamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
const utcStamp = (d) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T` +
  `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`

const escapeText = (value) =>
  String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')

export const buildICS = (tasks = [], now = new Date()) => {
  const events = tasks
    .filter((t) => t && t.dueDate && !t.completed)
    .map((t) => {
      const due = new Date(t.dueDate)
      const desc = [t.note, (t.tags || []).map((tag) => `#${tag}`).join(' ')]
        .filter(Boolean)
        .join('\n')
      const lines = [
        'BEGIN:VEVENT',
        `UID:plan-done-${t.id}@local`,
        `DTSTAMP:${utcStamp(now)}`,
        `DTSTART;VALUE=DATE:${dateStamp(due)}`,
        `SUMMARY:${escapeText(t.text)}`,
      ]
      if (desc) lines.push(`DESCRIPTION:${escapeText(desc)}`)
      lines.push(
        'BEGIN:VALARM',
        'TRIGGER:PT9H',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeText(t.text)}`,
        'END:VALARM',
        'END:VEVENT'
      )
      return lines.join('\r\n')
    })

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PlanDone//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n') + '\r\n'
}

export const downloadICS = (tasks) => {
  const content = buildICS(tasks)
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = '计划通-截止日.ics'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
