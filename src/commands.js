/**
 * 指令匹配：按「去首尾空白后的整句精确匹配」判定。
 * 触发词来自 config.commands 里的数组，用户改配置即可自定义。
 */

function norm(text) {
  return String(text ?? '').replace(/\s+/g, '').trim()
}

export function triggerList(v) {
  if (Array.isArray(v)) return v.map((x) => norm(x)).filter(Boolean)
  if (typeof v === 'string') return [norm(v)].filter(Boolean)
  return []
}

/** 命中哪个命令名（enable / disable / enableAll / disableAll / status），没命中返回 null。 */
export function matchCommand(text, commands = {}) {
  const t = norm(text)
  if (!t) return null
  const groups = [
    ['enable', commands.enable],
    ['disable', commands.disable],
    ['enableAll', commands.enableAll],
    ['disableAll', commands.disableAll],
    ['status', commands.status],
  ]
  for (const [name, triggers] of groups) {
    if (triggerList(triggers).includes(t)) return name
  }
  return null
}
