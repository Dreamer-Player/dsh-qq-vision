# QQ 识图

给 QQ 聊天加「识图」：收到图片时，不把原图塞给主模型，而是先交给一个便宜的视觉模型（默认硅基流动 `Qwen/Qwen3-VL-32B-Instruct`）转成一两句中文 + 完整抄出的图内文字，再把这段简短文字注入主模型。主模型自始至终看不到原图，token 消耗大幅下降，纯文本主模型（如 deepseek-flash）也能「看图」。

## 它提供什么

- 一个 Cordis 服务 `qqVision`，供 `dsh-qq-onebot`（或任何 OneBot 接入层）注入调用。
- 一个**侧栏面板**（左侧栏「QQ 识图」，设置页也有入口）：可视化填写 QQAI 账号、开关指令、默认开关和视觉模型，保存后热加载。
- 一份可登记的 **QQAI 清单**：每条填一个 QQ 号（NapCat/OneBot）或官方机器人 AppID，可带名字和各自的默认开关（`bots` 配置 / 面板里填）。
- 每个 QQAI（按 `botId`）一份独立开关状态，落盘到 `~/.dsh/dsh-qq-vision/<botId>.json`。
- 群聊、私聊分开开关：群聊有「总开关 + 按群覆盖」，私聊有独立开关。
- 开关指令可自定义（见配置 `commands`）。
- 省 token：限制单条识图张数、限制视觉模型输出 token、视觉模型单独计费、主模型只看文字。

## 用法

安装后它**默认不接任何机器人**，只是加载并挂好 `qqVision` 服务。要生效，接入层（`dsh-qq-onebot`）需注入该服务并调用两个方法，见 README 的「最小接入钩子」。

接入后，群里 / 私聊收到图片会自动识别；开关指令（默认）：

- `开识图` / `关识图`：群里开关本群，私聊开关私聊
- `全开识图` / `全关识图`：开关群聊总开关（所有群）
- `识图状态`：查看当前开关

只有主人能改开关（`commands.requireOwner: true`）。

## 配置要点

- `backend.baseUrl` / `backend.model` / `backend.apiKey`：视觉模型接口。API Key 留空时读 `SILICONFLOW_API_KEY` 或 `~/.dsh/siliconflow.key`。
- `backend.maxTokens`：视觉模型输出上限，越小越省。
- `defaults.groupEnabled`（默认 `false`）/ `defaults.privateEnabled`（默认 `true`）。
- `commands.*`：五组触发指令，改配置即可自定义。
- 面板里保存的项写入 `~/.dsh/dsh-qq-vision/settings.json`，覆盖 cordis 配置里的同名项。

## 限制

- 本插件不做图片下载，图片输入需由接入层提供（http 链接 / `base64://` / `data:` / 本地路径四种形态都支持）。
- 不接 NapCat、不抢 OneBot WebSocket；识图按「每张图一次视觉模型调用」计费。
- 首次接入需要改一处 `dsh-qq-onebot` 源码（注入 + 两个方法调用）。
