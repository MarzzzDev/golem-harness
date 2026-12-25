'use strict'
const { isIP } = require('node:net')

function address (value) {
  const raw = String(value || '').trim().toLowerCase()
  if (isIP(raw) === 6) return { host: raw, port: 25565 }
  const m = raw.match(/^(?:\[([a-f0-9:]+)\]|([a-z0-9_.-]+))(?::(\d+))?$/)
  if (!m || (m[1] && isIP(m[1]) !== 6) || (m[2] && !/^[a-z0-9]/.test(m[2]))) throw Error('Enter a server name or IP, optionally followed by :port')
  const port = Number(m[3] ?? 25565)
  if (port < 1 || port > 65535) throw Error('Port must be 1–65535')
  return { host: m[1] || m[2], port }
}

function supplies ({ items, worn, emptySlots }) {
  const count = re => items.reduce((n, i) => n + (re.test(i.name) ? i.count : 0), 0)
  const food = count(/^(bread|cooked_.*|baked_potato|golden_carrot|apple|carrot|melon_slice)$/)
  const torches = count(/^(soul_)?torch$/)
  const warnings = []
  if (food < 4) warnings.push('Pack food')
  if (torches < 8) warnings.push('Pack torches')
  if (emptySlots < 3) warnings.push('Free inventory space')
  if (!count(/_pickaxe$/)) warnings.push('Bring a pickaxe')
  for (const i of [...items, ...worn]) {
    if (i.durability <= i.maxDurability * 0.1) warnings.push('Repair ' + i.name)
  }
  return { food, torches, emptySlots, warnings }
}

// Deliberately small grammar for reviewing pasted plans. Never run shell text.
function parse (text) {
  const lines = String(text).trim().split(/\r?\n/).filter(s => s.trim())
  if (!lines.length || lines.length > 8) throw Error('Use 1–8 steps')
  return lines.map(line => {
    const [verb, a, b, c, extra] = line.trim().split(/\s+/)
    if (!a && ['eat', 'kit', 'collect', 'state', 'survey'].includes(verb)) return [verb, {}]
    if (/^[\w-]{1,32}$/.test(a || '') && !b && ['visit', 'find', 'equip'].includes(verb)) return [verb, { name: a }]
    if (verb === 'goto' && !extra && [a,b,c].every(x => /^-?\d{1,8}$/.test(x)) && +b >= -64 && +b <= 320) return [verb, { x: a, y: b, z: c }]
    throw Error('Check this step: ' + line)
  })
}

async function run (steps, call, current, report) {
  const results = []
  let dimension
  for (const [verb, args] of steps) {
    const s = await call('state')
    dimension ??= s.dimension
    if (!current()) throw Error('Cancelled')
    if (!s.ok || s.dimension !== dimension || s.health <= 8 || s.burning || s.submerged || s.oxygen < 10) throw Error('Paused for safety. Check health, air and dimension before trying again.')
    report(verb, results.length + 1)
    const r = await call(verb, args)
    results.push(r)
    if (!current()) throw Error('Cancelled')
    if (!r.ok || r.arrived === false) return { ok: false, results, error: r.error || r.reason || 'Step interrupted' }
  }
  return { ok: true, results }
}
// Fill empty slots only. Leave custom gear, elytra and offhand items alone.
function armor ({ items, worn }) {
  const materials = ['leather','golden','chainmail','iron','diamond','netherite']
  const result = []
  for (const [slot, suffix] of Object.entries({ head: 'helmet', torso: 'chestplate', legs: 'leggings', feet: 'boots', offhand: 'shield' })) {
    if (worn.some(w => w.slot === slot)) continue
    const names = slot === 'offhand' ? ['shield'] : materials.map(m => m + '_' + suffix)
    const best = items.filter(i => names.includes(i.name) && !i.enchants?.some(e => /binding/.test(e)))
      .sort((a,b) => names.indexOf(b.name) - names.indexOf(a.name) || b.durability - a.durability)[0]
    if (best) result.push({ name: best.name, from: best.slot })
  }
  return result
}
module.exports = { address, supplies, parse, run, armor }
