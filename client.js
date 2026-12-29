window.__ModuleLoader__.load({
  id: 'dsh-qq-vision',
  factory(require) {
    const module = { exports: {} }
    const exports = module.exports
    const React = require('react')
    const { createElement: h, useEffect, useState } = React
    const API = '/api/qq-vision'

    async function call(path, body) {
      const res = await fetch(`${API}/${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`)
      return data
    }

    const css = {
      wrap: {
        width: '100%',
        maxWidth: 900,
        maxHeight: 'calc(100vh - 72px)',
        overflowY: 'auto',
        overflowX: 'hidden',
        boxSizing: 'border-box',
        margin: '0 auto',
        padding: '24px 20px 48px',
        fontFamily: 'system-ui, sans-serif',
        color: 'var(--dsw-alias-label-primary, #222)',
      },
      head: { marginBottom: 16 },
      title: { margin: 0, fontSize: 22 },
      sub: { margin: '4px 0 0', fontSize: 13, color: 'var(--dsw-alias-label-secondary, #777)' },
      grid: { display: 'grid', gap: 14 },
      card: {
        border: '1px solid var(--dsw-alias-border-l1, #ddd)',
        borderRadius: 14,
        padding: 16,
        background: 'var(--dsw-alias-bg-layer-1, #fff)',
      },
      cardHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10, flexWrap: 'wrap' },
      cardTitle: { margin: 0, fontSize: 14, fontWeight: 650 },
      field: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' },
      label: { width: 96, fontSize: 12, color: 'var(--dsw-alias-label-secondary, #666)', flex: '0 0 96px' },
      input: {
        padding: '7px 10px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-border-l1, #ccc)',
        background: 'var(--dsw-alias-bg-base, #fff)',
        color: 'inherit',
        minWidth: 0,
        boxSizing: 'border-box',
      },
      grow: { flex: 1, minWidth: 140 },
      btn: {
        padding: '7px 13px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-border-l1, #ccc)',
        background: 'var(--dsw-alias-bg-base, #fff)',
        color: 'inherit',
        cursor: 'pointer',
        fontSize: 13,
      },
      primary: {
        background: 'var(--dsw-alias-brand-primary, #2f6bff)',
        color: '#fff',
        borderColor: 'transparent',
        fontWeight: 650,
      },
      danger: { color: 'var(--dsw-alias-state-error-primary, #b00020)' },
      check: { display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13 },
      hint: { fontSize: 12, color: 'var(--dsw-alias-label-secondary, #888)', lineHeight: 1.6 },
      error: { color: 'var(--dsw-alias-state-error-primary, #b00020)', fontSize: 13, margin: '8px 0 0' },
      ok: { color: 'var(--dsw-alias-state-success-primary, #0a7a35)', fontSize: 13, margin: '8px 0 0' },
      botRow: {
        borderTop: '1px solid var(--dsw-alias-border-l1, #eee)',
        paddingTop: 10,
        marginTop: 10,
      },
    }

    function tri(v) {
      return v === true ? 'true' : v === false ? 'false' : ''
    }
    function triToBool(v) {
      return v === 'true' ? true : v === 'false' ? false : undefined
    }

    function field(label, control, hint) {
      return h('div', { style: css.field },
        h('span', { style: css.label }, label),
        control,
        hint ? h('span', { style: css.hint }, hint) : null)
    }

    function Panel() {
      const [cfg, setCfg] = useState(null)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [message, setMessage] = useState('')

      const load = async () => {
        try {
          setCfg(await call('config'))
          setError('')
        } catch (e) {
          setError(String(e?.message || e))
        }
      }
      useEffect(() => {
        load()
      }, [])

      if (!cfg) {
        return h('div', { style: css.wrap },
          h('div', { style: css.head }, h('h1', { style: css.title }, 'QQ 识图')),
          error ? h('p', { style: css.error }, error) : h('p', { style: css.hint }, '加载中…'))
      }

      const bots = cfg.bots || []
      const commands = cfg.commands || {}
      const defaults = cfg.defaults || {}
      const backend = cfg.backend || {}

      const setBots = (fn) => setCfg((prev) => ({ ...prev, bots: fn(prev.bots || []) }))
      const setBot = (i, patch) => setBots((list) => list.map((b, idx) => (idx === i ? { ...b, ...patch } : b)))
      const addBot = () => setBots((list) => [...list, { id: '', kind: 'onebot', name: '' }])
      const removeBot = (i) => setBots((list) => list.filter((_, idx) => idx !== i))

      const setCommand = (key, text) => setCfg((prev) => ({
        ...prev,
        commands: {
          ...(prev.commands || {}),
          [key]: text.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean),
        },
      }))
      const setCommandFlag = (key, value) => setCfg((prev) => ({
        ...prev,
        commands: { ...(prev.commands || {}), [key]: value },
      }))
      const setDefault = (key, value) => setCfg((prev) => ({
        ...prev,
        defaults: { ...(prev.defaults || {}), [key]: value },
      }))
      const setBackend = (key, value) => setCfg((prev) => ({
        ...prev,
        backend: { ...(prev.backend || {}), [key]: value },
      }))

      const save = async () => {
        setBusy(true)
        setError('')
        setMessage('')
        try {
          const payload = {
            bots: bots
              .map((b) => ({
                id: String(b.id ?? '').trim(),
                kind: b.kind === 'official' ? 'official' : 'onebot',
                name: String(b.name ?? '').trim(),
                ...(typeof b.groupEnabled === 'boolean' ? { groupEnabled: b.groupEnabled } : {}),
                ...(typeof b.privateEnabled === 'boolean' ? { privateEnabled: b.privateEnabled } : {}),
              }))
              .filter((b) => b.id),
            commands: {
              enable: commands.enable || [],
              disable: commands.disable || [],
              enableAll: commands.enableAll || [],
              disableAll: commands.disableAll || [],
              status: commands.status || [],
              requireOwner: commands.requireOwner !== false,
            },
            defaults: {
              groupEnabled: !!defaults.groupEnabled,
              privateEnabled: !!defaults.privateEnabled,
            },
            backend: {
              baseUrl: String(backend.baseUrl ?? ''),
              model: String(backend.model ?? ''),
              maxTokens: Number(backend.maxTokens) || 512,
              timeoutMs: Number(backend.timeoutMs) || 60000,
              prompt: String(backend.prompt ?? ''),
            },
            maxImages: Number(cfg.maxImages) || 3,
          }
          if (String(backend.apiKey ?? '').trim()) payload.backend.apiKey = String(backend.apiKey).trim()
          const next = await call('config', payload)
          setCfg({ ...next, backend: { ...(next.backend || {}), apiKey: '' } })
          setMessage('已保存，立即生效')
        } catch (e) {
          setError(String(e?.message || e))
        } finally {
          setBusy(false)
        }
      }

      return h('div', { style: css.wrap },
        h('div', { style: css.head },
          h('h1', { style: css.title }, 'QQ 识图'),
          h('p', { style: css.sub }, '在这里登记 QQAI 账号和开关指令；保存后立即生效。')),

        error ? h('p', { style: css.error }, error) : null,
        message ? h('p', { style: css.ok }, message) : null,

        h('div', { style: css.grid },

          h('section', { style: css.card },
            h('div', { style: css.cardHead },
              h('h2', { style: css.cardTitle }, 'QQAI 账号'),
              h('button', { style: css.btn, onClick: addBot }, '＋ 添加账号')),
            bots.length === 0
              ? h('p', { style: css.hint }, '还没有登记账号。点右上角「添加账号」，填 QQ 号（OneBot）或官方机器人 AppID。')
              : bots.map((b, i) => h('div', { key: i, style: css.botRow },
                field('QQ号/AppID', h('input', {
                  style: { ...css.input, ...css.grow },
                  value: b.id ?? '',
                  placeholder: 'QQ 号 或 官方 AppID',
                  onChange: (e) => setBot(i, { id: e.target.value }),
                })),
                field('类型', h('select', {
                  style: css.input,
                  value: b.kind === 'official' ? 'official' : 'onebot',
                  onChange: (e) => setBot(i, { kind: e.target.value }),
                },
                h('option', { value: 'onebot' }, 'QQ 号（onebot）'),
                h('option', { value: 'official' }, '官方机器人（official）'))),
                field('名字', h('input', {
                  style: { ...css.input, ...css.grow },
                  value: b.name ?? '',
                  placeholder: '显示名（可空）',
                  onChange: (e) => setBot(i, { name: e.target.value }),
                })),
                field('群聊默认', h('select', {
                  style: css.input,
                  value: tri(b.groupEnabled),
                  onChange: (e) => setBot(i, { groupEnabled: triToBool(e.target.value) }),
                },
                h('option', { value: '' }, '继承全局'),
                h('option', { value: 'true' }, '开'),
                h('option', { value: 'false' }, '关'))),
                field('私聊默认', h('select', {
                  style: css.input,
                  value: tri(b.privateEnabled),
                  onChange: (e) => setBot(i, { privateEnabled: triToBool(e.target.value) }),
                },
                h('option', { value: '' }, '继承全局'),
                h('option', { value: 'true' }, '开'),
                h('option', { value: 'false' }, '关'))),
                h('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
                  h('button', { style: { ...css.btn, ...css.danger }, onClick: () => removeBot(i) }, '删除')))),
            h('p', { style: css.hint }, '没填「群聊默认/私聊默认」就继承下面的全局默认；每个账号也可以单独覆盖。')),

          h('section', { style: css.card },
            h('div', { style: css.cardHead },
              h('h2', { style: css.cardTitle }, '开关指令')),
            field('开识图', h('input', {
              style: { ...css.input, ...css.grow },
              value: (commands.enable || []).join(', '),
              placeholder: '开识图, 开启识图, 看图',
              onChange: (e) => setCommand('enable', e.target.value),
            }), '逗号分隔'),
            field('关识图', h('input', {
              style: { ...css.input, ...css.grow },
              value: (commands.disable || []).join(', '),
              placeholder: '关识图, 关闭识图',
              onChange: (e) => setCommand('disable', e.target.value),
            })),
            field('全开', h('input', {
              style: { ...css.input, ...css.grow },
              value: (commands.enableAll || []).join(', '),
              placeholder: '全开识图',
              onChange: (e) => setCommand('enableAll', e.target.value),
            })),
            field('全关', h('input', {
              style: { ...css.input, ...css.grow },
              value: (commands.disableAll || []).join(', '),
              placeholder: '全关识图',
              onChange: (e) => setCommand('disableAll', e.target.value),
            })),
            field('状态', h('input', {
              style: { ...css.input, ...css.grow },
              value: (commands.status || []).join(', '),
              placeholder: '识图状态',
              onChange: (e) => setCommand('status', e.target.value),
            })),
            h('label', { style: css.check },
              h('input', {
                type: 'checkbox',
                checked: commands.requireOwner !== false,
                onChange: (e) => setCommandFlag('requireOwner', e.target.checked),
              }),
              '只有主人能改开关')),

          h('section', { style: css.card },
            h('div', { style: css.cardHead },
              h('h2', { style: css.cardTitle }, '默认开关')),
            h('div', { style: css.field },
              h('label', { style: css.check },
                h('input', {
                  type: 'checkbox',
                  checked: !!defaults.groupEnabled,
                  onChange: (e) => setDefault('groupEnabled', e.target.checked),
                }),
                '群聊默认识图'),
              h('label', { style: css.check },
                h('input', {
                  type: 'checkbox',
                  checked: defaults.privateEnabled !== false,
                  onChange: (e) => setDefault('privateEnabled', e.target.checked),
                }),
                '私聊默认识图')),
            field('最多几张', h('input', {
              style: { ...css.input, width: 80 },
              type: 'number',
              min: 1,
              max: 8,
              value: cfg.maxImages ?? 3,
              onChange: (e) => setCfg((prev) => ({ ...prev, maxImages: Number(e.target.value) })),
            }), '一条消息最多识图张数')),

          h('section', { style: css.card },
            h('div', { style: css.cardHead },
              h('h2', { style: css.cardTitle }, '视觉模型')),
            field('接口', h('input', {
              style: { ...css.input, ...css.grow },
              value: backend.baseUrl ?? '',
              onChange: (e) => setBackend('baseUrl', e.target.value),
            })),
            field('模型', h('input', {
              style: { ...css.input, ...css.grow },
              value: backend.model ?? '',
              placeholder: 'Qwen/Qwen3-VL-32B-Instruct',
              onChange: (e) => setBackend('model', e.target.value),
            })),
            field('API Key', h('input', {
              style: { ...css.input, ...css.grow },
              type: 'password',
              value: backend.apiKey ?? '',
              placeholder: backend.apiKeySet ? '已设置（留空不改）' : '未设置',
              onChange: (e) => setBackend('apiKey', e.target.value),
            })),
            field('maxTokens', h('input', {
              style: { ...css.input, width: 100 },
              type: 'number',
              min: 64,
              max: 4096,
              value: backend.maxTokens ?? 512,
              onChange: (e) => setBackend('maxTokens', Number(e.target.value)),
            })),
            field('超时 ms', h('input', {
              style: { ...css.input, width: 100 },
              type: 'number',
              min: 5000,
              value: backend.timeoutMs ?? 60000,
              onChange: (e) => setBackend('timeoutMs', Number(e.target.value)),
            })),
            field('提示词', h('textarea', {
              style: { ...css.input, ...css.grow, minHeight: 60, resize: 'vertical' },
              value: backend.prompt ?? '',
              onChange: (e) => setBackend('prompt', e.target.value),
            }))),

          h('div', { style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' } },
            h('button', { style: { ...css.btn, ...css.primary }, disabled: busy, onClick: save }, busy ? '保存中…' : '保存'),
            h('span', { style: css.hint }, '保存后立即生效（热加载）'))),

        cfg.paths?.settings ? h('p', { style: { ...css.hint, marginTop: 12 } }, `配置文件：${cfg.paths.settings}`) : null)
    }

    function Icon() {
      return h('svg', {
        width: 18,
        height: 18,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
      },
      h('path', {
        d: 'M4 5h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinejoin: 'round',
      }),
      h('circle', { cx: 9, cy: 11, r: 1.2, fill: 'currentColor' }),
      h('path', {
        d: 'M9.5 15l2.5-3 2 2 2-2 2 3',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinejoin: 'round',
        strokeLinecap: 'round',
      }))
    }

    function apply(ctx) {
      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: 'dsh-qq-vision',
        order: 55,
        label: () => 'QQ 识图',
      }, Icon))
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: 'dsh-qq-vision',
      }, Panel))
      ctx.slots.inject('settings.section', () => ctx.slots.register({
        name: 'settings.section',
        id: 'dsh-qq-vision',
        order: 55,
        label: () => 'QQ 识图',
      }, Panel))
    }

    exports.name = 'dsh-qq-vision'
    exports.inject = ['slots']
    exports.apply = apply
    return module.exports
  },
})
