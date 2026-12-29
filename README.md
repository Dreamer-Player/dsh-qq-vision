# dsh-qq-vision

给 QQ 聊天加「识图」，省 token、可多 bot 单独控制。

- 收到 QQ 图片 → 交给**便宜视觉模型**（默认硅基流动 `Qwen/Qwen3-VL-32B-Instruct`）→ 输出一两句中文 + 图内文字 → 注入主模型。
- 主模型**只看文字、不碰原图**，token 消耗大幅下降；纯文本主模型也能看图。
- 每个 QQAI（按 `botId` = QQ 号或官方机器人 AppID）一份独立开关：**群聊 / 私聊分开**，指令可自定义。

底层不连 NapCat，而是把一个 `qqVision` 服务挂到 Cordis 上，供 `dsh-qq-onebot` 调用——**一台 NapCat 的 WebSocket 仍然只被 `dsh-qq-onebot` 连着，不抢消息**。

## 架构

```
QQ 图片消息
   └─ dsh-qq-onebot（已有，负责收图/下载）
        └─ 调用 ctx.qqVision.describeImages(...)   ← 最小钩子
             └─ dsh-qq-vision：便宜视觉模型 → 简短文字
                  └─ 文字注入主模型上下文
```

## 安装

```powershell
# 完全退出 DSH 后：
dsh plugin --profile desktop add "D:\path\to\dsh-qq-vision"
```

安装后它在 **设置 → 插件** 里可见，但**不会自动接任何机器人**（默认只是加载、挂好服务），所以装进现有 profile 是安全的。

## 侧栏面板（可视化配置）

装好并启用后，**左侧栏会出现「QQ 识图」图标**（设置页里也有入口）。点开可以：

- **QQAI 账号**：添加 / 删除账号，每条填 **QQ 号** 或 **官方机器人 AppID**、类型、名字，以及该账号自己的群聊 / 私聊默认开关；
- **开关指令**：五组触发词（开 / 关 / 全开 / 全关 / 状态）+「只有主人能改」；
- **默认开关 / 视觉模型**：群聊私聊默认、`maxImages`、模型接口、模型名、API Key、`maxTokens`、超时、提示词。

点 **保存** 后立即热加载，不用重启宿主。面板保存的内容落在 `~/.dsh/dsh-qq-vision/settings.json`，**覆盖** cordis 配置里的同名项。

## 配置

配置分两层：cordis 配置（`cordis.patch.yml`，默认值）+ `settings.json`（面板里保存的覆盖）。全部项见 `cordis.patch.yml` 与 `src/schema.js`，常用几项：

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `backend.baseUrl` | 硅基流动 | OpenAI 兼容视觉接口地址 |
| `backend.model` | `Qwen/Qwen3-VL-32B-Instruct` | 省 token 换 `Qwen/Qwen3-VL-8B-Instruct`；纯抄字用 `PaddlePaddle/PaddleOCR-VL-1.5` |
| `backend.apiKey` | 空 | 留空读 `SILICONFLOW_API_KEY` 或 `~/.dsh/siliconflow.key` |
| `backend.maxTokens` | 512 | 视觉模型输出上限，越小越省 |
| `maxImages` | 3 | 一条消息最多识图几张 |
| `defaults.groupEnabled` | `false` | 群聊识图总开关默认值 |
| `defaults.privateEnabled` | `true` | 私聊识图默认值 |
| `bots` | `[]` | 登记的 QQAI 清单（QQ 号 / 官方 AppID），见下 |
| `commands.*` | 见下 | 五组触发指令，改配置即可自定义 |

默认指令（可自定义）：

| 指令 | 作用 |
| --- | --- |
| `开识图` / `关识图` | 群里 = 开/关本群，私聊 = 开/关私聊 |
| `全开识图` / `全关识图` | 开/关群聊总开关（所有群） |
| `识图状态` | 查看当前开关 |

只有主人能改（`commands.requireOwner: true`）。

