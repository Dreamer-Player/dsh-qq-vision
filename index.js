/**
 * dsh-qq-vision —— QQ 识图插件（Host 半区）。
 *
 * 它自己不连 OneBot WebSocket，而是把一个 `qqVision` 服务挂到 Cordis 上下文上，
 * 供 dsh-qq-onebot（或任何 OneBot 接入层）注入后调用。这样：
 *   - 一台 NapCat 的 WS 仍然只被 dsh-qq-onebot 连着，不会抢消息；
 *   - 识图逻辑独立成包，可单独安装 / 卸载 / 升级；
 *   - 接入层只需「注入一个服务 + 调两个方法」的最小钩子（见 README）。
 *
 * 配置分两层：cordis 配置（默认值）+ ~/.dsh/dsh-qq-vision/settings.json（面板里保存的覆盖）。
 * 侧栏面板通过 /api/qq-vision 读取和保存，保存后热加载，不用重启宿主。
 *
 * 核心逻辑（createQqVision）不依赖 Cordis，可直接
 *   import { createQqVision } from 'dsh-qq-vision'
 * 拿来做纯函数式接入，方便测试和复用。
 */
import { ConfigSchema } from './src/schema.js'
import { createQqVision } from './src/vision.js'
import { effectiveConfig, loadSettings, saveSettings, settingsPath } from './src/store.js'
import { resolveStateDir } from './src/state.js'

export const name = 'dsh-qq-vision'
export const Config = ConfigSchema

const PREFIX = '/api/qq-vision'

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('content-length', Buffer.byteLength(payload))
  res.end(payload)
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 1024 * 1024) throw new Error('请求体过大')
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  return raw ? JSON.parse(raw) : {}
}

/** 只接受面板认识、且值类型正确的字段，避免把任意 JSON 灌进设置文件。 */
function sanitizePatch(body) {
  const clean = {}
  if (!body || typeof body !== 'object') return clean

  if (Array.isArray(body.bots)) {
    clean.bots = body.bots
      .map((b) => ({
        id: String(b?.id ?? '').trim(),
        kind: b?.kind === 'official' ? 'official' : 'onebot',
        name: String(b?.name ?? '').trim(),
        ...(typeof b?.groupEnabled === 'boolean' ? { groupEnabled: b.groupEnabled } : {}),
        ...(typeof b?.privateEnabled === 'boolean' ? { privateEnabled: b.privateEnabled } : {}),
      }))
      .filter((b) => b.id)
  }

  if (body.commands && typeof body.commands === 'object') {
    const commands = {}
    for (const key of ['enable', 'disable', 'enableAll', 'disableAll', 'status']) {
      if (key in body.commands) {
        commands[key] = Array.isArray(body.commands[key])
          ? body.commands[key].map((x) => String(x ?? '').trim()).filter(Boolean)
          : []
      }
    }
    if ('requireOwner' in body.commands) commands.requireOwner = body.commands.requireOwner !== false
    clean.commands = commands
  }

  if (body.defaults && typeof body.defaults === 'object') {
    clean.defaults = {
      groupEnabled: !!body.defaults.groupEnabled,
      privateEnabled: !!body.defaults.privateEnabled,
    }
  }

  if (body.backend && typeof body.backend === 'object') {
    const backend = {}
    if ('baseUrl' in body.backend) backend.baseUrl = String(body.backend.baseUrl ?? '').trim()
    if ('model' in body.backend) backend.model = String(body.backend.model ?? '').trim()
    if ('prompt' in body.backend) backend.prompt = String(body.backend.prompt ?? '')
    if ('maxTokens' in body.backend) backend.maxTokens = Number(body.backend.maxTokens) || 512
    if ('timeoutMs' in body.backend) backend.timeoutMs = Number(body.backend.timeoutMs) || 60000
    // 空串 = 不改动：避免面板留空把已有 key 清掉
    const apiKey = String(body.backend.apiKey ?? '').trim()
    if (apiKey) backend.apiKey = apiKey
    clean.backend = backend
  }

  if ('maxImages' in body) clean.maxImages = Number(body.maxImages) || 3
  return clean
}

export function apply(ctx, config) {
  const logger = ctx.logger ?? console
  const stateDir = String(config?.stateDir ?? '')

  const deps = { logger, fetch: globalThis.fetch }
  const loadSpec = () => effectiveConfig(config ?? {}, loadSettings(stateDir))
  let current = createQqVision(loadSpec(), deps)

  function publicView() {
    const spec = loadSpec()
    return {
      backend: {
        baseUrl: spec.backend?.baseUrl ?? '',
        model: spec.backend?.model ?? '',
        maxTokens: spec.backend?.maxTokens ?? 512,
        timeoutMs: spec.backend?.timeoutMs ?? 60000,
        prompt: spec.backend?.prompt ?? '',
        apiKeySet: Boolean(spec.backend?.apiKey),
      },
      maxImages: spec.maxImages ?? 3,
      defaults: spec.defaults ?? {},
      commands: spec.commands ?? {},
      bots: current.listBots(),
      paths: {
        settings: settingsPath(stateDir),
        stateDir: resolveStateDir(stateDir),
      },
    }
  }

  function reload() {
    current = createQqVision(loadSpec(), deps)
    return current
  }

  // 稳定的外观对象：方法转发给当前实例，面板保存后只需换掉 current。
  const service = {
    shouldDescribe: (arg) => current.shouldDescribe(arg),
    describeImages: (images, arg) => current.describeImages(images, arg),
    handleCommand: (text, arg) => current.handleCommand(text, arg),
    getState: (botId) => current.getState(botId),
    listBots: () => current.listBots(),
    reload,
  }

  // 把服务挂到上下文上：接入层 `inject: ['qqVision']` 后即可 `ctx.qqVision.*`。
  // ctx.provide 已随本插件 fiber 生命周期自动注销，无需再手动 dispose。
  ctx.provide('qqVision', service)

  logger.info?.('[dsh-qq-vision] 已加载：识图服务 qqVision 可用（默认不接任何机器人，等接入层调用）')

  // 侧栏面板用的同源 HTTP 接口；没装 webServer（极简宿主）就跳过。
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scoped) => {
      scoped.effect(() => scoped.webServer.register({
        kind: 'prefix',
        path: PREFIX,
        auth: 'required',
        handler: async (req, res) => {
          const url = new URL(req.url ?? '/', 'http://localhost')
          const action = url.pathname.slice(PREFIX.length).replace(/^\/+/, '')
          try {
            if (req.method === 'GET' && (action === 'config' || action === '')) {
              return sendJson(res, 200, publicView())
            }
            if (req.method === 'POST' && action === 'config') {
              const body = await readBody(req)
              saveSettings(stateDir, sanitizePatch(body))
              reload()
              return sendJson(res, 200, publicView())
            }
            return sendJson(res, 404, { error: 'unknown action' })
          } catch (err) {
            logger.warn?.(`[dsh-qq-vision] 面板接口失败: ${err?.message ?? err}`)
            return sendJson(res, 500, { error: String(err?.message ?? err) })
          }
        },
      }), 'dsh-qq-vision panel routes')
    })
  }
}

// 直接导入路径（不经过 Cordis）：`import { createQqVision } from 'dsh-qq-vision'`
export { createQqVision, DEFAULT_CONFIG } from './src/vision.js'
export { ConfigSchema } from './src/schema.js'
