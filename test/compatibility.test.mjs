import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test, { after } from 'node:test'
import semver from 'semver'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-test-'))
Object.assign(process.env, { HOME: home, USERPROFILE: home, DSH_HOME: home, XDG_CONFIG_HOME: home })
after(() => fs.rmSync(home, { recursive: true, force: true }))
const { apply, WorkBuddyAdapter } = await import('workbuddy-monitor')
const { serializeMessages } = await import('../lib/adapter.js')
const { envStatus, isNewerVersion } = await import('../lib/version.js')
const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)))
const ctx = { llm: { registerAdapter() {}, registerConfigurableProviders() {} }, webServer: { register() {} } }

test('only exact verified hosts with required capabilities pass', () => {
  const range = pkg.peerDependencies['@deepseek-ai/dsh-llm']
  assert.equal(range, pkg.dsh.compatibility.dsh)
  const cordisRange = pkg.peerDependencies['@deepseek-ai/cordis']
  assert.equal(semver.satisfies('4.2.2-alpha.4', cordisRange), true)
  assert.equal(semver.satisfies('4.2.2-alpha.5', cordisRange), false)
  assert.equal(semver.satisfies('4.3.0', cordisRange), true)
  assert.equal(semver.satisfies('4.3.1-alpha.1', cordisRange), true)
  assert.equal(semver.satisfies('4.3.1-alpha.2', cordisRange), false)
  assert.equal(semver.satisfies('4.3.1-alpha.3', cordisRange), true)
  assert.equal(semver.satisfies('4.3.1-alpha.4', cordisRange), false)
  const schemaRange = pkg.peerDependencies['@deepseek-ai/schemastery']
  assert.equal(semver.satisfies('3.21.1-alpha.1', schemaRange), true)
  assert.equal(semver.satisfies('3.21.1-alpha.2', schemaRange), false)
  assert.equal(semver.satisfies('3.21.1-alpha.3', schemaRange), true)
  assert.equal(semver.satisfies('3.21.1-alpha.4', schemaRange), false)
  for (const [version, expected] of [
    ['', 'unknown'], ['broken', 'unknown'], ['0.2.2', 'verified'],
    ['0.2.2-rc.5', 'compatible-unverified'], ['0.2.3-alpha.4', 'compatible-unverified'],
    ['0.3.0-rc.2', 'compatible-unverified'], ['0.3.0-rc.3', 'compatible-unverified'], ['0.3.0-rc.4', 'compatible-unverified'],
    ['0.3.0-rc.5', 'compatible-unverified'], ['0.4.0-alpha.1', 'compatible-unverified'], ['0.4.0-rc.1', 'compatible-unverified'],
    ['0.3.0', 'unsupported'], ['0.4.0', 'unsupported'], ['0.4.0-alpha.2', 'unsupported'], ['0.4.0-rc.2', 'compatible-unverified'], ['0.4.0-rc.3', 'unsupported'], ['0.4.1-alpha.1', 'compatible-unverified'], ['0.4.1-alpha.2', 'compatible-unverified'], ['0.4.1-alpha.3', 'unsupported'], ['0.4.1', 'unsupported'],
  ]) {
    process.env.DSH_VERSION = version
    const env = envStatus(ctx)
    assert.equal(env.status, expected, version)
    assert.equal(env.verifiedOk, expected === 'verified')
    assert.equal(env.needsUpdate, expected === 'unsupported')
    assert.equal(semver.satisfies(version, range), ['verified', 'compatible-unverified'].includes(expected))
  }
  process.env.DSH_VERSION = '0.2.2'
  assert.equal(envStatus({}).reason, 'missing-api')
  assert.equal(envStatus({}).verifiedOk, false)
})

test('update requires strictly newer valid SemVer', () => {
  for (const [latest, local, expected] of [
    ['0.4.0', '0.4.1', false], ['0.4.1', '0.4.1+local', false],
    ['0.4.1-rc.10', '0.4.1-rc.4', true], ['0.4.1', '0.4.1-rc.4', true],
    ['0.4.2-rc..1', '0.4.1', false],
  ]) assert.equal(isNewerVersion(latest, local), expected)
})

test('package entry registers discovery and serves the panel without accounts', async t => {
  process.env.DSH_VERSION = '0.3.0-rc.4'
  const urls = []
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(url)
    return { ok: url.includes('registry.npmjs.org'), json: async () => ({ version: '0.3.9' }) }
  })
  const routes = new Map()
  let discover, adapter
  apply({
    inject() {},
    get: () => ({}),
    llm: {
      registerConfigurableProviders() {},
      registerAdapter(_, value) { adapter = value },
      registerModelDiscovery(ns, fn) { assert.equal(ns, 'workbuddy-provider'); discover = fn },
    },
    webServer: { register({ path, handler }) { routes.set(path, handler) } },
  }, { knownModels: ['workbuddy/demo'], defaultContextWindow: 999, maxTokens: 333 })
  assert.ok(adapter instanceof WorkBuddyAdapter)
  const [model] = await discover({ provider: 'workbuddy' })
  assert.equal(model.id, 'demo')
  assert.equal(model.contextWindow, 999)
  assert.equal(model.context.contextWindow, 999)
  assert.equal(model.maxTokens, 333)
  assert.equal(model.defaultMaxTokens, 333)
  assert.ok(routes.has('/api/workbuddy-credits'))
  let panel
  await routes.get('/api/dsh-workbuddy/panel')({ method: 'GET' }, {
    writeHead(code) { assert.equal(code, 200) }, end(data) { panel = JSON.parse(data) },
  })
  assert.equal(panel.ok, true)
  assert.equal(panel.env.status, 'compatible-unverified')
  assert.equal(panel.env.pluginOutdated, false)
  assert.equal(panel.capabilities.imageInput, false)
  assert.equal(urls.length, 2)
})

