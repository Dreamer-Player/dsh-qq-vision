/**
 * 默认配置与提示词。schema.js 和 vision.js 共用，避免互相 import 造成环。
 */

export const DEFAULT_PROMPT = [
  '请用一两句中文简要描述这张图片：主体是什么、有什么关键信息。',
  '如果图里有文字，把文字尽量完整、按原样抄出来。',
  '不要展开、不要评价、不要用 Markdown。',
].join('')

export const DEFAULT_CONFIG = {
  backend: {
    baseUrl: 'https://api.siliconflow.cn/v1/chat/completions',
    model: 'Qwen/Qwen3-VL-32B-Instruct',
    apiKey: '',
    prompt: DEFAULT_PROMPT,
    maxTokens: 512,
    timeoutMs: 60000,
  },
  maxImages: 3,
  defaults: {
    groupEnabled: false,
    privateEnabled: true,
  },
  bots: [],
  commands: {
    enable: ['开识图', '开启识图', '看图'],
    disable: ['关识图', '关闭识图', '不看了'],
    enableAll: ['全开识图', '开全部识图'],
    disableAll: ['全关识图', '关全部识图'],
    status: ['识图状态', '看识图状态'],
    requireOwner: true,
  },
  stateDir: '',
}
