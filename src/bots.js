/**
 * QQAI 清单：把配置里的 `bots` 数组归一化，并提供按 id 查找。
 *
 * 每条登记一个 QQ 号（kind=onebot）或官方机器人 AppID（kind=official），
 * 可附带显示名，以及该 bot 自己的群/私识图默认开关（不填 = 继承全局 defaults）。
 */

export function normalizeBots(bots) {
  if (!Array.isArray(bots)) return []
  return bots
    .filter((b) => b && String(b.id ?? '').trim())
    .map((b) => ({
      id: String(b.id).trim(),
      kind: b.kind === 'official' ? 'official' : 'onebot',
      name: String(b.name ?? '').trim(),
      groupEnabled: typeof b.groupEnabled === 'boolean' ? b.groupEnabled : undefined,
      privateEnabled: typeof b.privateEnabled === 'boolean' ? b.privateEnabled : undefined,
    }))
}

/** 按 id（QQ 号或 AppID）找登记项，没登记返回 null。 */
export function findBot(bots, id) {
  const key = String(id ?? '').trim()
  return bots.find((b) => b.id === key) ?? null
}