test('image bytes, signal, deduplication, offload and failed reads', async () => {
  const attachment = { attachmentId: 'a', mediaType: 'image/png', bytes: 3, width: 2, height: 1 }
  const block = { type: 'image', attachment }
  const messages = [{ role: 'user', content: [block, block, { ...block, offloaded: true, attachment: { attachmentId: 'b' } }] }]
  const signal = new AbortController().signal
  const calls = []
  const service = { async readImageRequest(...args) {
    calls.push(args)
    return { mediaType: 'image/webp', data: Uint8Array.of(1, 2, 3) }
  } }
  const adapter = new WorkBuddyAdapter({ dependencies: { resolveAttachments: () => service } })
  const parts = async () => serializeMessages({ messages }, await adapter.loadImages(messages, signal))[0].content
  const result = await parts()
  assert.deepEqual(calls, [[attachment, { width: 2, height: 1, maxBytes: 3, maxImageBytes: 3, imageTargetBytes: 3 }, signal]])
  assert.equal(result[0].image_url.url, 'data:image/webp;base64,AQID')
  assert.deepEqual(result[0], result[1])
  assert.match(result[2].text, /omitted/)
  service.readImageRequest = async () => { throw Error('missing') }
  assert.match((await parts())[0].text, /could not be loaded/)
})

test('host includes prereleases independently of npm strict peers', () => {
  process.env.DSH_VERSION = '0.2.4-beta.1'
  const range = pkg.peerDependencies['@deepseek-ai/dsh-llm']
  assert.equal(semver.satisfies(process.env.DSH_VERSION, range), false)
  assert.equal(envStatus(ctx).status, 'compatible-unverified')
  assert.equal(envStatus(ctx).verifiedOk, false)
})

test('only the active launcher and matching boot package identify the runtime', () => {
  const scope = path.join(home, 'launcher', 'node_modules', '@deepseek-ai')
  const manifest = (name, fields) => {
    const dir = path.join(scope, name)
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, 'package.json')
    fs.writeFileSync(file, JSON.stringify({name:'@deepseek-ai/' + name, ...fields}))
    return file
  }
  const version = '0.3.0-rc.4'
  const installAnchor = manifest('dsh', {version, dependencies:{'@deepseek-ai/dsh-app-boot':version}})
  const host = {...ctx, get:key => key === 'profileContext' ? {installAnchor} : undefined}
  delete process.env.DSH_VERSION
  manifest('dsh-app-boot', {version})
  assert.equal(envStatus(host).dsh, version)
  assert.equal(envStatus(host).status, 'compatible-unverified')
  assert.equal(envStatus(ctx).status, 'unknown')
  process.env.DSH_VERSION = '0.2.2'
  assert.equal(envStatus(host).verifiedOk, false)
  manifest('dsh-app-boot', {version:'0.2.2'})
  assert.equal(envStatus(host).status, 'unknown')
  delete process.env.DSH_VERSION
})

test('workspace detection requires the active CLI and its own local boot dependency', () => {
  const root = path.join(home, 'source')
  const version = '0.3.0-rc.4'
  const boot = '@deepseek-ai/dsh-app-boot'
  const manifest = (dir, name, extra = {}) => {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, version, ...extra }))
  }
  const cli = path.join(root, 'apps/cli')
  const runtime = path.join(root, 'packages/boot/app-boot')
  const project = path.join(root, 'apps/desktop/.desktop-build/development/project')
  const link = (parent, name, target) => {
    const at = path.join(parent, 'node_modules', name)
    fs.mkdirSync(path.dirname(at), { recursive: true })
    fs.symlinkSync(target, at, 'junction')
    return at
  }
  const installAnchor = path.join(link(project, '@deepseek-ai/dsh', cli), 'package.json')
  const host = { ...ctx, get: key => key === 'profileContext' ? { installAnchor } : undefined }
  const status = () => envStatus(host).status
  const unknown = () => assert.equal(status(), 'unknown')
  manifest(root, '@deepseek-ai/dsh-root', { private: true })
  fs.writeFileSync(path.join(root, 'pnpm-workspace.yaml'), 'packages: [apps/*, packages/*/*]')
  manifest(cli, '@deepseek-ai/dsh', { dependencies: { [boot]: 'workspace:*' } })
  manifest(runtime, boot)
  const dependency = link(cli, boot, runtime)
  unknown() // no boot visible from the Desktop install anchor
  const projected = link(project, boot, runtime)
  assert.equal(status(), 'compatible-unverified')
  assert.equal(envStatus(host).dsh, version)
  manifest(runtime, boot, { version: '0.2.2' })
  unknown()
  manifest(runtime, 'unrelated')
  unknown()
  manifest(runtime, boot)
  manifest(root, 'unrelated', { private: true })
  unknown()
  manifest(root, '@deepseek-ai/dsh-root', { private: true })
  const foreign = path.join(home, 'foreign')
  manifest(foreign, boot)
  fs.unlinkSync(projected)
  link(project, boot, foreign)
  unknown()
  fs.unlinkSync(projected)
  link(project, boot, runtime)
  fs.unlinkSync(dependency)
  unknown()
  link(cli, boot, foreign)
  unknown()
})
