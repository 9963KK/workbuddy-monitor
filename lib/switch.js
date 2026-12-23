/**
 * 命令行切号：node lib/switch.js           查看账号与当前使用情况
 *              node lib/switch.js 账号名    把该账号设为当前账号（固定使用）
 *              node lib/switch.js --auto    恢复「自动轮流」
 */
import { readState, setActiveAccount, setAutoRotate, resolveAccount } from './auth.js'

function statusLine(s) {
  const mode = s.mode === 'single' ? '固定使用 ' + (s.accounts.find((a) => a.id === s.active)?.name || s.active) : '自动轮流'
  const rows = s.accounts.map((a) => {
    const mark = a.id === s.active ? '*' : ' '
    return `  ${mark} ${a.name}  (${a.id})`
  })
  return ['当前模式：' + mode, '账号（* 为当前账号）：', ...rows].join('\n')
}

const arg = (process.argv[2] || '').trim()

if (!arg) {
  const s = readState()
  console.log(statusLine(s) + '\n\n用法：node lib/switch.js <账号名|id>   |   node lib/switch.js --auto')
  process.exit(0)
}

if (arg === '--auto' || arg === 'auto') {
  const st = setAutoRotate()
  console.log('✅ 已恢复自动轮流\n' + statusLine(st))
  process.exit(0)
}

const before = readState()
const found = resolveAccount(before, arg)
if (!found) {
  console.error(`✗ 找不到账号「${arg}」\n` + statusLine(before))
  process.exit(1)
}
const st = setActiveAccount(found.id)
console.log(`✅ 已切换到：${found.name || found.uid || found.id}\n` + statusLine(st))
