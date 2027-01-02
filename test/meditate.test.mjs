import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MEDITATIONS, Meditation, buildMeditation } from '../meditate.js'
import { POSES } from '../coach.js'
import { VoicePack } from '../voice.js'
import { cleanLink, TRACKS } from '../music.js'
import { cleanData, suggest, summary } from '../progress.js'
import { hi } from '../hi.js'

const packs = Object.fromEntries(['en', 'hi'].map(l => [l, new VoicePack(JSON.parse(readFileSync(new URL(`../voice/${l}.json`, import.meta.url), 'utf8')))]))
function run(def, mins, { lang = 'en', rate = 'normal', step = 200 } = {}) {
  const said = [], tr = lang === 'hi' ? t => hi(t) : t => t, length = t => packs[lang].length(t, rate); let now = 0, bells = 0, rings = 0, free = 0
  const s = new Meditation(buildMeditation(def, mins), { say: t => { assert.ok(now >= free - 1, `"${t}" cut off the line before it`); free = now + (length(t) ?? 0); said.push([now, t]) }, tr, length })
  s.start(0)
  while (!s.done) { now += step; assert.ok(now < 4e6, 'never ends'); s.tick(now); if (s.bells !== bells) { bells = s.bells; rings += s.bellCount } }
  return { s, said, now, rings }
}
test('every meditation says all its lines without overlap and ends close to the chosen time', () => {
  for (const def of MEDITATIONS) for (const mins of def.mins) for (const lang of ['en', 'hi']) for (const rate of ['normal', 'slow']) {
    const { said, now, rings, s } = run(def, mins, { lang, rate }), want = [...def.intro, ...(def.lines || []).flat(), ...def.close], got = new Set(said.map(x => x[1])), tr = lang === 'hi' ? t => hi(t) : t => t
    for (const l of want) assert.ok(got.has(tr(l)), `${def.id} ${mins} min ${lang} never says: ${l}`)
    assert.ok(now > mins * 60000 && now < mins * 60000 + 45000, `${def.id} ${mins} min ${lang} ${rate} took ${(now / 60000).toFixed(2)}`)
    assert.ok(rings >= 2); assert.equal(s.results.length, 1); assert.ok(POSES[s.results[0].p])
  }
})
test('breathing keeps its beat and always finishes the round', () => {
  for (const def of MEDITATIONS.filter(d => d.pattern)) {
    const s = new Meditation(buildMeditation(def, 2), { say: () => {} }), at = []; s.start(0); let turn = -1
    for (let now = 0; !s.done; now += 200) { s.tick(now); if (s.turn !== turn) { turn = s.turn; at.push(s.phaseAt) } }
    for (let i = 1; i < at.length; i++) assert.equal(at[i] - at[i - 1], def.pattern[(i - 1) % def.pattern.length][1] * 1000)
    assert.equal(at.length % def.pattern.length, 0)
  }
})
test('stopping early keeps the time sat so far', () => {
  const s = new Meditation(buildMeditation(MEDITATIONS[0], 10), { say: () => {} }); s.start(0); for (let t = 0; t <= 90000; t += 200) s.tick(t)
  s.record(); assert.deepEqual(s.results, [{ p: 'seatedbreath', g: 600, d: 90 }])
})
test('meditation counts as practice but does not steer yoga suggestions', () => {
  const now = Date.now(), e = { t: now - 1000, id: 'med-body', n: 'Body scan', m: 20, p: ['rest'], h: 3, s: [{ p: 'rest', g: 1200, d: 1200 }] }
  assert.equal(cleanData({ app: 'sthira', log: [e] }).log[0].s[0].d, 1200)
  assert.equal(summary([e], now).still, 20); assert.equal(suggest([e], now).def.id, 'floor')
})
test('only known music links are accepted', () => {
  for (const ok of ['https://open.spotify.com/playlist/37i9?si=1', ' https://music.youtube.com/playlist?list=PL1 ', 'https://music.apple.com/in/playlist/x/pl.1', 'https://www.jiosaavn.com/featured/x']) assert.ok(cleanLink(ok), ok)
  for (const no of ['javascript:alert(1)', 'http://open.spotify.com/x', 'https://open.spotify.com.evil.test/x', 'https://a@open.spotify.com/', 'https://evil.test/open.spotify.com', '']) assert.equal(cleanLink(no), null, no)
})
test('everything about meditation and sound has a Hindi version', () => {
  const missing = new Set()
  for (const m of MEDITATIONS) for (const t of [m.name, m.desc, ...m.intro, ...(m.lines || []).flat(), ...m.close, ...(m.pattern || []).flatMap(p => [p[0], p[0].replace('.', '')])]) hi(t, missing)
  for (const t of Object.values(TRACKS)) hi(t, missing)
  assert.deepEqual([...missing], [])
})
