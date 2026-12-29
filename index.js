/**
 * dsh-qq-vision —— QQ 识图插件（Host 半区）。
 *
 * 它自己不连 OneBot WebSocket，而是把一个 `qqVision` 服务挂到 Cordis 上下文上，
 * 供 dsh-qq-onebot（或任何 OneBot 接入层）注入后调用。这样：
 *   - 一台 NapCat 的 WS 仍然只被 dsh-qq-onebot 连着，不会抢消息；
 *   - 识图逻辑独立成包，可单独安装 / 卸载 / 升级；
 *   - 接入层只需「注入一个服务 + 调两个方法」的最小钩子（见 README）。
 *
 * 核心逻辑（createQqVision）不依赖 Cordis，可直接
 *   import { createQqVision } from 'dsh-qq-vision'
 * 拿来做纯函数式接入，方便测试和复用。
 */
import { ConfigSchema } from './src/schema.js'
import { createQqVision } from './src/vision.js'

export const name = 'dsh-qq-vision'
export const Config = ConfigSchema

export function apply(ctx, config) {
  const logger = ctx.logger ?? console
  const vision = createQqVision(config, {
    logger,
    fetch: globalThis.fetch,
  })

  // 把服务挂到上下文上：接入层 `inject: ['qqVision']` 后即可 `ctx.qqVision.*`。
  // ctx.provide 已随本插件 fiber 生命周期自动注销，无需再手动 dispose。
  ctx.provide('qqVision', vision)

  logger.info('[dsh-qq-vision] 已加载：识图服务 qqVision 可用（默认不接任何机器人，等接入层调用）')
}

// 直接导入路径（不经过 Cordis）：`import { createQqVision } from 'dsh-qq-vision'`
export { createQqVision, DEFAULT_CONFIG } from './src/vision.js'
export { ConfigSchema } from './src/schema.js'
