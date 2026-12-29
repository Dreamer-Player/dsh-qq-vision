import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * 每个 QQAI（botId = QQ 号或官方机器人 AppID）一份开关状态，
 * 落盘为 <stateDir>/<botId>.json：
 *
 *   {
 *     "id": "1234567890",
 *     "group":   { "enabled": false, "groups": { "123456": true } },
 *     "private": { "enabled": true }
 *   }
 *
 * 群里「本群开关」覆盖在 group.groups[群号] 上；group.enabled 是群聊总开关。
 */

export function resolveStateDir(stateDir) {
  const dir = String(stateDir ?? '').trim()
  if (dir) return dir
  if (process.env.DSH_HOME) return join(process.env.DSH_HOME, 'dsh-qq-vision')
  return join(homedir(), '.dsh', 'dsh-qq-vision')
}

export function stateKey(botId) {
  const key = String(botId ?? '').trim()
  return key || 'default'
}

function normalizeState(raw, botId, defaults) {
  const g = raw?.group ?? {}
  const p = raw?.private ?? {}
  const groups = {}
  if (g.groups && typeof g.groups === 'object') {
    for (const [k, v] of Object.entries(g.groups)) groups[String(k)] = v === true
  }
  return {
    id: stateKey(botId),
    group: {
      enabled: typeof g.enabled === 'boolean' ? g.enabled : !!defaults.groupEnabled,
      groups,
    },
    private: {
      enabled: typeof p.enabled === 'boolean' ? p.enabled : !!defaults.privateEnabled,
    },
  }
}

export function loadState(stateDir, botId, defaults) {
  const file = join(resolveStateDir(stateDir), `${stateKey(botId)}.json`)
  let raw = null
  try {
    if (existsSync(file)) raw = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    raw = null
  }
  return normalizeState(raw, botId, defaults)
}

export function saveState(stateDir, state) {
  const dir = resolveStateDir(stateDir)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${stateKey(state.id)}.json`)
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
}
