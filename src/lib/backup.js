// 本地自动版本备份：只保留最近 7 份快照，防止误操作或存储异常丢数据。
export const BACKUP_KEY = 'today-energy-card-backups'
export const BACKUP_LIMIT = 7
const MAX_TOTAL_CHARS = 2_000_000

export const loadBackups = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]')
    return Array.isArray(raw) ? raw.filter((b) => b && b.ts && Array.isArray(b.tasks)) : []
  } catch (e) {
    return []
  }
}

const sameData = (a, b) =>
  JSON.stringify(a.tasks) === JSON.stringify(b.tasks) &&
  JSON.stringify(a.achievements) === JSON.stringify(b.achievements)

// 与上一份内容相同时不重复写入；超出 7 份或总量过大时从最旧开始丢
export const saveBackup = (payload) => {
  try {
    const list = loadBackups()
    if (list[0] && sameData(list[0], payload)) return list

    list.unshift({
      ts: Date.now(),
      version: payload.version,
      tasks: payload.tasks,
      achievements: payload.achievements,
      settings: payload.settings,
    })
    while (list.length > BACKUP_LIMIT) list.pop()
    while (list.length > 1 && JSON.stringify(list).length > MAX_TOTAL_CHARS) list.pop()

    localStorage.setItem(BACKUP_KEY, JSON.stringify(list))
    return list
  } catch (e) {
    return loadBackups()
  }
}