开关状态落盘在 `~/.dsh/dsh-qq-vision/<botId>.json`（`stateDir` 可改），手改后下次消息即时生效。

## 登记 QQAI（bots 清单）

想「多个 QQAI 单独控制」，就在配置里把它们登记出来——每条一个 **QQ 号**（NapCat/OneBot）或**官方机器人 AppID**：

```yaml
bots:
  - id: '1234567890'        # QQ 号（kind=onebot，默认）
    kind: onebot
    name: 小明
    privateEnabled: true
  - id: '1024xxxx'          # 官方机器人 AppID
    kind: official
    name: 官方机器人
    groupEnabled: false
```

- `id`：QQ 号或官方机器人 AppID，必填。
- `kind`：`onebot`（个人 QQ 号）或 `official`（官方机器人），默认 `onebot`。
- `name`：显示名，状态/日志里用，留空用 id。
- `groupEnabled` / `privateEnabled`：该 bot 自己的默认开关，不填继承全局 `defaults.*`。

登记后，`describeImages` / `shouldDescribe` / `handleCommand` 传的 `botId` 就是这里的 `id`；聊天指令的开关仍会实时覆盖（落在状态文件里）。没登记的 bot 也能用，只是走全局默认。

## 最小接入钩子（接入层改动）

> 本插件做好后**默认不接你的 bot**。等你哪天想启用，改 `dsh-qq-onebot` 两处即可。

**① 注入服务** —— `dsh-qq-onebot/src/index.js`：

```js
export const inject = ['agents', 'qqVision']
```

在 `apply(ctx, config)` 里拿到服务：

```js
const vision = ctx.qqVision   // 若某 profile 没装本插件则为 undefined，记得判空
```

**② 识图** —— `inbound.js` 原来的「图片」段（约 1122–1265 行）替换成：

```js
// 原来的 visionOn / imagePaths 下载逻辑可保留（拿到 info.images 或本地路径均可）
const desc = vision
  ? await vision.describeImages(info.images, { botId: selfId, peerId: String(peerId), isGroup })
  : null
if (desc) {
  parts.push(desc)
} else if (!vision || info.images.length === 0) {
  // 没装本插件时的旧行为（回退）
}
```

**③ 开关指令** —— 在你处理本地指令的那段逻辑最前面加一句：

```js
const reply = vision?.handleCommand(info.text, {
  botId: selfId,            // 官方机器人接入时换成 AppID
  peerId: String(peerId),
  isGroup,
  isOwner: ownerInfo.isOwner,
})
if (reply) { await send(record, reply); return true }
```

> 也可以不走 Cordis 注入，直接 `import { createQqVision } from 'dsh-qq-vision'` 拿核心对象（纯函数，不依赖 Cordis）。

## 省 token 怎么省的

1. 主模型全程不接收图片，只收到几十到一两百 token 的识别文字。
2. 视觉模型输出用 `maxTokens` 封顶（默认 512，可再调小）。
3. 单条最多 `maxImages` 张（默认 3）。
4. 视觉模型在硅基流动等平台单独、低价计费，不与主模型抢上下文窗口。

## 目录

| 文件 | 作用 |
| --- | --- |
| `index.js` | Host 插件入口：注册 Config、挂 `qqVision` 服务、面板 HTTP 接口 |
| `client.js` | 浏览器端：侧栏图标 + 配置面板（React） |
| `src/vision.js` | 核心工厂 `createQqVision`（可脱离 DSH 直接 import） |
| `src/backend.js` | 视觉模型调用（http / base64:// / data: / 本地路径） |
| `src/state.js` | 按 botId 的开关状态落盘 |
| `src/bots.js` | QQAI 清单（QQ 号 / 官方 AppID）的归一化与查找 |
| `src/store.js` | 面板设置存储（`settings.json`）与配置合并 |
| `src/commands.js` | 指令匹配 |
| `src/schema.js` | Config schema |
| `src/defaults.js` | 默认配置与提示词 |

## 许可证

MIT，见 [LICENSE](LICENSE)。
