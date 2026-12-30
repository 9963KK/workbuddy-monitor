/**
 * 免费/付费双线路的 cap-hit 状态（仅进程内，不落盘）。
 * 触发条件：WorkBuddy 错误码 6004（免费日限额用完），并且已成功/准备切到 paidId。
 * 作用：让模型选择器在免费额度用完期间显示 paid 线路的最新状态（倍率、标签、繁忙度）。
 * 清除：付费请求成功后不清理；下一次免费请求成功（免费额度重置）会自动清理。
 * 按账号作用域存储：切号或同一账号的企业身份变化时互不影响（scope 见 auth.accountScopeOf）。
 */

const hits = new Map() // "<scope>\u0000<freeId>" -> { resetAt?: number, at: number }
const HOLD_WITHOUT_RESET_MS = 24 * 3600 * 1000

function normalizeId(id) {
  return String(id || '').replace(/^workbuddy\//, '')
}
function hitKey(freeId, scope) {
  const id = normalizeId(freeId)
  if (!id) return ''
  return String(scope || '') + '\u0000' + id
}

/** 解析 WorkBuddy 的额度重置时间：数字时间戳，或 "YYYY-MM-DD HH:mm:ss"（按 UTC+8）。 */
export function parseResetAt(value) {
  // 上游返回的重置时间可能是数字/字符串/任意对象；任何解析异常都返回 undefined，不影响请求。
  try {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value < 1e12 ? value * 1000 : value
    }
    if (value === null || value === undefined) return undefined
    const text = String(value)
    const m = /(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(text)
    if (!m) return undefined
    const [y, mo, d] = m[1].split('-').map(Number)
    const [h, mi, s] = m[2].split(':').map(Number)
    if (![y, mo, d, h, mi, s].every(Number.isFinite)) return undefined
    const at = Date.UTC(y, mo - 1, d, h - 8, mi, s)
    return Number.isFinite(at) ? at : undefined
  } catch { return undefined }
}

export function markCapHit(freeId, resetAt, scope = '') {
  try {
    const key = hitKey(freeId, scope)
    if (!key) return
    const reset = typeof resetAt === 'string' || typeof resetAt === 'number' ? parseResetAt(resetAt) : undefined
    const now = Date.now()
    if (reset !== undefined) {
      if (reset <= now) { hits.delete(key); return }
      hits.set(key, { at: now, resetAt: reset })
      return
    }
    hits.set(key, { at: now })
  } catch { /* 状态记录失败不影响请求本身 */ }
}

export function clearCapHit(freeId, scope = '') {
  try { hits.delete(hitKey(freeId, scope)) } catch {}
}

export function isCapHit(freeId, now = Date.now(), scope = '') {
  try {
    const key = hitKey(freeId, scope)
    const hit = hits.get(key)
    if (!hit) return false
    if (hit.resetAt && now >= hit.resetAt) { hits.delete(key); return false }
    // 没有重置时间时最多保留 24h；正常情况下下一次免费请求成功就会提前 clear。
    if (!hit.resetAt && now - hit.at > HOLD_WITHOUT_RESET_MS) { hits.delete(key); return false }
    return true
  } catch { return false }
}

/** 仅测试用。 */
export function resetCapHits() {
  hits.clear()
}
