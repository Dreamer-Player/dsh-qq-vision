import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * 视觉后端：把「图片输入」交给一个 OpenAI 兼容的视觉模型，返回简短文字。
 *
 * 图片输入支持四种形态（与 OneBot CQ 段 / dsh-qq-onebot 的下载结果对齐）：
 *   - http(s):// 图片 URL —— 直接透传给模型
 *   - data:image/...;base64,... —— 直接透传
 *   - base64://... —— OneBot CQ 图片的 file 形态，解码后转 data URL
 *   - 本地绝对路径 —— 读文件后转 data URL
 */

/** 按魔数猜 MIME；PNG / JPEG / GIF / WebP / BMP 之外一律按 JPEG。 */
function detectMime(buf) {
  if (!buf || buf.length < 2) return 'image/jpeg'
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length >= 6 && buf.slice(0, 4).toString('latin1') === 'GIF8') return 'image/gif'
  if (buf.length >= 12 && buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'image/bmp'
  return 'image/jpeg'
}

function extMime(path) {
  const lower = String(path).toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.gif')) return 'image/gif'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.bmp')) return 'image/bmp'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  return ''
}

function bufToDataUrl(buf) {
  return `data:${detectMime(buf)};base64,${buf.toString('base64')}`
}

/** 解析 API Key：显式配置 → 环境变量 → 密钥文件。 */
export async function resolveApiKey(backend = {}) {
  const explicit = String(backend.apiKey ?? '').trim()
  if (explicit) return explicit
  const env = process.env.SILICONFLOW_API_KEY ?? process.env.QQ_VISION_API_KEY
  if (env) return String(env).trim()
  const candidates = []
  if (process.env.DSH_HOME) candidates.push(join(process.env.DSH_HOME, 'siliconflow.key'))
  candidates.push(join(homedir(), '.dsh', 'siliconflow.key'))
  for (const path of candidates) {
    try {
      const key = (await readFile(path, 'utf8')).trim()
      if (key) return key
    } catch {
      /* 尝试下一个候选路径 */
    }
  }
  return ''
}

/** 把任意图片输入归一化成 OpenAI 兼容的 image_url 内容块。 */
async function imageToContentPart(image) {
  const src = String(image ?? '').trim()
  if (!src) return null
  if (/^https?:\/\//i.test(src) || src.startsWith('data:')) {
    return { type: 'image_url', image_url: { url: src } }
  }
  if (src.startsWith('base64://')) {
    const raw = src.slice('base64://'.length)
    try {
      return { type: 'image_url', image_url: { url: bufToDataUrl(Buffer.from(raw, 'base64')) } }
    } catch {
      return null
    }
  }
  // 本地路径
  try {
    const buf = await readFile(src)
    const mime = extMime(src) || detectMime(buf)
    return { type: 'image_url', image_url: { url: `data:${mime};base64,${buf.toString('base64')}` } }
  } catch {
    return null
  }
}

/**
 * 识别单张图片。返回 { ok: true, text } 或 { ok: false, error }。
 */
export async function describeImage(backend = {}, image, { fetchImpl, logger } = {}) {
  const fetch = fetchImpl ?? globalThis.fetch
  const baseUrl = String(backend.baseUrl ?? '').trim()
  const model = String(backend.model ?? '').trim()
  if (!baseUrl || !model) return { ok: false, error: '未配置视觉模型接口地址或模型 ID' }

  const part = await imageToContentPart(image)
  if (!part) return { ok: false, error: '图片内容不可用（空、格式不支持或文件读不到）' }

  const key = await resolveApiKey(backend)
  if (!key) return { ok: false, error: '未配置 API Key（backend.apiKey / SILICONFLOW_API_KEY / ~/.dsh/siliconflow.key）' }

  const maxTokens = Math.min(4096, Math.max(16, Number(backend.maxTokens) || 512))
  const timeoutMs = Math.max(5000, Number(backend.timeoutMs) || 60000)
  const prompt = String(backend.prompt ?? '').trim() || '请用一两句中文简要描述这张图片，图里的文字尽量完整抄出来。'

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  timer.unref?.()
  try {
    const resp = await fetch(baseUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, part] }],
        max_tokens: maxTokens,
        temperature: 0.2,
      }),
      signal: controller.signal,
    })
    let data
    try {
      data = await resp.json()
    } catch {
      return { ok: false, error: `视觉模型 HTTP ${resp.status}（响应不是 JSON）` }
    }
    if (!resp.ok) {
      return { ok: false, error: `视觉模型 HTTP ${resp.status}：${JSON.stringify(data).slice(0, 300)}` }
    }
    const text = data?.choices?.[0]?.message?.content
    return typeof text === 'string' && text.trim()
      ? { ok: true, text: text.trim() }
      : { ok: false, error: '视觉模型未返回内容' }
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err).slice(0, 300) }
  } finally {
    clearTimeout(timer)
  }
}
