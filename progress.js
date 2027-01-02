// Practice data: what is kept, how two copies are merged, and what the numbers say. No browser code, so it runs under node for tests.
// A log entry is { t: time, id, n: name, m: minutes, p: [pose ids], cam, e: ended early, h: how it felt 1-3, s: [step records from Session.record()] }.
import { POSES, TEMPLATES, FOCUS } from './coach.js'
import { isMed } from './meditate.js'
import { findPlan } from './plans.js'

const DAY = 86400000, known = id => typeof id === 'string' && Object.hasOwn(POSES, id)
const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined
const mean = a => a.reduce((x, y) => x + y, 0) / a.length
export const dayStart = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }
// Monday of the week, by calendar date so clock changes do not shift it.
export const weekStart = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7).getTime() }

// ---- storage format
function cleanEntry(e) {
  if (!e || !num(e.t, 1, 1e14)) return null
  const o = { t: e.t, id: String(e.id || '').slice(0, 40), n: String(e.n || 'Session').slice(0, 40), m: num(e.m, 1, 600) || 1, p: (Array.isArray(e.p) ? e.p : []).filter(known).slice(0, 40) }
  if (e.cam) o.cam = 1
  if (e.e) o.e = 1
  if ([1, 2, 3].includes(e.h)) o.h = e.h
  if (/^[a-z]{1,12}:\d{1,2}$/.test(e.pl)) o.pl = e.pl // a day of a plan, see plans.js
  if (Array.isArray(e.s)) o.s = e.s.filter(s => s && known(s.p)).slice(0, 80).map(s => {
    const r = { p: s.p, g: num(s.g, 1, 3600) || 1, d: num(s.d, 0, 3600) || 0 }
    for (const [k, hi] of [['b', 1], ['r', 1], ['x', 1], ['c', 99], ['f', 100], ['v', 180], ['s', 600], ['m', 1]]) { const v = num(s[k], 0, hi); if (v !== undefined) r[k] = v }
    return r
  })
  return o
}
// Accepts anything read from a file or from Drive, and keeps only what makes sense.
export function cleanData(d) {
  if (!d || d.app !== 'sthira' || !Array.isArray(d.log)) return null
  return {
    app: 'sthira', v: 1,
    log: d.log.map(cleanEntry).filter(Boolean),
    days: (Array.isArray(d.days) ? d.days : []).filter(x => /^\d{4}-\d\d-\d\d$/.test(x)),
    n: num(d.n, 0, 1e6) || 0,
    custom: (Array.isArray(d.custom) ? d.custom : []).filter(c => c && typeof c.id === 'string' && Array.isArray(c.items)).slice(0, 200),
    gone: (Array.isArray(d.gone) ? d.gone : []).filter(x => typeof x === 'string').slice(-500),
    plan: d.plan && num(d.plan.t, 1, 1e14) ? { id: findPlan(d.plan.id)?.id || '', t: d.plan.t } : { id: '', t: 0 }
  }
}
// Two copies become one: nothing practised on either is lost, and a session deleted on one stays deleted.
export function merge(a, b) {
  const log = new Map(); for (const e of [...b.log, ...a.log]) log.set(e.t, { ...log.get(e.t), ...e })
  const gone = [...new Set([...a.gone, ...b.gone])], custom = new Map(); for (const c of [...b.custom, ...a.custom]) if (!gone.includes(c.id)) custom.set(c.id, c)
  const all = [...log.values()].sort((x, y) => x.t - y.t)
  return { app: 'sthira', v: 1, log: all.slice(-2000), days: [...new Set([...a.days, ...b.days])].sort(), n: Math.max(a.n, b.n, all.length), custom: [...custom.values()], gone, plan: (b.plan?.t || 0) > (a.plan?.t || 0) ? b.plan : a.plan }
}
export function toCSV(log) {
  const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }, two = n => String(n).padStart(2, '0')
  const rows = [['Date', 'Time', 'Session', 'Session minutes', 'How it felt', 'Pose', 'Side', 'Goal', 'Done', 'Unit', 'Tracked by camera', 'Time in pose %', 'Measure', 'Degrees', 'Longest still seconds', 'Corrections']]
  for (const e of log) {
    const d = new Date(e.t), head = [`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, `${two(d.getHours())}:${two(d.getMinutes())}`, e.n, e.m, ['', 'Easy', 'Just right', 'Hard'][e.h || 0]]
    for (const s of e.s?.length ? e.s : [null]) rows.push(s ? [...head, POSES[s.p].name, s.b ? 'other side' : '', s.g, s.d, s.r ? 'times' : 'seconds', s.x ? 'yes' : 'no', s.f, s.v === undefined ? '' : POSES[s.p].measure?.label, s.v, s.s, s.c] : head)
  }
  return rows.map(r => r.map(q).join(',')).join('\r\n') + '\r\n'
}

// ---- analysis
export function summary(log, now = Date.now()) {
  const w0 = weekStart(now), weeks = []
  for (let i = 7; i >= 0; i--) { const d = new Date(w0), from = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * i).getTime(), to = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * i + 7).getTime(); weeks.push({ from, min: log.filter(e => e.t >= from && e.t < to).reduce((a, e) => a + e.m, 0) }) }
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(w0), from = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i).getTime(); return { from, min: log.filter(e => dayStart(e.t) === from).reduce((a, e) => a + e.m, 0), today: from === dayStart(now) } })
  return { weeks, week, still: Math.round(log.filter(e => e.t >= w0).reduce((a, e) => a + (isMed(e.id) ? e.m : (e.s || []).reduce((b, s) => b + (s.m ? s.d / 60 : 0), 0)), 0)), min: weeks[7].min, last: weeks[6].min, days: week.filter(d => d.min).length, total: log.reduce((a, e) => a + e.m, 0) }
}
// Seconds or reps spent per focus area over the last 28 days, as a share of the total.
export function balance(log, now = Date.now()) {
  const sum = Object.fromEntries(FOCUS.map(f => [f, 0]))
  for (const e of log) if (now - e.t < 28 * DAY) for (const s of e.s?.length ? e.s : (e.p || []).map(p => ({ p, d: POSES[p].def, r: POSES[p].kind === 'reps' }))) {
    const p = POSES[s.p], secs = s.r ? s.d * (p.pace || 6000) / 1000 : s.d
    for (const f of p.focus) sum[f] += secs / p.focus.length
  }
  const all = Object.values(sum).reduce((a, b) => a + b, 0)
  return FOCUS.map(f => ({ focus: f, share: all ? sum[f] / all : 0 }))
}
// For every camera-tracked pose: how its first sessions compare with the latest ones.
// A change is reported only with at least 3 sessions on each side, and only when it is bigger than camera error.
export const NEED = 6
const KINDS = [
  { k: 'v', least: 6, unit: '°', up: true },
  { k: 's', least: 2, unit: 's', up: true, label: 'Longest still hold' },
  { k: 'f', least: 8, unit: '%', up: true, label: 'Time in the pose' },
  { k: 'c', least: 1, unit: '', up: false, label: 'Corrections' }
]
export function trends(log) {
  const by = {}
  for (const e of log) {
    const one = {}
    for (const s of e.s || []) if (s.x) (one[s.p] ||= []).push(s)
    for (const id in one) { // both sides, or a repeat, count as one session
      const o = { t: e.t }
      for (const { k } of KINDS) { const a = one[id].map(s => s[k]).filter(v => v !== undefined); if (a.length) o[k] = k === 's' ? Math.max(...a) : mean(a) }
      ;(by[id] ||= []).push(o)
    }
  }
  return Object.entries(by).map(([id, pts]) => {
    const list = KINDS.map(d => {
      const a = pts.map(p => p[d.k]).filter(v => v !== undefined); if (!a.length) return null
      const n = Math.max(3, Math.floor(a.length / 3)), from = mean(a.slice(0, n)), to = mean(a.slice(-n)), ready = a.length >= NEED
      const diff = to - from
      return { ...d, label: d.label || POSES[id].measure?.label, points: a, from, to, ready, diff, change: !ready || Math.abs(diff) < d.least ? 0 : (diff > 0) === d.up ? 1 : -1 }
    }).filter(Boolean)
    return { id, sessions: pts.length, last: pts.at(-1).t, list, main: list.find(x => x.change) || list[0] }
  }).sort((a, b) => b.sessions - a.sessions || b.last - a.last)
}
const r0 = v => Math.round(v)
// Plain sentences about one trend. These exact shapes are translated by PATTERNS in hi.js.
export function say(x) {
  if (!x.ready) return `${x.points.length} of ${NEED} tracked sessions needed to show a trend.`
  if (!x.change) return `${x.label}: no real change yet.`
  const up = x.diff > 0
  if (x.k === 'v') return `${x.label} ${up ? 'up' : 'down'} ${r0(Math.abs(x.diff))}° since you started.`
  if (x.k === 's') return `${x.label} ${up ? 'up' : 'down'} from ${r0(x.from)} to ${r0(x.to)} seconds.`
  if (x.k === 'f') return `${x.label} ${up ? 'up' : 'down'} from ${r0(x.from)}% to ${r0(x.to)}%.`
  return `${x.label} ${up ? 'up' : 'down'} from ${x.from.toFixed(1)} to ${x.to.toFixed(1)} a session.`
}
export function weekLine(s) {
  if (!s.min && !s.last) return 'No practice logged this week yet.'
  const d = s.min - s.last, min = n => `${n} minute${n === 1 ? '' : 's'}`
  return !s.last ? `${min(s.min)} so far this week.` : !d ? 'The same as last week.' : `${min(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than last week.`
}
// What to practise next, and why. Simple rules, so the reason given is always the real one.
export function suggest(all, now = Date.now()) {
  const log = all.filter(e => !isMed(e.id))
  const last = log.at(-1), hour = new Date(now).getHours(), by = id => TEMPLATES.find(t => t.id === id)
  if (!last) return { def: by('floor'), why: 'A gentle place to start.' }
  const ago = id => { const e = log.findLast(x => x.id === id); return e ? (now - e.t) / DAY : 99 }
  if (last.h === 3 && now - last.t < 3 * DAY) { const easy = TEMPLATES.filter(t => t.level === 'Beginner' && t.id !== last.id).sort((a, b) => ago(b.id) - ago(a.id))[0]; return { def: easy, why: 'Something easier, since the last one felt hard.' } }
  if (hour >= 20 && ago('winddown') > 1) return { def: by('winddown'), why: 'Slow and calm, for the end of the day.' }
  const fit = TEMPLATES.filter(t => !t.flow && (t.level === 'Beginner' || log.length >= 5) && t.id !== last.id && t.id !== 'reset' && t.id !== 'winddown')
  const share = Object.fromEntries(balance(log, now).map(b => [b.focus, b.share]))
  const def = fit.sort((a, b) => share[a.focus] - share[b.focus] || ago(b.id) - ago(a.id))[0]
  return { def, why: `You have done the least ${def.focus.toLowerCase()} work lately.` }
}
