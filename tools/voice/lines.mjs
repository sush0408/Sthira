// Lists every sentence the coach can say, as { en: [...], hi: [...] }. Used to build the voice packs, and by the tests to check none is missing.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { POSES } from '../../coach.js'
import { MEDITATIONS } from '../../meditate.js'
import { hi } from '../../hi.js'
import { split } from '../../voice.js'

const PAGE = ['Getting the camera ready.', 'Carry on.', 'This is how I will guide you. Breathe in, and slowly out.']
export function spoken() {
  const src = readFileSync(new URL('../../coach.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/ \/\/ .*$/gm, '')
  const lines = [...PAGE, 'Next, the other side.']
  for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)) {
    const t = (m[1] ?? m[2]).trim()
    if (/[a-z][.!?]$/.test(t) && !t.startsWith('./') && t !== 'the other side.') lines.push(t.replace(/^seconds left/, '30 seconds left'))
  }
  for (const p of Object.values(POSES)) for (const n of p.sided ? [p.name, p.name + ', other side'] : [p.name]) lines.push(`First, ${n}.`, `Next, ${n}.`, `${n}.`)
  for (let i = 1; i <= 30; i++) lines.push(i + '.')
  for (let i = 5; i <= 270; i += 5) lines.push(i + ' seconds left.')
  for (const m of MEDITATIONS) lines.push(...m.intro, ...(m.lines || []).flat(), ...(m.pattern || []).map(p => p[0]), ...m.close, `${m.name}.`, `Next, ${m.name}.`)
  const en = new Set(), h = new Set()
  for (const l of lines) for (const s of split(l)) { en.add(s); for (const x of split(hi(s))) h.add(x) }
  return { en: [...en], hi: [...h] }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(spoken()))
