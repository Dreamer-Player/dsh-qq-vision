import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolveStateDir } from './state.js'

/**
 * 面板保存的「设置覆盖」落盘为 <stateDir>/settings.json。
 *
 * 分层：cordis 配置（cordis.patch.yml）= 默认值，settings.json = 面板里改出来的覆盖。
 * 两者合并后才是 createQqVision 实际用的配置；改完立刻热加载，不用重启宿主。
 */

export function settingsPath(stateDir) {
  return join(resolveStateDir(stateDir), 'settings.json')
}

function isObj(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

/** 读 settings.json；不存在或损坏都返回空对象。 */
export function loadSettings(stateDir) {
  try {
    const file = settingsPath(stateDir)
    if (!existsSync(file)) return {}
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    return isObj(raw) ? raw : {}
  } catch {
    return {}
  }
}

/** 把 patch 合并进旧 settings 并落盘，返回新的 settings。 */
export function saveSettings(stateDir, patch = {}) {
  const current = loadSettings(stateDir)
  const next = mergeSettings(current, patch)
  mkdirSync(resolveStateDir(stateDir), { recursive: true })
  writeFileSync(settingsPath(stateDir), `${JSON.stringify(next, null, 2)}\n`, 'utf8')
  return next
}

export function mergeSettings(base = {}, patch = {}) {
  const out = { ...base }
  if (isObj(patch.backend)) out.backend = { ...(isObj(base.backend) ? base.backend : {}), ...patch.backend }
  if (isObj(patch.defaults)) out.defaults = { ...(isObj(base.defaults) ? base.defaults : {}), ...patch.defaults }
  if (isObj(patch.commands)) {
    const merged = { ...(isObj(base.commands) ? base.commands : {}) }
    for (const key of ['enable', 'disable', 'enableAll', 'disableAll', 'status']) {
      if (key in patch.commands) {
        merged[key] = Array.isArray(patch.commands[key]) ? patch.commands[key].map((x) => String(x ?? '').trim()).filter(Boolean) : []
      }
    }
    if ('requireOwner' in patch.commands) merged.requireOwner = patch.commands.requireOwner !== false
    out.commands = merged
  }
  if (Array.isArray(patch.bots)) out.bots = patch.bots.map((b) => ({ ...b }))
  if ('maxImages' in patch) out.maxImages = patch.maxImages
  return out
}

/** cordis 配置（默认值）+ settings.json（覆盖）→ 实际生效的配置。 */
export function effectiveConfig(base = {}, settings = {}) {
  return {
    ...base,
    backend: { ...(isObj(base.backend) ? base.backend : {}), ...(isObj(settings.backend) ? settings.backend : {}) },
    defaults: { ...(isObj(base.defaults) ? base.defaults : {}), ...(isObj(settings.defaults) ? settings.defaults : {}) },
    commands: { ...(isObj(base.commands) ? base.commands : {}), ...(isObj(settings.commands) ? settings.commands : {}) },
    bots: Array.isArray(settings.bots) ? settings.bots : Array.isArray(base.bots) ? base.bots : [],
    maxImages: settings.maxImages ?? base.maxImages,
  }
}
