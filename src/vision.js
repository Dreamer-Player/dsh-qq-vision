import { describeImage } from './backend.js'
import { loadState, saveState } from './state.js'
import { matchCommand, triggerList } from './commands.js'
import { normalizeBots, findBot } from './bots.js'
import { DEFAULT_CONFIG } from './defaults.js'

export { DEFAULT_CONFIG }

/**
 * 创建「QQ 识图」核心对象。不依赖 Cordis，可脱离 DSH 直接 import 使用。
 *
 * config：完整或部分配置（缺项用 DEFAULT_CONFIG 补），其中的 `bots` 是登记清单。
 * deps：{ logger?, fetch?, stateDir? } 可选注入，方便测试与多进程部署。
 *
 * 所有方法里的 `botId` 既是「QQ 号」（OneBot/NapCat）也可能是「官方机器人 AppID」，
 * 与 config.bots 里的 id 对应；未登记的 bot 自动回落全局 defaults。
 */
export function createQqVision(config = {}, deps = {}) {
  const logger = deps.logger ?? console
  const fetchImpl = deps.fetch ?? globalThis.fetch

  const backend = { ...DEFAULT_CONFIG.backend, ...(config.backend ?? {}) }
  const defaults = { ...DEFAULT_CONFIG.defaults, ...(config.defaults ?? {}) }
  const commands = { ...DEFAULT_CONFIG.commands, ...(config.commands ?? {}) }
  const bots = normalizeBots(config.bots)
  const maxImages = Math.max(1, Math.min(8, Number(config.maxImages) || DEFAULT_CONFIG.maxImages))
  const stateDir = String(deps.stateDir ?? config.stateDir ?? DEFAULT_CONFIG.stateDir ?? '').trim()

  function botOf(botId) {
    return findBot(bots, botId)
  }

  /** 显示名：登记了用 name，否则回落到 id。 */
  function botLabel(botId) {
    const bot = botOf(botId)
    if (bot?.name) return bot.name
    return String(botId ?? '').trim() || 'default'
  }

  function stateOf(botId) {
    const bot = botOf(botId)
    return loadState(stateDir, botId, {
      groupEnabled: typeof bot?.groupEnabled === 'boolean' ? bot.groupEnabled : defaults.groupEnabled,
      privateEnabled: typeof bot?.privateEnabled === 'boolean' ? bot.privateEnabled : defaults.privateEnabled,
    })
  }

  function isGroupEnabled(state, gid) {
    const key = String(gid ?? '')
    if (key && Object.prototype.hasOwnProperty.call(state.group.groups, key)) {
      return state.group.groups[key]
    }
    return state.group.enabled
  }

  function normalizeImages(images) {
    if (!Array.isArray(images)) return []
    return images
      .map((x) => {
        if (typeof x === 'string') return x.trim()
        if (x && typeof x === 'object') return String(x.url ?? x.file ?? x.path ?? '').trim()
        return ''
      })
      .filter(Boolean)
      .slice(0, maxImages)
  }

  /**
   * 当前这条消息要不要识图（按 botId 隔离：群聊看总开关 + 本群覆盖，私聊看私聊开关）。
   */
  function shouldDescribe({ botId, peerId, isGroup }) {
    const state = stateOf(botId)
    return isGroup ? isGroupEnabled(state, peerId) : state.private.enabled
  }

  /**
   * 把一批图片交给视觉模型，返回拼接好的简短文字；识别关闭 / 没图 / 全失败时返回 null。
   */
  async function describeImages(images, { botId, peerId, isGroup }) {
    if (!shouldDescribe({ botId, peerId, isGroup })) return null
    const imgs = normalizeImages(images)
    if (imgs.length === 0) return null

    const texts = []
    for (const img of imgs) {
      const r = await describeImage(backend, img, { fetchImpl, logger })
      if (r.ok) texts.push(r.text)
      else logger?.warn?.(`[dsh-qq-vision] 识图失败: ${r.error}`)
    }
    if (texts.length === 0) return null
    if (texts.length === 1) return `[识图] ${texts[0]}`
    return texts.map((t, i) => `[图${i + 1}] ${t}`).join('\n')
  }

  function statusText(state, { botId, peerId, isGroup, groupName }) {
    const lines = [`『识图状态（${botLabel(botId)}）』`]
    lines.push(`私聊：${state.private.enabled ? '开启' : '关闭'}`)
    lines.push(`群聊总开关：${state.group.enabled ? '开启' : '关闭'}`)
    if (isGroup && peerId) {
      const label = groupName ? `${groupName}（${peerId}）` : String(peerId)
      lines.push(`本群 ${label}：${isGroupEnabled(state, peerId) ? '识图开启' : '识图关闭'}`)
    }
    const all = [
      ...triggerList(commands.enable),
      ...triggerList(commands.disable),
      ...triggerList(commands.enableAll),
      ...triggerList(commands.disableAll),
      ...triggerList(commands.status),
    ]
    lines.push(`指令：${all.join(' / ')}`)
    return lines.join('\n')
  }

  /**
   * 处理识图开关指令。命中返回要发给用户的回复文本；没命中返回 null。
   */
  function handleCommand(text, { botId, peerId, isGroup, isOwner, groupName }) {
    const cmd = matchCommand(text, commands)
    if (!cmd) return null
    if (commands.requireOwner !== false && isOwner !== true) {
      return '『只有主人能改识图开关』'
    }

    const state = stateOf(botId)
    const gid = String(peerId ?? '')

    switch (cmd) {
      case 'enable':
        if (isGroup) {
          state.group.groups[gid] = true
          saveState(stateDir, state)
          return '『本群识图已开』'
        }
        state.private.enabled = true
        saveState(stateDir, state)
        return '『私聊识图已开』'
      case 'disable':
        if (isGroup) {
          state.group.groups[gid] = false
          saveState(stateDir, state)
          return '『本群识图已关』'
        }
        state.private.enabled = false
        saveState(stateDir, state)
        return '『私聊识图已关』'
      case 'enableAll':
        state.group.enabled = true
        saveState(stateDir, state)
        return '『群聊识图总开关已开（所有群默认识图）』'
      case 'disableAll':
        state.group.enabled = false
        saveState(stateDir, state)
        return '『群聊识图总开关已关』'
      case 'status':
        return statusText(state, { botId, peerId, isGroup, groupName })
      default:
        return null
    }
  }

  return {
    shouldDescribe,
    describeImages,
    handleCommand,
    /** 读某个 QQAI 的当前开关状态（调试用）。 */
    getState(botId) {
      return stateOf(botId)
    },
    /** 当前登记的 QQAI 清单（归一化后）。 */
    listBots() {
      return bots
    },
  }
}
