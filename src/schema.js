import Schema from '@deepseek-ai/schemastery'
import { DEFAULT_PROMPT } from './defaults.js'

export { DEFAULT_PROMPT }

export const ConfigSchema = Schema.object({
  backend: Schema.object({
    baseUrl: Schema.string()
      .default('https://api.siliconflow.cn/v1/chat/completions')
      .description('OpenAI 兼容的视觉模型接口地址（硅基流动 / 自建网关均可）'),
    model: Schema.string()
      .default('Qwen/Qwen3-VL-32B-Instruct')
      .description('视觉模型 ID。省 token 建议换更小的 Qwen/Qwen3-VL-8B-Instruct，纯抄字可用 PaddlePaddle/PaddleOCR-VL-1.5'),
    apiKey: Schema.string()
      .default('')
      .description('API Key；留空时从 SILICONFLOW_API_KEY 环境变量或 ~/.dsh/siliconflow.key 读取'),
    prompt: Schema.string()
      .default(DEFAULT_PROMPT)
      .description('识图提示词，用于控制输出详略'),
    maxTokens: Schema.number()
      .default(512)
      .description('视觉模型输出 token 上限（越小越省）'),
    timeoutMs: Schema.number()
      .default(60000)
      .description('单张识图超时，单位毫秒'),
  }),
  maxImages: Schema.number()
    .default(3)
    .description('一条消息最多识图几张，超出部分忽略（省 token）'),
  defaults: Schema.object({
    groupEnabled: Schema.boolean()
      .default(false)
      .description('群聊识图总开关默认值（false = 群默认关，按群单独开）'),
    privateEnabled: Schema.boolean()
      .default(true)
      .description('私聊识图默认值'),
  }),
  bots: Schema.array(
    Schema.object({
      id: Schema.string()
        .description('QQ 号（kind=onebot）或官方机器人 AppID（kind=official）'),
      kind: Schema.union(['onebot', 'official'])
        .default('onebot')
        .description('onebot=个人 QQ 号（NapCat/OneBot）；official=QQ 官方机器人（AppID）'),
      name: Schema.string()
        .default('')
        .description('显示名（状态/日志里用），留空用 id'),
      groupEnabled: Schema.boolean()
        .description('该 bot 群聊识图默认开关；不填用 defaults.groupEnabled'),
      privateEnabled: Schema.boolean()
        .description('该 bot 私聊识图默认开关；不填用 defaults.privateEnabled'),
    }),
  )
    .default([])
    .description('登记的 QQAI 清单：每条一个 QQ 号或官方机器人 AppID；聊天指令的开关仍会实时覆盖'),
  commands: Schema.object({
    enable: Schema.array(Schema.string())
      .default(['开识图', '开启识图', '看图'])
      .description('开启识图的指令：群里 = 开本群，私聊 = 开私聊'),
    disable: Schema.array(Schema.string())
      .default(['关识图', '关闭识图', '不看了'])
      .description('关闭识图的指令：群里 = 关本群，私聊 = 关私聊'),
    enableAll: Schema.array(Schema.string())
      .default(['全开识图', '开全部识图'])
      .description('开启群聊识图总开关的指令（所有群都开）'),
    disableAll: Schema.array(Schema.string())
      .default(['全关识图', '关全部识图'])
      .description('关闭群聊识图总开关的指令（所有群都关）'),
    status: Schema.array(Schema.string())
      .default(['识图状态', '看识图状态'])
      .description('查看识图状态的指令'),
    requireOwner: Schema.boolean()
      .default(true)
      .description('只有主人（owner）能改开关；状态查询也按此限制'),
  }),
  stateDir: Schema.string()
    .default('')
    .description('开关状态落盘目录；留空用 ~/.dsh/dsh-qq-vision，按 selfId 分文件'),
})
