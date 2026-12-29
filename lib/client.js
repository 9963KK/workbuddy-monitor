window.__ModuleLoader__.load({
  id: 'workbuddy-monitor',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    const React = require('react')
    const h = React.createElement
    let ReactDOM = null
    try { ReactDOM = require('react-dom') } catch { ReactDOM = null }

    const CSS = [
      '.wbx{display:flex;flex-direction:column;gap:14px;font-size:13px;color:var(--dsw-alias-label-primary);max-width:560px}',
      '.wbx-head{display:flex;align-items:center;justify-content:space-between;gap:12px}',
      '.wbx-title{font-weight:600;font-size:14px}',
      '.wbx-btn{border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:8px;padding:4px 12px;font-size:12px;cursor:pointer;transition:border-color .15s}',
      '.wbx-btn:hover{border-color:var(--dsw-alias-brand-primary)}',
      '.wbx-btn:disabled{opacity:.55;cursor:default}',
      '.wbx-card{border:0.5px solid var(--dsw-alias-border-l2);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:9px;background:var(--dsw-alias-bg-layer-1)}',
      '.wbx-lab{color:var(--dsw-alias-label-tertiary);font-size:12px}',
      '.wbx-big{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.1}',
      '.wbx-sub{color:var(--dsw-alias-label-tertiary);font-size:11px}',
      '.wbx-row{display:flex;align-items:center;justify-content:space-between;gap:12px}',
      '.wbx-v{font-variant-numeric:tabular-nums}',
      '.wbx-track{height:7px;border-radius:4px;background:var(--dsw-alias-border-l2);overflow:hidden}',
      '.wbx-fill{height:100%;border-radius:4px;transition:width .4s ease}',
      '.wbx-pct{font-weight:600;font-variant-numeric:tabular-nums}',
      '.wbx-switch{position:relative;width:40px;height:23px;border-radius:12px;background:var(--dsw-alias-border-l2);transition:background .18s ease;flex:none;cursor:pointer;border:0;padding:0}',
      '.wbx-switch.on{background:#2f9e63}',
      '.wbx-switch::after{content:"";position:absolute;top:2.5px;left:2.5px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:left .18s ease}',
      '.wbx-switch.on::after{left:19.5px}',
      '.wbx-switch[disabled]{opacity:.5;cursor:default}',
      '.wbx-seg{display:inline-flex;border:0.5px solid var(--dsw-alias-border-l2);border-radius:8px;overflow:hidden}',
      '.wbx-seg button{border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:4px 12px;font-size:12px;cursor:pointer}',
      '.wbx-seg button.on{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}',
      '.wbx-acct{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;padding:3px 0}',
      '.wbx-dot{width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:7px;background:#2f9e63}',
      '.wbx-note{color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:1.6}',
      '.wbx-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.wbx-chip{display:inline-flex;align-items:center;gap:4px;font-size:11px;line-height:1;padding:4px 9px;border-radius:999px;border:0.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.wbx-chip.ok{color:#2f9e63;border-color:rgba(47,158,99,.35);background:rgba(47,158,99,.10)}',
      '.wbx-chip.warn{color:#e0a029;border-color:rgba(224,160,41,.35);background:rgba(224,160,41,.10)}',
      '.wbx-chip.dim{color:var(--dsw-alias-label-tertiary)}',
      '.wb-badges{position:relative;display:inline-flex;align-items:center;gap:2px;margin:0 6px;font-size:12px;line-height:1}',
      '.wb-badge{display:inline-flex;align-items:center;gap:5px;border:0.5px solid transparent;background:transparent;color:var(--dsw-alias-label-primary);border-radius:999px;padding:3px 8px 3px 5px;font-size:12px;cursor:pointer;white-space:nowrap;transition:background .14s ease,border-color .14s ease}',
      '.wb-badge:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}',
      '.wb-ring{flex:0 0 auto;display:block;overflow:visible}',
      '.wb-pct{font-weight:600;font-variant-numeric:tabular-nums}',
      '.wb-tag{color:var(--dsw-alias-label-tertiary);font-size:10px;font-weight:500}',
      '.wb-card{position:fixed;z-index:80;box-sizing:border-box;padding:12px;border-radius:12px;border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:0 10px 30px rgba(0,0,0,.22);font-size:12px;display:flex;flex-direction:column;gap:9px}',
      '.wb-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.wb-card-title{font-weight:600;font-size:13px;display:flex;align-items:center;gap:7px}',
      '.wb-close{border:0;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;font-size:14px;line-height:1;padding:2px 4px;border-radius:6px}',
      '.wb-sec{display:flex;flex-direction:column;gap:6px}',
      '.wb-sec-h{display:flex;align-items:center;gap:6px;font-weight:600;font-size:12px}',
      '.wb-big{display:flex;align-items:baseline;gap:6px;flex-wrap:nowrap;min-width:0}',
      '.wb-big-num{font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;white-space:nowrap}',
      '.wb-big-sub{color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap}',
      '.wb-track{height:6px;border-radius:3px;background:var(--dsw-alias-border-l2);overflow:hidden}',
      '.wb-fill{height:100%;border-radius:3px;transition:width .4s ease}',
      '.wb-kv{display:flex;align-items:center;justify-content:space-between;gap:10px}',
      '.wb-k{color:var(--dsw-alias-label-tertiary);white-space:nowrap}',
      '.wb-v{color:var(--dsw-alias-label-primary);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.wb-div{border-top:0.5px solid var(--dsw-alias-border-l3);margin:2px 0}',
      '.wb-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:0.5px solid var(--dsw-alias-border-l3);padding-top:8px;margin-top:1px}',
      '.wb-btn{border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:7px;padding:4px 10px;font-size:12px;cursor:pointer}',
      '.wb-btn:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary)}',
      '.wb-btn:disabled{opacity:.5;cursor:default}',
      '.wb-err{color:var(--dsw-alias-state-error-primary)}',
      '.wb-spark{display:block;width:100%;height:40px}',
      '.wb-empty{color:var(--dsw-alias-label-tertiary)}',
      '.wb-pop{position:fixed;z-index:2147483000;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:0 8px 24px rgba(0,0,0,.20);font-size:12px;display:flex;flex-direction:column;gap:7px}',
      '.wb-pop::after{content:"";position:absolute;bottom:-5px;left:var(--wb-arrow-left,16px);width:9px;height:9px;background:var(--dsw-alias-bg-layer-2);border-right:0.5px solid var(--dsw-alias-border-l2);border-bottom:0.5px solid var(--dsw-alias-border-l2);transform:rotate(45deg)}',
      // —— 顺带把输入框里的「模型选择器」收成一个图标（隐藏冗长的「模型名 · 提供方」与推理档位；,
      //    保留内置图标与点击行为，hover 仍显示完整 title，点开仍是完整选择器）——,
      'button[aria-haspopup="menu"] [class*="triggerLabel"]{display:none!important}',
      'button[aria-haspopup="menu"] [class*="triggerEffort"]{display:none!important}',
      'button[aria-haspopup="menu"] svg[class*="triggerIcon"]{display:inline-block!important;vertical-align:middle}',
      'button[aria-haspopup="menu"] svg[class*="chevron"]{display:none!important}',
      // —— 模型选择器里的 WorkBuddy 显示信息（倍率 / 标签 / 繁忙程度）——
      '.wb-ml{display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%}',
      '.wb-ml-option{display:flex;width:100%;align-items:center;gap:8px;min-width:0}',
      '.wb-ml-main{display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden}',
      '.wb-ml-option .wb-ml-main{flex:1 1 auto}',
      '.wb-ml-right{display:inline-flex;align-items:center;gap:8px;flex:none;margin-left:auto}',
      '.wb-ml-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
      '.wb-ml-credits{flex:none;min-width:5ch;text-align:right;font-size:12px;line-height:20px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-tertiary);white-space:nowrap}',
      '.wb-ml-badge{flex:none;box-sizing:border-box;display:inline-flex;align-items:center;gap:2px;height:20px;padding:0 6px;border-radius:100px;border:0.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);background:transparent;font-size:11px;font-weight:500;line-height:20px;white-space:nowrap}',
      '.wb-ml-badge-with-icon{padding-left:4px}',
      '.wb-ml-badge-icon{flex:none;display:block;width:12px;height:12px;background:currentColor;-webkit-mask-position:center;mask-position:center;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-size:contain;mask-size:contain}',
      '.wb-ml-badge-tier-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;background:transparent}',
      '.wb-ml-badge-success{color:#2f9e63;border-color:rgba(47,158,99,.35);background:rgba(47,158,99,.10)}',
      '.wb-ml-badge-warning{color:#e5484d;border-color:rgba(229,72,77,.35);background:rgba(229,72,77,.10)}',
      '.wb-ml-badge-info{color:#3a7afe;border-color:rgba(58,122,254,.35);background:rgba(58,122,254,.10)}',
      '.wb-ml-busy-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px}',
      '.wb-ml-busy-unavailable .wb-ml-busy-icon{width:16px;height:16px}',
      '.wb-ml-busy-congested{color:#f64041}',
      '.wb-ml-busy-unavailable{color:#9aa0a6}',
      '.wb-ml-busy-icon.wb-ml-busy-unavailable{color:#f64041}',
      '.wb-ml-unavailable .wb-ml-main{opacity:.5}',
      '.wb-ml-badged{display:inline-flex;align-items:center;gap:4px;max-width:100%;white-space:nowrap}',
      // 与 WorkBuddy 主选择器一致：标签统一品牌绿（WorkBuddy 的 ModelBadge 不读取 tag 里的颜色）。
      '.wb-ml-badge-brand{color:#009273;border-color:rgba(0,146,115,.25);background:rgba(0,146,115,.10)}',
      '.wb-ml-badge-icon-only{width:12px;height:12px;min-width:12px;padding:0;border:0;background:transparent}',
      '.wb-ml-badge-enterprise{flex:none;display:inline-flex;align-items:center;width:14px;height:14px}',
    ].join('\n')
    const TAG = 'workbuddy-monitor/usage.css'
    if (typeof document !== 'undefined') {
      // 热重载时旧样式节点仍在，必须把内容同步成最新版本（否则新增的类不会生效）。
      let s = document.querySelector('style[data-plugin-css=' + JSON.stringify(TAG) + ']')
      if (s === null) { s = document.createElement('style'); s.dataset.pluginCss = TAG; document.head.appendChild(s) }
      if (s.textContent !== CSS) s.textContent = CSS
    }
    const num = (v) => (typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : null)
    const colorFor = (rem) => (rem === null ? '#9aa0a6' : rem > 50 ? '#2f9e63' : rem > 20 ? '#e0a029' : '#e5484d')
    const getJSON = async (u) => { const r = await fetch(u, { headers: { accept: 'application/json' } }); return r.json() }

    function Bar(props) {
      return h('div', { className: 'wbx-track' }, h('div', { className: 'wbx-fill', style: { width: Math.max(0, Math.min(100, props.pct || 0)) + '%', background: props.color } }))
    }
    function Switch(props) {
      return h('button', {
        type: 'button', role: 'switch', 'aria-checked': !!props.checked, disabled: !!props.disabled,
        className: 'wbx-switch' + (props.checked ? ' on' : ''), title: props.title || '',
        onClick: props.disabled ? undefined : props.onChange,
      })
    }
    function Metric(props) {
      return h('div', { className: 'wbx-card' }, [
        h('div', { key: 'r1', className: 'wbx-row' }, [
          h('span', { key: 'l', className: 'wbx-lab' }, props.label),
          h('span', { key: 'p', className: 'wbx-pct', style: { color: props.color } }, props.pctText || ''),
        ]),
        h('div', { key: 'r2', className: 'wbx-row', style: { alignItems: 'baseline' } }, [
          h('span', { key: 'n', className: 'wbx-big' }, props.value),
          h('span', { key: 's', className: 'wbx-sub' }, props.sub || ''),
        ]),
        h(Bar, { key: 'b', pct: props.pct, color: props.color }),
        ...(props.rows || []).map((row, i) => h('div', { key: 'row' + i, className: 'wbx-row' }, [
          h('span', { key: 'k', className: 'wbx-lab' }, row[0]),
          h('span', { key: 'v', className: 'wbx-v', style: { fontSize: 12 } }, row[1]),
        ])),
      ])
    }


    // ── 徽标（原 dsh-workbuddy-credits 合并而来）──
    const WC_GREEN = '#2f9e63'
    const ENDPOINT = '/api/workbuddy-credits'
    const POLL_MS = 20000
    function isNum(v) {
      return typeof v === 'number' && Number.isFinite(v)
    }

    function clampPercent(v) {
      if (!isNum(v)) return null
      return Math.max(0, Math.min(100, v))
    }

    function wcColorFor(remaining) {
      if (!isNum(remaining)) return '#9aa0a6'
      if (remaining > 50) return WC_GREEN
      if (remaining > 20) return '#e0a029'
      return '#e5484d'
    }

    function trimNum(v) {
      if (!isNum(v)) return '—'
      if (Math.abs(v) >= 100) return String(Math.round(v))
      if (Math.abs(v) >= 1) return String(Math.round(v * 100) / 100)
      return String(Math.round(v * 1000) / 1000)
    }

    function fmtDate(iso) {
      if (!iso || typeof iso !== 'string') return '—'
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return '—'
      try {
        return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      } catch {
        return d.toISOString().slice(5, 16).replace('T', ' ')
      }
    }

    async function readCredits() {
      const response = await fetch(ENDPOINT, { method: 'GET', headers: { accept: 'application/json' } })
      if (!response.ok) throw new Error('积分接口 HTTP ' + response.status)
      return response.json()
    }

    /**
     * 读取输入框「模型选择器」上的当前模型 id（如 workbuddy/deepseek-v4.1-flash）。
     * 用于判断当前是否 WorkBuddy 系列模型——这两枚徽标只在 WorkBuddy 模型下显示。
     */
    function isWorkbuddySelection() {
      try {
        const trigger = document.querySelector('button[aria-haspopup="menu"] [data-model-id]')
        const slot = trigger ? null : document.querySelector('[data-slot="conversation.input.model.label"]')
        const owner = trigger || slot?.closest?.('[data-model-id]') || document.querySelector('[data-model-id]')
        // RC.4 将供应商 id 与裸模型 id 分开。旧版触发器只有组合模型 id。
        const provider = owner?.getAttribute('data-provider-id')
        if (provider && !provider.includes('/')) return provider.toLowerCase() === 'workbuddy'
        return /workbuddy/i.test(owner?.getAttribute('data-model-id') || '')
      } catch {
        return false
      }
    }

    function balanceLabel(data) {
      if (data?.mode === 'magpie') return 'Magpie 网关'
      if (!data?.accountId) return 'WorkBuddy'
      return (data.rotating ? '轮询中，仅显示 ' : '') + (data.accountName || data.accountId)
    }
    /** 环形进度：ratio 为「剩余比例」0..1，弧长即剩余。 */
    function Ring(props) {
      const ratio = isNum(props.ratio) ? Math.max(0, Math.min(1, props.ratio)) : 0
      const R = 9
      const C = 2 * Math.PI * R
      const size = props.size || 16
      const stroke = props.stroke || 2.5
      return h('svg', {
        className: 'wb-ring',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        'aria-hidden': 'true',
        style: { transform: 'rotate(-90deg)' },
      }, [
        h('circle', { key: 'b', cx: 12, cy: 12, r: R, fill: 'none', stroke: 'currentColor', strokeOpacity: 0.16, strokeWidth: stroke }),
        h('circle', {
          key: 'a',
          cx: 12, cy: 12, r: R, fill: 'none', stroke: props.color, strokeWidth: stroke,
          strokeLinecap: 'round',
          strokeDasharray: C,
          strokeDashoffset: C * (1 - ratio),
          style: { transition: 'stroke-dashoffset .26s ease' },
        }),
      ])
    }
    /** 每日消耗柱状图：峰值那天高亮。 */
    function DailyBars(props) {
      const rows = Array.isArray(props.rows) ? props.rows.filter((r) => r && isNum(r.used)) : []
      if (rows.length === 0) return null
      const W = 262
      const Hh = 52
      const pad = 2
      const gap = 3
      const n = rows.length
      const bw = Math.max(1, (W - pad * 2 - gap * (n - 1)) / n)
      const maxV = Math.max.apply(null, rows.map((r) => r.used).concat([0.0001]))
      return h('svg', { className: 'wb-spark', viewBox: '0 0 ' + W + ' ' + Hh, preserveAspectRatio: 'none', 'aria-hidden': 'true', style: { height: '52px' } },
        rows.map((r, i) => {
          const bh = Math.max(1, (r.used / maxV) * (Hh - pad * 2))
          const x = pad + i * (bw + gap)
          const y = Hh - pad - bh
          const isPeak = props.peakLabel === r.label
          return h('rect', {
            key: i,
            x: x.toFixed(1),
            y: y.toFixed(1),
            width: bw.toFixed(1),
            height: bh.toFixed(1),
            rx: 1.5,
            fill: isPeak ? props.peakColor : props.color,
            opacity: isPeak ? 0.95 : 0.4,
          })
        }))
    }
    function UsageBadge() {
      const [data, setData] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [hover, setHover] = React.useState(null)
      const [wbModel, setWbModel] = React.useState(null)
      const boxRef = React.useRef(null)
      const readRef = React.useRef(() => {})
      React.useEffect(() => {
        let alive = true
        let sequence = 0
        let inFlight = false
        const load = async (manual) => {
          if (inFlight && !manual) return

          if (manual !== true && typeof document !== 'undefined' && document.visibilityState === 'hidden') return
          const id = ++sequence
          inFlight = true
          if (manual === true) setBusy(true)
          try {
            const value = await readCredits()
            if (alive && id === sequence) { setData(value) }
          } catch (error) {
            if (alive && id === sequence) { setData({ ok: false }) }
            if (manual === true) console.warn('[workbuddy-credits] 读取失败：', error && error.message ? error.message : error)
          } finally {
            if (id === sequence) {
              inFlight = false
              if (alive && manual === true) setBusy(false)
            }
          }
        }
        readRef.current = () => { void load(true) }
        void load(false)
        const timer = setInterval(() => { void load(false) }, POLL_MS)
        const onVisible = () => { if (document.visibilityState === 'visible') void load(false) }
        const switched = () => { setData(null); void load(true) }
        document.addEventListener('workbuddy-account', switched)
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          alive = false
          readRef.current = () => {}
          clearInterval(timer)
          document.removeEventListener('workbuddy-account', switched)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [])
      React.useEffect(() => {
        const detect = () => { setWbModel(isWorkbuddySelection()) }
        detect()
        const timer = setInterval(detect, 1200)
        return () => { clearInterval(timer) }
      }, [])
      const PANEL_W = 272
      const hoverCloseRef = React.useRef(0)
      React.useEffect(() => () => { clearTimeout(hoverCloseRef.current) }, [])
      const showHover = (section, el) => {
        if (!el) return
        clearTimeout(hoverCloseRef.current)
        const r = el.getBoundingClientRect()
        const vw = window.innerWidth || 1024
        const center = r.left + r.width / 2
        let left = Math.round(center - PANEL_W / 2)
        left = Math.max(8, Math.min(left, vw - PANEL_W - 8))
        const arrow = Math.max(16, Math.min(Math.round(center - left), PANEL_W - 16))
        const bottom = Math.max(8, window.innerHeight - r.top + 10)
        setHover({ section, left, bottom, arrow })
      }
      const keepHover = () => { clearTimeout(hoverCloseRef.current) }
      const hideHoverSoon = () => {
        clearTimeout(hoverCloseRef.current)
        hoverCloseRef.current = setTimeout(() => setHover(null), 200)
      }
      const credits = data?.available ? data.credits : null
      const creditRem = credits ? clampPercent(credits.remainingPercent) : null
      const creditColor = wcColorFor(creditRem)
      // —— 徽标 ——
      const badges = []
      if (data && data.ok === false) {
        badges.push(h('button', { key: 'b', type: 'button', className: 'wb-badge', title: '读取失败：' + ((data.error && data.error.message) || '') },
          h(Ring, { ratio: 0, color: '#9aa0a6' }),
          h('span', { className: 'wb-pct' }, '不可用')))
      } else if (!data) {
        badges.push(h('button', { key: 'b', type: 'button', className: 'wb-badge', title: '正在读取 WorkBuddy 用量…' },
          h(Ring, { ratio: 0, color: '#9aa0a6' }),
          h('span', { className: 'wb-pct' }, '…')))
      } else if (!data.available) {
        badges.push(h('button', { key: 'b', type: 'button', className: 'wb-badge', title: data.mode === 'direct' ? '未选择有效账号' : 'Magpie 中未找到 WorkBuddy 积分' },
          h(Ring, { ratio: 0, color: '#9aa0a6' }),
          h('span', { className: 'wb-pct' }, '未配置')))
      } else {
        if (credits) {
          const pct = isNum(creditRem) ? Math.round(creditRem) + '%' : isNum(credits.remaining) ? trimNum(credits.remaining) + ' 积分' : '未知'
          const tip = 'WorkBuddy 积分总量 · ' + balanceLabel(data) +
            ' · 剩余 ' + (isNum(credits.remaining) ? trimNum(credits.remaining) + ' 积分' : '未知') +
            (isNum(creditRem) ? '（' + pct + '）' : '')
          badges.push(h('button', {
            key: 'c', type: 'button', className: 'wb-badge', 'aria-label': tip,
            onMouseEnter: (e) => showHover('credits', e.currentTarget),
            onMouseLeave: hideHoverSoon,
            onFocus: (e) => showHover('credits', e.currentTarget),
            onBlur: hideHoverSoon,
          },
            h(Ring, { ratio: isNum(creditRem) ? creditRem / 100 : 0, color: creditColor }),
            h('span', { className: 'wb-pct' }, pct)))
        }
        if (badges.length === 0) {
          badges.push(h('button', { key: 'b', type: 'button', className: 'wb-badge', title: 'WorkBuddy' },
            h(Ring, { ratio: 0, color: '#9aa0a6' }),
            h('span', { className: 'wb-pct' }, '—')))
        }
      }
      // —— 悬浮详情：鼠标移到徽标上，在徽标上方浮出对应数据（不占用固定面板）——
      const creditSection = credits
        ? h('div', { key: 'c-sec', className: 'wb-sec' }, [
          h('div', { key: 'big', className: 'wb-big' }, [
            h('span', { key: 'n', className: 'wb-big-num' }, isNum(credits.remaining) ? trimNum(credits.remaining) : '—'),
            h('span', { key: 's', className: 'wb-big-sub' }, '剩余积分'),
            h('span', { key: 'p', className: 'wb-big-sub', style: { marginLeft: 'auto', color: creditColor } }, isNum(creditRem) ? Math.round(creditRem * 100) / 100 + '%' : '—'),
          ]),
          h('div', { key: 'track', className: 'wb-track' },
            h('div', { key: 'fill', className: 'wb-fill', style: { width: (isNum(creditRem) ? creditRem : 0) + '%', background: creditColor } })),
          h('div', { key: 'kv-used', className: 'wb-kv' }, [
            h('span', { key: 'k', className: 'wb-k' }, '已用 / 额度'),
            h('span', { key: 'v', className: 'wb-v' }, credits.display || ((isNum(credits.amount) ? trimNum(credits.amount) : '—') + ' / ' + (isNum(credits.limit) ? trimNum(credits.limit) : '—'))),
          ]),
          credits.resetsAt ? h('div', { key: 'kv-reset', className: 'wb-kv' }, [
            h('span', { key: 'k', className: 'wb-k' }, '重置'),
            h('span', { key: 'v', className: 'wb-v' }, fmtDate(credits.resetsAt)),
          ]) : null,
          (function () {
            const wins = Array.isArray(data.creditWindows) ? data.creditWindows : []
            if (wins.length <= 1) return null
            return h(React.Fragment, { key: 'wins' }, wins.map((w, i) => h('div', { key: 'w' + i, className: 'wb-kv' }, [
              h('span', { key: 'k', className: 'wb-k' }, w.name || 'Credits'),
              h('span', { key: 'v', className: 'wb-v' }, w.display || ((isNum(w.amount) ? trimNum(w.amount) : '—') + ' / ' + (isNum(w.limit) ? trimNum(w.limit) : '—'))),
            ])))
          })(),
          (function () {
            const todayVal = data.todayUsed && isNum(data.todayUsed.used) ? trimNum(data.todayUsed.used) : null
            return h('div', { key: 'kv-today', className: 'wb-kv' }, [
              h('span', { key: 'k', className: 'wb-k' }, '今日已用'),
              h('span', { key: 'v', className: 'wb-v' }, todayVal !== null ? todayVal + ' 积分' : '—'),
            ])
          })(),
        ])
        : null
      const hourlySection = (data && data.hourlyUsage && Array.isArray(data.hourlyUsage.hours) && data.hourlyUsage.hours.length > 0)
        ? (function () {
          const hu = data.hourlyUsage
          const peak = hu.peak
          const last = hu.hours[hu.hours.length - 1]
          return h('div', { key: 'daily-wrap', className: 'wb-sec' }, [
            h('div', { key: 'h', className: 'wb-k', style: { display: 'flex', justifyContent: 'space-between', gap: '8px' } }, [
              h('span', { key: 't' }, '近 ' + hu.hours.length + ' 小时积分消耗'),
              peak ? h('span', { key: 'p', style: { color: creditColor } }, '峰值 ' + peak.label + ' · ' + trimNum(peak.used)) : null,
            ]),
            h(DailyBars, { key: 'b', rows: hu.hours, peakLabel: peak && peak.label, color: creditColor, peakColor: creditColor }),
            h('div', { key: 'axis', className: 'wb-k', style: { display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginTop: '1px', opacity: 0.7 } }, [
              h('span', { key: 'a' }, hu.hours[0].label),
              h('span', { key: 'z' }, last ? last.label : ''),
            ]),
          ])
        })()
        : null
      const popHead = (title, color) => h('div', { key: 'h', className: 'wb-card-title' }, [
        h('span', { key: 'd', className: 'wb-dot', style: { background: color } }),
        h('span', { key: 'n' }, title),
      ])
      const popFoot = h('div', { key: 'foot', className: 'wb-foot' }, [
        h('span', { key: 't', className: 'wb-k' }, data && (data.readAt || data.fetchedAt) ? '更新 ' + fmtDate(data.readAt || data.fetchedAt) : ''),
        h('button', { key: 'r', type: 'button', className: 'wb-btn', disabled: busy, onClick: () => readRef.current() }, busy ? '刷新中…' : '刷新'),
      ])
      let popover = null
      if (hover && data && data.available) {
        const body = [popHead('WorkBuddy 积分 · ' + balanceLabel(data), creditColor), creditSection, hourlySection, popFoot]

        const pop = h('div', {
          className: 'wb-pop',
          style: { left: hover.left + 'px', bottom: hover.bottom + 'px', width: PANEL_W + 'px', '--wb-arrow-left': (hover.arrow || 16) + 'px' },
          role: 'tooltip',
          onMouseEnter: keepHover,
          onMouseLeave: hideHoverSoon,
        }, body.filter(Boolean))
        popover = (typeof document !== 'undefined' && ReactDOM && typeof ReactDOM.createPortal === 'function')
          ? ReactDOM.createPortal(pop, document.body)
          : pop
      }
      // 只在当前模型属于 WorkBuddy 系列时显示（未确定前也先隐藏，避免闪现）。
      if (wbModel !== true) return null
      return h('div', { className: 'wb-badges', ref: boxRef }, [].concat(badges).concat([popover]))
    }
    // 在侧边栏底部「头像 + 昵称」那一行（AccountMenu 的 trigger 按钮）最右边追加一个
    // 官网 API 余额数字（DeepSeek 平台账户余额，不是 WorkBuddy 积分）。该行由宿主渲染、
    // 没有可注入的子槽位，所以这里用 DOM 附加 + 定时校准的方式，让数字常驻在昵称右侧、
    // 不被 React 重渲染冲掉；侧边栏收起（仅图标）时自动隐藏。
    const ACCOUNT_BALANCE_ATTR = 'data-wb-account-balance'
    let accountBalance = null // { text, hint } | null
    let accountBalanceTimer = null
    function addCommas(fixed) {
      const parts = String(fixed).split('.')
      return Number(parts[0]).toLocaleString('en-US') + (parts.length > 1 ? '.' + parts[1] : '')
    }
    function fmtMoney(value, symbol) {
      if (!isNum(value)) return null
      if (value === 0) return symbol + '0.00'
      const abs = Math.abs(value)
      const body = abs < 0.01 ? '0.01' : addCommas(abs.toFixed(2))
      return (value < 0 ? '-' : '') + symbol + body
    }
    /** 汇总官网（DeepSeek 平台）API 余额：充值余额 + 赠送余额，按币种分组。 */
    function computeAccountBalance(payload) {
      if (!payload || payload.status !== 'ready') return null
      const wallets = Array.isArray(payload.value) ? payload.value : []
      const bonus = Array.isArray(payload.bonusWallets) ? payload.bonusWallets : []
      const sum = {}
      const add = (list) => list.forEach((w) => {
        if (!w) return
        const n = Number(w.balance)
        if (!Number.isFinite(n)) return
        const cur = w.currency || 'CNY'
        sum[cur] = (sum[cur] || 0) + n
      })
      add(wallets)
      add(bonus)
      const currencies = Object.keys(sum)
      if (currencies.length === 0) return null
      const text = currencies
        .map((cur) => fmtMoney(sum[cur], cur === 'CNY' ? '¥' : '$'))
        .filter(Boolean)
        .join(' + ')
      if (!text) return null
      const bonusTotal = bonus.reduce((a, w) => a + (Number(w && w.balance) || 0), 0)
      let hint = '官网 API 余额 · ' + text
      if (bonusTotal > 0) hint += '（含赠送余额）'
      return { text: text, hint: hint }
    }
    /** 读取官网 API 余额：POST /api/account/getBalance，走同源 Cookie 鉴权。 */
    async function readAccountBalance() {
      const body = {
        type: 'client-request',
        rpcId: 'wb-balance-' + Date.now(),
        method: 'account/getBalance',
        payload: {
          args: {
            client: {
              version: '0.0.0',
              locale: (typeof navigator !== 'undefined' && navigator.language) || 'zh',
              timezoneOffsetSeconds: -(new Date()).getTimezoneOffset() * 60,
            },
          },
        },
      }
      const response = await fetch('/api/account/getBalance', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      if (!response.ok) throw new Error('余额接口 HTTP ' + response.status)
      const json = await response.json()
      if (!json || !json.result || json.result.ok !== true) {
        const msg = json && json.result && json.result.error && json.result.error.message
        throw new Error(msg || '余额读取失败')
      }
      return json.result.value
    }
    function accountTrigger() {
      try {
        return document.querySelector('button[aria-haspopup="menu"][data-signed-out]')
      } catch {
        return null
      }
    }
    function syncAccountBalance() {
      if (typeof document === 'undefined') return
      const trigger = accountTrigger()
      if (!trigger) return
      const collapsed = trigger.getAttribute('data-collapsed') === 'true'
      const text = accountBalance && accountBalance.text ? accountBalance.text : ''
      let el = trigger.querySelector('[' + ACCOUNT_BALANCE_ATTR + ']')
      if (collapsed || !text) {
        if (el) el.remove()
        return
      }
      if (!el) {
        el = document.createElement('span')
        el.setAttribute(ACCOUNT_BALANCE_ATTR, '1')
        el.style.cssText = 'margin-left:auto;flex:0 0 auto;padding-left:8px;font-size:12px;font-weight:600;line-height:1;color:var(--dsw-alias-label-secondary,currentColor);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:48%'
        trigger.appendChild(el)
      } else if (trigger.lastElementChild !== el) {
        trigger.appendChild(el)
      }
      const t = accountBalance && accountBalance.text ? accountBalance.text : ''
      if (el.textContent !== t) el.textContent = t
      el.title = accountBalance && accountBalance.hint ? accountBalance.hint : ''
    }
    function startAccountBalance() {
      if (typeof document === 'undefined' || accountBalanceTimer !== null) return
      if (typeof window !== 'undefined' && window.__wbAccountBalanceStarted) return
      if (typeof window !== 'undefined') window.__wbAccountBalanceStarted = true
      const refresh = async () => {
        try {
          const d = await readAccountBalance()
          accountBalance = computeAccountBalance(d)
        } catch {
          // 读取失败时保留上次数字（若有），不闪成空。
        }
        syncAccountBalance()
      }
      void refresh()
      accountBalanceTimer = setInterval(() => { void refresh() }, POLL_MS)
      // 更轻量的位置校准：只重排 DOM，不重复请求，防止 React 重渲染冲掉节点。
      setInterval(syncAccountBalance, 1200)
    }
    function UsagePanel() {
      const [d, setD] = React.useState(null)
      const [acc, setAcc] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [msg, setMsg] = React.useState('')
      const generation = React.useRef(0)
      const loadAll = async (manual) => {
        const id = ++generation.current
        if (manual) setBusy(true)
        try {
          const [v, a] = await Promise.all([getJSON('/api/workbuddy-credits'), getJSON('/api/dsh-workbuddy/panel')])
          if (id !== generation.current) return
          setD(v.mode === 'direct' && a.active && v.accountId !== a.active ? null : v)
          setAcc(a)
        } catch {
          if (id === generation.current) setD({ ok: false })
        } finally {
          if (id === generation.current) setBusy(false)
        }
      }
      React.useEffect(() => {
        void loadAll(false)
        const timer = setInterval(() => loadAll(false), 20000)
        return () => { generation.current++; clearInterval(timer) }
      }, [])
      const reloadAccount = () => {
        setD(null)
        document.dispatchEvent(new Event('workbuddy-account'))
        return loadAll(true)
      }
      const post = async (body) => { try { const r = await fetch('/api/dsh-workbuddy/panel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (j.ok) { setAcc(j); setMsg('') } else setMsg(j.error === 'magpie-not-detected' ? '未检测到 Magpie，无法接入' : j.error === 'account-not-found' ? '账号不存在，请刷新后重试' : '设置失败'); return j } catch (e) { setMsg('设置失败') } }
      const switchAccount = async (a) => {
        const j = await post({ active: String(a.id) })
        if (j && j.ok) { setMsg('已切换到：' + (a.name || a.uid || a.id)); await reloadAccount() }
      }
      const useAutoRotate = async () => {
        const j = await post({ mode: 'roundrobin' })
        if (j && j.ok) { setMsg('已恢复自动轮流使用各账号'); await reloadAccount() }
      }
      const addAccountFlow = async () => {
        setMsg('正在发起登录…')
        try {
          const r = await fetch('/api/dsh-workbuddy/login/start', { method: 'POST' }).then((x) => x.json())
          if (!r.ok) { setMsg('发起登录失败：' + (r.error || '')); return }
          try { window.open(r.url, '_blank') } catch (e) {}
          setMsg('已打开 WorkBuddy 登录页，请在该页面完成登录…')
          const t0 = Date.now()
          const timer = setInterval(async () => {
            if (Date.now() - t0 > 300000) { clearInterval(timer); setMsg('登录超时，请重试'); return }
            try {
              const p = await fetch('/api/dsh-workbuddy/login/poll', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ state: r.state }) }).then((x) => x.json())
              if (p.ok && p.status === 'done') { clearInterval(timer); setAcc(p); void reloadAccount(); setMsg('已添加账号：' + ((p.account && p.account.name) || '')) }
              else if (!p.ok) { clearInterval(timer); setMsg('登录失败：' + (p.error || p.status || '')) }
            } catch (e) {}
          }, 2000)
        } catch (e) { setMsg('发起登录失败') }
      }
      const c = d && d.credits
      const remC = c ? num(c.remainingPercent) : null

      const detected = !!(acc && acc.magpie && acc.magpie.detected)
      const viaMagpie = !!(acc && acc.viaMagpie)
      const ci = acc && acc.checkin
      return h('div', { className: 'wbx' }, [
        h('div', { key: 'head', className: 'wbx-head' }, [
          h('div', { key: 't', className: 'wbx-title', style: { display: 'flex', alignItems: 'center', gap: 8 } }, [
            h('span', { key: 'x' }, 'WorkBuddy 用量 / 余额'),
            d && d.plan ? h('span', {
              key: 'p', className: 'wbx-sub',
              style: { padding: '1px 7px', borderRadius: 999, border: '0.5px solid var(--dsw-alias-border-l2)', color: d.isPaid ? '#2f9e63' : 'var(--dsw-alias-label-tertiary)' },
            }, (d.plan || '') + (d.isPaid === true ? ' · 付费' : d.isPaid === false ? ' · 免费' : '')) : null,
          ]),
          h('button', { key: 'r', className: 'wbx-btn', disabled: busy, onClick: () => loadAll(true) }, busy ? '刷新中…' : '刷新'),
        ]),
        h(Metric, {
          key: 'credits', label: '积分总量 · ' + balanceLabel(d),
          value: isNum(c?.remaining) ? trimNum(c.remaining) : '未知', sub: '剩余积分',
          pct: remC, pctText: remC !== null ? Math.round(remC) + '%' : '', color: colorFor(remC),
          rows: [
            ['已用 / 额度', c ? String(c.display || '—') : '—'],
            ...(c && typeof c.resetsAt === 'string' ? [['重置', new Date(c.resetsAt).toLocaleString()]] : []),
          ],
        }),
        // 账号：点「使用此账号」即固定用该账号（single 模式）；「恢复自动轮流」回到按请求轮换。
        h('div', { key: 'accts', className: 'wbx-card' }, [
          h('div', { key: 'h', className: 'wbx-row' }, [
            h('span', { key: 'l', className: 'wbx-lab' }, '账号 · ' + (acc ? acc.accounts.length : 0) + ' 个' + (acc ? (acc.mode === 'single' ? ' · 固定使用' : ' · 自动轮流') : '')),
            h('span', { key: 'ops', style: { display: 'inline-flex', alignItems: 'center', gap: 8 } }, [
              acc && acc.mode === 'single' ? h('button', { key: 'auto', className: 'wbx-btn', onClick: useAutoRotate }, '恢复自动轮流') : null,
              h('button', { key: 'add', className: 'wbx-btn', onClick: addAccountFlow }, '＋ 添加账号'),
            ]),
          ]),
        ].concat((acc && acc.accounts ? acc.accounts : []).map((a) => {
          const current = acc.mode === 'single' && acc.active === a.id
          const showing = acc.mode !== 'single' && acc.active === a.id
          return h('div', { key: a.id, className: 'wbx-acct' }, [
            h('span', { key: 'n' }, [h('span', { key: 'd', className: 'wbx-dot', style: current || showing ? undefined : { opacity: 0.35 } }), a.name || a.uid || a.id]),
            h('span', { key: 's', style: { display: 'inline-flex', alignItems: 'center', gap: 8 } }, [
              h('span', { key: 'st', className: 'wbx-lab' }, viaMagpie ? '直连账号' : current ? '使用中' : showing ? '面板显示中' : '已登录'),
              current || viaMagpie ? null : h('button', { key: 'use', className: 'wbx-btn', onClick: () => switchAccount(a) }, '使用此账号'),
            ]),
          ])
        })).concat(acc && acc.accounts && acc.accounts.length === 0 ? [h('div', { key: 'none', className: 'wbx-lab' }, '暂无账号，运行 node lib/login.js 添加')] : [])),
        // Magpie 接入（滑动开关）
        h('div', { key: 'magpie', className: 'wbx-card' }, [
          h('div', { key: 'h', className: 'wbx-row' }, [
            h('div', { key: 'l' }, [
              h('div', { key: 't', style: { fontWeight: 600, fontSize: 13 } }, 'Magpie 接入'),
              h('div', { key: 's', className: 'wbx-sub' }, detected ? (viaMagpie ? '模型与数据都走 Magpie' : '直连 copilot.tencent.com（不走 Magpie）') : '未检测到本机 Magpie'),
            ]),
            h(Switch, { key: 'sw', checked: viaMagpie, disabled: !detected, title: detected ? '切换是否走 Magpie' : '未检测到 Magpie', onChange: async () => { if ((await post({ viaMagpie: !viaMagpie }))?.ok) await reloadAccount() } }),
          ]),
          !detected ? h('div', { key: 'ins', className: 'wbx-row' }, [
            h('span', { key: 'k', className: 'wbx-sub' }, '装好并启动 Magpie 后此开关自动可用'),
            h('button', { key: 'b', className: 'wbx-btn', onClick: () => window.open((acc.magpie && acc.magpie.url) || 'https://github.com/yetone/magpie-releases', '_blank') }, '安装 Magpie'),
          ]) : null,
        ]),
        h('div', { key: 'checkin', className: 'wbx-card' }, [
          h('div', { key: 'h', className: 'wbx-row' }, [
            h('div', { key: 'l' }, [
              h('div', { key: 't', style: { fontWeight: 600, fontSize: 13 } }, '每日自动签到'),
              h('div', { key: 's', className: 'wbx-sub' }, '每天自动领取 WorkBuddy 签到积分'),
              (ci && ci.status)
                ? h('div', { key: 'chips', className: 'wbx-chips', style: { marginTop: 6 } }, [
                  h('span', { key: 'st', className: 'wbx-chip ' + (ci.status.today_checked_in ? 'ok' : 'warn') }, (ci.status.today_checked_in ? '今日已签到' : '今日未签到')),
                  h('span', { key: 'streak', className: 'wbx-chip dim' }, '连续 ' + (ci.status.streak_days || 0) + ' 天'),
                  h('span', { key: 'daily', className: 'wbx-chip dim' }, '+' + (ci.status.daily_credit || 0) + ' 积分/天'),
                  (ci.status.active === false) ? h('span', { key: 'inactive', className: 'wbx-chip warn' }, '该账号未开启签到') : null,
                ])
                : null,
            ]),
            h(Switch, { key: 'sw', checked: !!(ci && ci.enabled), onChange: () => post({ autoCheckin: !(ci && ci.enabled) }) }),
          ]),
          (ci && ci.last && ci.last.results && ci.last.results.length)
            ? h('div', { key: 'last', className: 'wbx-chips', style: { marginTop: 6 } }, [
              h('span', { key: 't', className: 'wbx-chip dim' }, '最近一次 ' + new Date(ci.last.at).toLocaleTimeString()),
              ...ci.last.results.map((r, i) => h('span', {
                key: 'r' + i,
                className: 'wbx-chip ' + (r.status === 'claimed' ? 'ok' : r.status === 'error' || r.status === 'failed' ? 'warn' : 'dim'),
              }, (r.name || '-') + ' · ' + (r.status === 'claimed' ? '已领取' : r.status === 'already' ? '已签到' : r.status === 'failed' ? '未成功' : '出错'))),
            ])
            : null,
        ]),
        (acc && acc.env) ? h('div', { key: 'env', className: 'wbx-card' }, [
          h('div', { key: 'h', className: 'wbx-row' }, [
            h('div', { key: 'l' }, [
              h('div', { key: 't', style: { fontWeight: 600, fontSize: 13 } }, '环境自检'),
              h('div', { key: 's', className: 'wbx-sub' }, 'DSH ' + (acc.env.dsh || '未知') + ' · 插件 ' + (acc.env.plugin || '?')),
            ]),
            h('span', {
              key: 'st', className: 'wbx-sub',
              style: { color: acc.env.needsUpdate ? '#e5484d' : acc.env.verifiedOk ? '#2f9e63' : undefined },
            }, acc.env.needsUpdate ? '⚠ 不支持' : acc.env.verifiedOk ? '已验证' : acc.env.status === 'compatible-unverified' ? '兼容范围内，未验证' : '版本未知'),
          ]),
          acc.env.needsUpdate
            ? h('div', { key: 'w', className: 'wbx-sub', style: { color: '#e5484d' } }, acc.env.reason === 'missing-api' ? ('DSH 更新后缺少本插件依赖的接口：' + (((acc.env.capabilities || {}).missing || []).join(', ') || '未知') + '，插件需要跟进更新。') : ('DSH ' + acc.env.dsh + ' 不在插件声明的兼容范围内。'))
            : null,
          acc.env.pluginOutdated
            ? h('div', { key: 'u', className: 'wbx-sub' }, '插件有新版本 ' + acc.env.latestPlugin + '（当前 ' + acc.env.plugin + '），可运行 dsh plugin add workbuddy-monitor 升级。')
            : null,
        ]) : null,
        msg ? h('div', { key: 'm', className: 'wbx-note', style: { color: 'var(--dsw-alias-state-error-primary)' } }, msg) : null,
        h('div', { key: 'note', className: 'wbx-note' }, '添加账号：node lib/login.js 名称 · 默认多个账号自动轮流使用；点「使用此账号」后直连失败不会换号，点「恢复自动轮流」还原；开启「每日自动签到」后每天自动领取积分；勾选 Magpie 接入后模型与监控数据都走本机 Magpie 网关'),
      ])
    }
    exports.inject = ['slots']
    // ── 模型选择器里的 WorkBuddy 显示信息：倍率（如 0.29x）、标签（限时免费 …）、繁忙程度 ──
    // DSH 的 conversation.input.model.label 是全局 single 槽位：所有 provider 共用，所以
    // 非 WorkBuddy 的 model 必须原样渲染（与内置 fallback 一致：badge 前置 + 名字）。
    const MODEL_META_ENDPOINT = '/api/dsh-workbuddy/model-meta'
    // 一个模块级缓存：所有 ModelLabel 实例共用一次请求（20+ 个选项行不会各发一遍）。
    const modelMetaStore = { data: null, at: 0, inflight: null, lastAttempt: 0 }
    function readModelMeta(force = false) {
      const now = Date.now()
      if (modelMetaStore.inflight) return modelMetaStore.inflight
      if (!force && modelMetaStore.data && now - modelMetaStore.at < 60000) return Promise.resolve(modelMetaStore.data)
      if (force && now - modelMetaStore.lastAttempt < 3000) return Promise.resolve(modelMetaStore.data)
      modelMetaStore.lastAttempt = now
      // force：菜单每次打开时绕过宿主 30 秒缓存，及时反映免费/付费线路切换后的最新状态。
      let request
      try {
        request = fetch(MODEL_META_ENDPOINT + (force ? '?fresh=1' : ''), { headers: { accept: 'application/json' } })
      } catch {
        // fetch 同步抛错（异常环境）：保留上一次可用数据，没有数据时前端退回普通模型名。
        modelMetaStore.inflight = null
        return Promise.resolve(modelMetaStore.data)
      }
      const current = Promise.resolve(request)
        .then((r) => (r && typeof r.json === 'function' ? r.json() : null))
        .then((j) => {
          const models = j && j.ok && j.models && typeof j.models === 'object' && !Array.isArray(j.models) ? j.models : null
          if (models) { modelMetaStore.data = models; modelMetaStore.at = Date.now() }
          return modelMetaStore.data
        })
        .catch(() => modelMetaStore.data)
      modelMetaStore.inflight = current
      // 只清理自己这一轮（并发时可能有更新的请求已经接替 inflight）。
      void current.finally(() => { if (modelMetaStore.inflight === current) modelMetaStore.inflight = null })
      return modelMetaStore.inflight
    }
    function useModelMeta(active) {
      const [data, setData] = React.useState(modelMetaStore.data)
      React.useEffect(() => {
        if (!active) return undefined
        let alive = true
        const refresh = (force) => { void Promise.resolve(readModelMeta(force)).then((d) => { if (alive) setData(d) }).catch(() => {}) }
        refresh(true)
        const timer = setInterval(() => refresh(true), 60000)
        return () => { alive = false; clearInterval(timer) }
      }, [active])
      return data
    }
    function textOf(t) {
      if (typeof t === 'string') return t
      if (t && typeof t === 'object') return t.zh || t['zh-cn'] || t.en || ''
      return ''
    }
    // 与 WorkBuddy 的 ModelBadge 一样：只接受 data:image/svg+xml;base64（限长）或 http(s) 图标地址。
    function safeBadgeIcon(icon) {
      if (typeof icon !== 'string' || !icon) return ''
      if (icon.startsWith('data:image/svg+xml;base64,')) {
        const data = icon.slice(26)
        return icon.length <= 65536 && data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data) ? icon : ''
      }
      try {
        const u = new URL(icon)
        return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : ''
      } catch { return '' }
    }
    // WorkBuddy 官方 TierMemberIcon / TierFlagshipIcon（12×12，颜色跟随 currentColor）。
    function tierIcon(level, key) {
      if (level === 'flagship') {
        return h('span', { key, className: 'wb-ml-badge-tier-icon', 'aria-hidden': 'true' },
          h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none' },
            h('path', { fill: 'currentColor', fillRule: 'evenodd', transform: 'matrix(1 0 0 1 -0.00195312 1.39746)', d: WB_TIER_FLAGSHIP_PATH_1 }),
            h('path', { fill: 'currentColor', transform: 'matrix(1 0 0 1 3.82324 5.25)', d: WB_TIER_FLAGSHIP_PATH_2 })))
      }
      return h('span', { key, className: 'wb-ml-badge-tier-icon', 'aria-hidden': 'true' },
        h('svg', { width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none' },
          h('path', { fill: 'currentColor', fillRule: 'evenodd', transform: 'matrix(1 0 0 1 0.682606 0.684361)', d: WB_TIER_MEMBER_PATH })))
    }
    // WorkBuddy 官方 IconEnterprise：金色企业版图标（主列表只显示图标，不带文字）。
    function enterpriseIcon(key, label) {
      return h('span', { key, className: 'wb-ml-badge-enterprise', title: label || undefined, 'aria-label': label || undefined, role: 'img' },
        h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': 'true' },
          h('path', { fill: '#D8A85C', transform: 'matrix(1 0 0 1 2.7207 0.75)', d: WB_ENTERPRISE_PATH })))
    }
    // WorkBuddy 的标签：主列表统一品牌绿；有 badge.icon 时以 mask 方式画官方促销图标（颜色跟随文字）；
    // tier 标签用 WorkBuddy 官方 Tier 图标；企业版标签用官方 IconEnterprise；空 label 时渲染为纯图标。
    // brand=false 用于非 WorkBuddy（DSH 内置）标签，按 tone 着色。
    function badgeNode(badge, key, brand) {
      if (!badge || typeof badge !== 'object') return null
      const text = textOf(badge.text)
      if (brand && (text.trim() === '企业版' || text.trim() === '腾讯专属')) return enterpriseIcon(key, text.trim())
      const icon = safeBadgeIcon(badge.icon)
      const tier = brand && typeof badge.tier === 'string' && badge.tier ? badge.tier : ''
      if (!text && !icon && !tier) return null
      const cls = 'wb-ml-badge'
        + (icon || tier ? ' wb-ml-badge-with-icon' : '')
        + (!text && (icon || tier) ? ' wb-ml-badge-icon-only' : '')
        + (brand ? ' wb-ml-badge-brand' : (icon || tier ? '' : ' wb-ml-badge-' + (badge.tone || 'neutral')))
      const children = []
      if (tier) children.push(tierIcon(tier, 'i'))
      else if (icon) children.push(h('span', { key: 'i', className: 'wb-ml-badge-icon', style: { WebkitMaskImage: 'url("' + icon + '")', maskImage: 'url("' + icon + '")' }, 'aria-hidden': 'true' }))
      if (text) children.push(h('span', { key: 't' }, text))
      return h('span', { key, className: cls }, children)
    }
    // 与 DSH 内置 fallback 一致：trigger 的 badge 在名字前，菜单/选项行在名字后。
    function builtinLabel(model, placement) {
      if (!model) return ''
      const name = model.name || model.id || ''
      if (!model.badge) return name
      const badge = badgeNode({ text: model.badge.text, tone: model.badge.tone }, 'b', false)
      return placeBadge(name, badge, placement)
    }
    function placeBadge(name, badge, placement) {
      if (placement === 'trigger') return h('span', { className: 'wb-ml-badged' }, [badge, ' ', h('span', { key: 'n', className: 'wb-ml-name' }, name)])
      return h('span', { className: 'wb-ml-badged' }, [h('span', { key: 'n', className: 'wb-ml-name' }, name), ' ', badge])
    }
    function busyLabel(level) {
      if (level === 'idle' || level === 'normal') return '空闲'
      if (level === 'busy') return '轻微拥堵'
      if (level === 'congested') return '极度拥堵'
      if (level === 'unavailable') return '不可用'
      return ''
    }
    const WB_CONGESTED_PATH = 'M1.3125 0Q1.7655 0 2.0859 0.3204Q2.4062 0.6407 2.4062 1.0938Q2.4062 1.5468 2.0859 1.8671Q1.7655 2.1875 1.3125 2.1875Q0.8595 2.1875 0.5391 1.8671Q0.2187 1.5468 0.2188 1.0938Q0.2187 0.6407 0.5391 0.3204Q0.8595 0 1.3125 0ZM4.8125 0Q5.2655 0 5.5859 0.3204Q5.9062 0.6407 5.9062 1.0938Q5.9062 1.5468 5.5859 1.8671Q5.2655 2.1875 4.8125 2.1875Q4.3595 2.1875 4.0391 1.8671Q3.7187 1.5468 3.7188 1.0938Q3.7187 0.6407 4.0391 0.3204Q4.3595 0 4.8125 0ZM9.4062 1.0938Q9.4062 0.6407 9.0859 0.3204Q8.7655 0 8.3125 0Q7.8595 0 7.5391 0.3204Q7.2187 0.6407 7.2188 1.0938Q7.2187 1.5468 7.5391 1.8671Q7.8595 2.1875 8.3125 2.1875Q8.7655 2.1875 9.0859 1.8671Q9.4062 1.5468 9.4062 1.0938ZM2.625 3.9375L2.625 5.6875Q2.625 5.9676 2.5106 6.2233Q2.3963 6.479 2.1875 6.6658L2.1875 10.0625Q2.1875 10.2437 2.0594 10.3719Q1.9312 10.5 1.75 10.5L0.875 10.5Q0.6938 10.5 0.5656 10.3719Q0.4375 10.2437 0.4375 10.0625L0.4375 6.6658Q0.2287 6.479 0.1144 6.2233Q0 5.9676 0 5.6875L0 3.9375Q0 3.3938 0.3844 3.0094Q0.7688 2.625 1.3125 2.625Q1.8562 2.625 2.2406 3.0094Q2.625 3.3938 2.625 3.9375ZM6.125 5.6875L6.125 3.9375Q6.125 3.3938 5.7406 3.0094Q5.3562 2.625 4.8125 2.625Q4.2688 2.625 3.8844 3.0094Q3.5 3.3938 3.5 3.9375L3.5 5.6875Q3.5 5.9676 3.6144 6.2233Q3.7287 6.479 3.9375 6.6658L3.9375 10.0625Q3.9375 10.2437 4.0656 10.3719Q4.1938 10.5 4.375 10.5L5.25 10.5Q5.4312 10.5 5.5594 10.3719Q5.6875 10.2437 5.6875 10.0625L5.6875 6.6658Q5.8963 6.479 6.0106 6.2233Q6.125 5.9676 6.125 5.6875ZM9.625 3.9375L9.625 5.6875Q9.625 5.9676 9.5106 6.2233Q9.3963 6.479 9.1875 6.6658L9.1875 10.0625Q9.1875 10.2437 9.0594 10.3719Q8.9312 10.5 8.75 10.5L7.875 10.5Q7.6938 10.5 7.5656 10.3719Q7.4375 10.2437 7.4375 10.0625L7.4375 6.6658Q7.2287 6.479 7.1144 6.2233Q7 5.9676 7 5.6875L7 3.9375Q7 3.3938 7.3844 3.0094Q7.7688 2.625 8.3125 2.625Q8.8562 2.625 9.2406 3.0094Q9.625 3.3938 9.625 3.9375Z'
    const WB_UNAVAILABLE_PATH = 'M7.1 0Q10.0409 0 12.1205 2.0795Q14.2 4.1591 14.2 7.1Q14.2 10.0409 12.1205 12.1205Q10.0409 14.2 7.1 14.2Q4.1591 14.2 2.0795 12.1205Q0 10.0409 0 7.1Q0 4.1591 2.0795 2.0795Q4.1591 0 7.1 0ZM7.1 1.2Q4.6561 1.2 2.9281 2.9281Q1.2 4.6561 1.2 7.1Q1.2 9.5439 2.9281 11.2719Q4.6561 13 7.1 13Q9.5439 13 11.2719 11.2719Q13 9.5439 13 7.1Q13 4.6561 11.2719 2.9281Q9.5439 1.2 7.1 1.2ZM7.6986 8.6L7.6986 3.1L6.4986 3.1L6.4986 8.6L7.6986 8.6ZM6.4986 11.1L6.4986 9.9L7.6986 9.9L7.6986 11.1L6.4986 11.1Z'
        // WorkBuddy 官方图标路径（从 WorkBuddy.app/Contents/Resources/app.asar 原样提取）
    const WB_TIER_MEMBER_PATH = "M5.3093 0Q6.5021 0 7.3455 0.8434Q8.1889 1.6869 8.1889 2.8796Q8.1889 4.0724 7.3455 4.9159Q6.5021 5.7593 5.3093 5.7593Q4.1165 5.7593 3.2731 4.9159Q2.4297 4.0724 2.4297 2.8796Q2.4297 1.6869 3.2731 0.8434Q4.1165 0 5.3093 0ZM5.3093 0.9Q4.4893 0.9 3.9095 1.4798Q3.3297 2.0596 3.3297 2.8796Q3.3297 3.6996 3.9095 4.2795Q4.4893 4.8593 5.3093 4.8593Q6.1293 4.8593 6.7091 4.2795Q7.2889 3.6996 7.2889 2.8796Q7.2889 2.0597 6.7091 1.4798Q6.1293 0.9 5.3093 0.9ZM5.8175 7.455L6.4052 6.5915C6.5626 6.3602 6.6413 6.2445 6.7597 6.1819C6.8782 6.1192 7.0181 6.1192 7.2979 6.1192L8.9899 6.1192C9.2697 6.1192 9.4096 6.1192 9.528 6.1819C9.6465 6.2445 9.7252 6.3602 9.8826 6.5915L10.4703 7.455L10.4703 7.455C10.7132 7.812 10.8347 7.9904 10.8153 8.1855C10.7959 8.3806 10.6416 8.5317 10.3332 8.8339L8.8995 10.2382C8.5433 10.5872 8.3652 10.7626 8.1439 10.7626C7.9226 10.7626 7.7445 10.5872 7.3883 10.2382L5.9546 8.8339C5.6461 8.5317 5.4919 8.3806 5.4725 8.1855C5.4531 7.9904 5.5746 7.8119 5.8175 7.455ZM2.8797 7.3791L5.3093 7.3791L5.3093 6.4791L2.8797 6.4791Q1.6869 6.4791 0.8434 7.3225Q0 8.1659 -0 9.3587Q0 9.7128 0.2504 9.9633Q0.5008 10.2137 0.8549 10.2136L5.3093 10.2136L5.3093 9.3137L0.9004 9.3137Q0.916 8.5227 1.4798 7.9589Q2.0597 7.3791 2.8797 7.3791ZM8.1439 9.7186L6.4769 8.0857L7.2027 7.0192L9.085 7.0192L9.8108 8.0857L8.1439 9.7186Z"
    const WB_TIER_FLAGSHIP_PATH_1 = "M1.3492 2.4318C1.3592 1.5676 1.4427 0.8853 1.5945 0.4148C1.6796 0.1578 1.7413 0.0577 1.8431 0.0161C1.9048 -0.009 2.0483 0.0111 2.2034 0.0661C2.5922 0.208 3.3295 0.7084 4.0986 1.354L4.1787 1.4208L4.474 1.3607C4.9645 1.2606 5.2731 1.2239 5.8137 1.2056C6.3776 1.1856 6.9681 1.2423 7.5921 1.3774L7.7923 1.4208L8.0258 1.2306C8.865 0.5449 9.579 0.0945 9.946 0.0194C10.0729 -0.0073 10.0795 -0.0073 10.1429 0.0244C10.2463 0.0744 10.3097 0.1746 10.3831 0.4048C10.555 0.942 10.6685 1.9079 10.6484 2.6653L10.6401 2.959L10.7618 3.1425C10.8787 3.321 11.0505 3.648 11.1105 3.8047C11.1372 3.8765 11.1439 3.8815 11.209 3.8915C11.5026 3.9366 11.7745 4.2586 11.9097 4.724C12.0314 5.1428 12.0348 5.74 11.9197 6.1704C11.8997 6.2388 11.8446 6.379 11.7962 6.4791C11.6244 6.8294 11.3608 7.0363 11.0822 7.038C11.0254 7.038 11.0188 7.043 10.9587 7.1497C10.6768 7.6602 10.2497 8.0856 9.6924 8.4193C9.0652 8.793 8.186 9.0466 7.1317 9.155C6.5644 9.2151 5.3015 9.2201 4.7626 9.1667C3.473 9.0366 2.5505 8.7396 1.8881 8.2408C1.4927 7.9439 1.1074 7.5001 0.9338 7.1431C0.8888 7.048 0.8788 7.038 0.8121 7.0213C0.4567 6.9329 0.1614 6.5225 0.0397 5.9503C-0.0087 5.7217 -0.0137 5.2261 0.0296 4.9876C0.1331 4.4304 0.4067 4.0317 0.7687 3.9082C0.8621 3.8765 0.8655 3.8749 0.9155 3.7597C0.9972 3.5712 1.139 3.3043 1.2458 3.1408L1.3442 2.9873L1.3492 2.4318ZM2.3892 1.2495Q2.3173 1.7383 2.3092 2.4429L2.3042 2.996L2.3017 3.2725L2.0541 3.6588Q1.91 3.8794 1.7963 4.1416Q1.5837 4.6307 1.1109 4.8054Q1.1038 4.8138 1.0941 4.8279Q1.0139 4.9449 0.9735 5.1628Q0.9184 5.466 0.9789 5.7514Q1.028 5.9823 1.1171 6.1059Q1.1193 6.109 1.1213 6.1117Q1.5767 6.2576 1.8014 6.7321Q1.9875 7.1149 2.4646 7.4732Q3.2264 8.0469 4.859 8.2115Q5.9262 8.3173 7.0306 8.2004Q8.4251 8.0569 9.2011 7.5946Q9.8215 7.2231 10.1184 6.6856Q10.4135 6.161 10.9174 6.0893Q10.9251 6.075 10.9343 6.0564Q10.9778 5.9663 10.9957 5.9095Q11.118 5.4396 10.9879 4.9921Q10.9543 4.8764 10.9128 4.8084Q10.4073 4.6683 10.2107 4.1392Q10.1313 3.9322 9.9585 3.6681L9.8402 3.4898L9.6718 3.2361L9.6888 2.638Q9.7096 1.853 9.6009 1.2401Q9.2202 1.4944 8.6332 1.974L8.3985 2.1652L8.0403 2.4568L7.3887 2.3156Q6.5741 2.1392 5.8477 2.165Q5.2319 2.1858 4.666 2.3013L4.3701 2.3615L3.9181 2.4534L3.4838 2.0913Q2.8265 1.5395 2.3892 1.2495Z"
    const WB_TIER_FLAGSHIP_PATH_2 = "M0.0543 0.1086C0.0315 0.063 0.0163 0.0379 0.0288 0.0178C0.0412 -0.0023 0.0704 0 0.1213 0L1.2574 0L2.1082 1.7017C2.1349 1.755 2.1483 1.7895 2.1753 1.7895C2.2023 1.7895 2.2157 1.755 2.2424 1.7017L3.0932 0L4.2303 0C4.2813 0 4.3105 -0.0023 4.3229 0.0178C4.3354 0.0379 4.3202 0.063 4.2974 0.1086L2.8048 3.0938L1.5469 3.0938L0.0543 0.1086Z"
    const WB_ENTERPRISE_PATH = "M-1.0065 2.221L2.8206 2.221L3.2262 -0.0907L3.3798 -0.9661L9.7732 4.1765L10.9345 5.1106L6.273 5.1106L4.9578 12.5909L4.8815 13.025L0.9211 13.025L2.3127 5.1106L1.0099 5.1106L-0.4305 3.0464L-1.0065 2.221ZM1.5575 4.0606L3.5634 4.0606L3.4551 4.6765L2.1719 11.975L4 11.975L5.3915 4.0606L7.9538 4.0606L4.1068 0.9661L3.7024 3.271L3.2615 3.271L1.0065 3.271L1.5575 4.0606Z"
    // WorkBuddy 主选择器（busyDisplay="icon"）的官方显示规则，图标路径均取自 WorkBuddy app.asar：
    //   congested   → CongestedIcon（红色三个排队小人，显示在倍率左侧）
    //   unavailable → ErrorCircleIcon（红色感叹号圆环，隐藏标签与倍率）
    //   idle / normal / busy / unknown → 行内不显示（空闲即默认状态，繁忙文案留在悬停子菜单）
    function busyIcon(level, key) {
      if (level === 'congested') {
        return h('span', { key, className: 'wb-ml-busy-icon wb-ml-busy-congested', title: busyLabel(level), 'aria-label': busyLabel(level), role: 'img' }, h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': 'true' },
          h('path', { fill: 'currentColor', fillRule: 'evenodd', transform: 'matrix(1 0 0 1 2.1875 1.75)', d: WB_CONGESTED_PATH })))
      }
      if (level === 'unavailable') {
        return h('span', { key, className: 'wb-ml-busy-icon wb-ml-busy-unavailable', title: busyLabel(level), 'aria-label': busyLabel(level), role: 'img' }, h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
          h('path', { fill: 'currentColor', fillRule: 'evenodd', transform: 'matrix(1 0 0 1 0.9 0.899994)', d: WB_UNAVAILABLE_PATH })))
      }
      return null
    }
    /** conversation.input.model.label 的 single 槽位（全局唯一）：WorkBuddy 模型显示倍率/标签/繁忙，其它 provider 原样。 */
    function ModelLabel(props) {
      const { provider, model, placement } = props || {}
      const isWb = !!provider && provider.id === 'workbuddy'
      const meta = useModelMeta(isWb)
      if (!isWb) return builtinLabel(model, placement)
      const name = (model && (model.name || model.id)) || ''
      const m = meta && model ? meta[model.id] : null
      if (!m || typeof m !== 'object' || Array.isArray(m)) return builtinLabel(model, placement)
      const unavailable = m.busy === 'unavailable'
      const badges = []
      // WorkBuddy 在不可用时隐藏标签与倍率，只保留错误图标。
      const list = unavailable || !Array.isArray(m.badges) ? [] : m.badges.slice(0, 3)
      for (let i = 0; i < list.length; i++) {
        const node = badgeNode(list[i], 'b' + i, true)
        if (node) badges.push(node)
      }
      const main = h('span', { className: 'wb-ml-main' }, [
        h('span', { key: 'n', className: 'wb-ml-name' }, name),
        ...badges,
      ])
      const right = []
      // 与 WorkBuddy 主列表一致：只有极度拥堵/不可用显示官方图标（倍率左侧）。
      const glyph = (m.busy === 'congested' || m.busy === 'unavailable') ? busyIcon(m.busy, 'bi') : null
      if (glyph) right.push(glyph)
      const credits = typeof m.credits === 'string' || typeof m.credits === 'number' ? String(m.credits) : ''
      if (!unavailable && credits) right.push(h('span', { key: 'c', className: 'wb-ml-credits' }, credits))
      const title = typeof m.description === 'string' && m.description ? m.description : undefined
      if (placement === 'option') {
        // 模型选项行：左边名称/标签/繁忙度，右边 [拥堵图标] + 倍率（与 WorkBuddy 模型列表一致）。
        return h('span', { className: 'wb-ml wb-ml-option' + (unavailable ? ' wb-ml-unavailable' : ''), title }, [
          main,
          h('span', { key: 'r', className: 'wb-ml-right' }, right),
        ])
      }
      return h('span', { className: 'wb-ml' + (unavailable ? ' wb-ml-unavailable' : ''), title }, [main, ...right])
    }
    exports.apply = function (ctx) {
      try {
      ctx.slots.inject('settings.section', () => ctx.slots.register({ name: 'settings.section', id: 'workbuddy-usage', order: 60, label: () => 'WorkBuddy 用量' }, UsagePanel))
      // 模型选择器里的倍率/标签/繁忙程度（conversation.input.model.label 全局 single 槽位）
      try {
        ctx.slots.inject('conversation.input.model.label', () => ctx.slots.register({ name: 'conversation.input.model.label' }, ModelLabel))
      } catch (e) { try { console.warn('[workbuddy-monitor] model label slot unavailable:', e && e.message) } catch (x) {} }
      // 输入框右侧圆环徽标（积分），仅在 WorkBuddy 模型下显示
      try {
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'workbuddy-usage-badge',
          order: 90,
          inject: () => ({}),
        }, UsageBadge))
      } catch (e) { try { console.warn('[workbuddy-monitor] badge slot unavailable:', e && e.message) } catch (x) {} }
      // 设置区导航图标：用量表盘
      ctx.slots.inject('settings.section.icon', () => ctx.slots.register({ name: 'settings.section.icon', id: 'workbuddy-usage' }, (owner = {}) => {
        const size = owner.size || 16
        return h('svg', {
          width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
          strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
        }, [
          h('path', { key: 'a', d: 'M4.6 18a8 8 0 1 1 14.8 0' }),
          h('path', { key: 'b', d: 'M12 14.6 15.6 9.4' }),
          h('circle', { key: 'c', cx: 12, cy: 14.6, r: 1.4, fill: 'currentColor', stroke: 'none' }),
        ])
      }))
      } catch (error) {
        try { console.warn('[workbuddy-monitor] client apply failed:', error) } catch (e) {}
      }
    }
    return module.exports
  },
})
