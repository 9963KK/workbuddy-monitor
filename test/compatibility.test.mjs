import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { WorkBuddyAdapter } from '../lib/adapter.js'
import { discoveryModels } from '../lib/host.js'
import { envStatus, isNewerVersion } from '../lib/version.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

test('manifest declares the current DSH line and records 0.3.0-rc.4 as verified', () => {
  assert.match(manifest.dsh.compatibility.dsh, />=0\.3\.0-rc\.4/)
  assert.match(manifest.dsh.compatibility.dsh, /<0\.4\.0-0/)
  assert.ok(manifest.dsh.compatibility.verified.includes('0.3.0-rc.4'))
  assert.match(manifest.peerDependencies['@deepseek-ai/dsh-llm'], />=0\.3\.0-rc\.4/)
  assert.match(manifest.peerDependencies['@deepseek-ai/dsh-llm'], /<0\.4\.0-0/)
})

test('0.3.0-rc.4 self-check passes when the host capabilities exist', () => {
  const previous = process.env.DSH_VERSION
  process.env.DSH_VERSION = '0.3.0-rc.4'
  try {
    const ctx = {
      llm: { registerAdapter() {}, registerConfigurableProviders() {} },
      webServer: { register() {} },
    }
    const status = envStatus(ctx)
    assert.equal(status.dsh, '0.3.0-rc.4')
    assert.equal(status.plugin, manifest.version)
    assert.equal(status.capabilities.ok, true)
    assert.equal(status.verifiedOk, true)
    assert.equal(status.needsUpdate, false)
    assert.equal(status.reason, '')
  } finally {
    if (previous === undefined) delete process.env.DSH_VERSION
    else process.env.DSH_VERSION = previous
  }
})

test('image request targets carry the current byte-budget fields and retain the legacy field', () => {
  const adapter = new WorkBuddyAdapter({
    connection: () => ({
      displayName: 'WorkBuddy',
      models: [{ id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash', contextWindow: 1000000, maxTokens: 128000 }],
      defaultContextWindow: 1000000,
      maxTokens: 128000,
    }),
  })
  const image = { attachmentId: 'a', mediaType: 'image/png', bytes: 12345, width: 640, height: 480 }
  assert.deepEqual(adapter.imageRequestTarget('workbuddy', 'deepseek-v4.1-flash', image), {
    width: 640,
    height: 480,
    maxImageBytes: 12345,
    imageTargetBytes: 12345,
    maxBytes: 12345,
  })
})

test('update hint compares versions instead of reporting a local newer build as outdated', () => {
  assert.equal(isNewerVersion('0.4.0', '0.4.1'), false)
  assert.equal(isNewerVersion('0.4.2', '0.4.1'), true)
  assert.equal(isNewerVersion('0.4.1', '0.4.1'), false)
  assert.equal(isNewerVersion('0.3.0-rc.4', '0.3.0-rc.2'), true)
  assert.equal(isNewerVersion('0.3.0', '0.3.0-rc.4'), true)
  assert.equal(isNewerVersion('not-a-version', '0.4.1'), false)
})

test('model discovery emits the fields DSH 0.3 accepts', () => {
  const [model] = discoveryModels([{
    id: 'deepseek-v4.1-flash',
    name: 'DeepSeek-V4.1-Flash',
    inputModalities: ['text', 'image'],
    contextWindow: 1000000,
    maxTokens: 128000,
  }])
  assert.equal(model.id, 'deepseek-v4.1-flash')
  assert.deepEqual(model.inputModalities, ['text', 'image'])
  assert.equal(model.contextWindow, 1000000)
  assert.equal(model.maxTokens, 128000)
})
