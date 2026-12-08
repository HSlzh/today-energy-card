// WebDAV 云同步：只依赖 fetch + Basic Auth，不引入第三方库。
// 凭据只存 localStorage，密码做本地混淆，不写入仓库文件。

export const CLOUD_KEY = 'today-energy-card-cloud'
const REMOTE_FILE = 'plan-done-sync.json'
const XOR_KEY = 'plan-done-2026'

const xor = (str) => {
  let out = ''
  for (let i = 0; i < str.length; i++) {
    out += String.fromCharCode(str.charCodeAt(i) ^ XOR_KEY.charCodeAt(i % XOR_KEY.length))
  }
  return out
}

// 混淆：URL 编码 → 异或 → base64。目的只是避免明文，不作为加密承诺。
export const encodeSecret = (plain) => {
  if (!plain) return ''
  try { return btoa(xor(encodeURIComponent(plain))) } catch { return '' }
}

export const decodeSecret = (encoded) => {
  if (!encoded) return ''
  try { return decodeURIComponent(xor(atob(encoded))) } catch { return '' }
}

export const loadCloudSettings = () => {
  const empty = { url: '', user: '', pass: '', auto: false, lastSyncAt: 0 }
  try {
    const raw = localStorage.getItem(CLOUD_KEY)
    if (!raw) return empty
    const data = JSON.parse(raw)
    return {
      url: data.url || '',
      user: data.user || '',
      pass: decodeSecret(data.pass || ''),
      auto: !!data.auto,
      lastSyncAt: data.lastSyncAt || 0,
    }
  } catch {
    return empty
  }
}

export const saveCloudSettings = (cfg) => {
  try {
    localStorage.setItem(CLOUD_KEY, JSON.stringify({
      url: String(cfg.url || '').trim(),
      user: String(cfg.user || '').trim(),
      pass: encodeSecret(cfg.pass || ''),
      auto: !!cfg.auto,
      lastSyncAt: cfg.lastSyncAt || 0,
    }))
    return true
  } catch {
    return false
  }
}

export const resolveRemoteUrl = (serverUrl) => {
  const url = String(serverUrl || '').trim()
  if (!url) return ''
  if (/\.json(?:$|[?#])/i.test(url)) return url
  return url.endsWith('/') ? `${url}${REMOTE_FILE}` : `${url}/${REMOTE_FILE}`
}

const basicAuth = (user, pass) => {
  const raw = `${user}:${pass}`
  try { return `Basic ${btoa(unescape(encodeURIComponent(raw)))}` } catch { return '' }
}

const NETWORK_ERROR = '网络失败或被跨域拦截（CORS），检查地址和服务器设置'

const httpError = (status, action) => {
  if (status === 401 || status === 403) return '账号或密码不对（401/403）'
  if (status === 404) return action === 'download' ? '云端还没有备份文件（404）' : '远程目录不存在（404），检查地址'
  if (status === 405) return '服务器不允许这个操作（405），可能不是 WebDAV 目录'
  if (status === 507) return '云端空间不足（507）'
  return `服务器返回 ${status}`
}

export const uploadBackup = async (cfg, payload) => {
  let res
  try {
    res = await fetch(resolveRemoteUrl(cfg.url), {
      method: 'PUT',
      headers: {
        Authorization: basicAuth(cfg.user, cfg.pass),
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new Error(NETWORK_ERROR)
  }
  if (!res.ok) throw new Error(httpError(res.status, 'upload'))
  return true
}

export const downloadBackup = async (cfg) => {
  let res
  try {
    res = await fetch(resolveRemoteUrl(cfg.url), {
      method: 'GET',
      headers: { Authorization: basicAuth(cfg.user, cfg.pass) },
      cache: 'no-store',
    })
  } catch {
    throw new Error(NETWORK_ERROR)
  }
  if (!res.ok) throw new Error(httpError(res.status, 'download'))
  try {
    return await res.json()
  } catch {
    throw new Error('云端文件不是有效的 JSON 备份')
  }
}
