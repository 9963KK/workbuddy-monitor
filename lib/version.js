/** 版本自检：DSH 版本、插件版本、是否已验证。全部失败安全（只返回空串，不抛）。 */
import { createRequire } from 'node:module'
import semver from 'semver'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const pkgPath = path.join(here, '..', 'package.json')

function readJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch { return null } }

export function pluginPackage() { return readJson(pkgPath) || {} }
export function pluginVersion() { return pluginPackage().version || '' }
export function verifiedDsh() {
  const v = pluginPackage()?.dsh?.compatibility?.verified
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
}
export function isNewerVersion(candidate, current) {
  return !!(semver.valid(candidate) && semver.valid(current) && semver.gt(candidate, current))
}

/** 我们依赖的宿主能力是否还在（比版本号更能说明「需要跟着改」）。 */
export function capabilityReport(ctx) {
  const missing = []
  const has = (fn) => { try { return typeof fn === 'function' } catch { return false } }
  if (!ctx || !ctx.llm) missing.push('llm')
  else {
    if (!has(ctx.llm.registerAdapter)) missing.push('llm.registerAdapter')
    if (!has(ctx.llm.registerConfigurableProviders)) missing.push('llm.registerConfigurableProviders')
  }
  if (!ctx || !ctx.webServer || !has(ctx.webServer.register)) missing.push('webServer.register')
  return { ok: missing.length === 0, missing }
}

// The unpackaged Desktop projects both packages into its development runtime.
// Accept workspace:* only when that projection and the CLI's own link agree.
function isLocalHarnessBoot(anchor, runtimePath, version) {
  const cli = fs.realpathSync(anchor)
  const root = path.resolve(path.dirname(cli), '../..')
  if (cli !== path.join(root, 'apps/cli/package.json')) return false
  const expected = path.join(root, 'packages/boot/app-boot/package.json')
  const local = path.join(path.dirname(cli), 'node_modules/@deepseek-ai/dsh-app-boot/package.json')
  const projected = path.resolve(path.dirname(anchor), '../dsh-app-boot/package.json')
  if (fs.realpathSync(projected) !== expected) return false
  if (fs.realpathSync(local) !== expected || fs.realpathSync(runtimePath) !== expected) return false
  if (!fs.lstatSync(path.join(root, 'pnpm-workspace.yaml')).isFile()) return false
  const manifest = path.join(root, 'package.json')
  if (!fs.lstatSync(manifest).isFile()) return false
  const workspace = readJson(manifest)
  return workspace?.private === true && workspace.name === '@deepseek-ai/dsh-root' &&
    workspace.version === version
}

// dsh/src/profile-boot.ts supplies the running CLI's package.json via profileContext.
// getDshRuntimeVersion() uses its dsh-app-boot manifest. Never resolve from this plugin.
export function dshVersion(ctx) {
  try {
    const anchor = ctx?.get?.('profileContext')?.installAnchor
    if (!anchor) return (process.env.DSH_VERSION || '').trim()
    const boot = '@deepseek-ai/dsh-app-boot'
    if (!path.isAbsolute(anchor)) return ''
    const cli = readJson(anchor)
    if (cli?.name !== '@deepseek-ai/dsh' || !semver.valid(cli.version)) return ''
    const declared = cli.dependencies?.[boot]
    const runtimePath = createRequire(anchor).resolve(boot + '/package.json')
    if (declared === 'workspace:*') {
      if (!isLocalHarnessBoot(anchor, runtimePath, cli.version)) return ''
    } else if (declared !== cli.version) return ''
    const runtime = readJson(runtimePath)
    if (runtime?.name !== boot || runtime.version !== cli.version) return ''
    return runtime.version
  } catch { return '' }
}

export function envStatus(ctx) {
  const dsh = dshVersion(ctx)
  const verified = verifiedDsh()
  const caps = capabilityReport(ctx)
  const range = pluginPackage()?.dsh?.compatibility?.dsh
  let status = 'unknown'
  if (!caps.ok) status = 'unsupported'
  else if (semver.valid(dsh) && range) {
    if (!semver.satisfies(dsh, range, { includePrerelease: true })) status = 'unsupported'
    else status = verified.includes(dsh) ? 'verified' : 'compatible-unverified'
  }
  return {
    dsh,
    plugin: pluginVersion(),
    verified,
    capabilities: caps,
    status,
    verifiedOk: status === 'verified',
    needsUpdate: status === 'unsupported',
    reason: !caps.ok ? 'missing-api' : status === 'unsupported' ? 'dsh-version' : '',
    checkedAt: Date.now(),
  }
}

/** 查 npm 上插件的最新版本（失败返回空串，不抛）。 */
export async function latestPluginVersion(timeoutMs = 5000) {
  try {
    const r = await fetch('https://registry.npmjs.org/workbuddy-monitor/latest', { signal: AbortSignal.timeout(timeoutMs) })
    if (!r.ok) return ''
    const j = await r.json()
    return (j && j.version) || ''
  } catch { return '' }
}
