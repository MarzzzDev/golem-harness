const test = require('node:test')
const assert = require('node:assert/strict')
const { address, parse, supplies, run } = require('./play')
const { properties, startSolo } = require('./solo')

test('addresses and ports', () => {
  assert.deepEqual(address('MC.example.NET'), { host: 'mc.example.net', port: 25565 })
  assert.deepEqual(address('[::1]:23456'), { host: '::1', port: 23456 })
  for (const bad of ['a:0', 'a:65536', '', 'https://server.org', 'bad user']) assert.throws(() => address(bad))
})
test('solo is loopback-only, authenticated, one player, requires EULA', async () => {
  for (const property of ['server-ip=127.0.0.1','online-mode=true','max-players=1']) assert.ok(properties.includes(property))
  await assert.rejects(startSolo('nonexistent-test-dir', false), /EULA/)
})
test('plans reject chat, arbitrary commands and excessive steps before acting', () => {
  for (const bad of ['chat hi','visit base && dir','goto 1 2 NaN','state\nmine diamond','eat\n'.repeat(9)]) assert.throws(() => parse(bad))
  assert.equal(parse('goto -12 64 45\r\nvisit home').length, 2)
})
test('supply counts and low durability', () => {
  const kit = supplies({ items: [{name:'bread', count:6}], worn:[{name:'iron_boots',durability:1,maxDurability:200}], emptySlots:4 })
  assert.equal(kit.food, 6)
  assert.ok(kit.warnings.includes('Repair iron_boots'))
})
test('route stops before next move on damage or cancellation', async () => {
  for (const cancel of [true,false]) {
    const moves = []
    const act = async v => {
      if (v !== 'state') moves.push(v)
      return { ok:true, health: moves.length ? 6 : 20 }
    }
    await assert.rejects(run(parse('collect\neat'), act, () => !cancel || !moves.length, () => {}), cancel ? /Cancelled/ : /safety/)
    assert.deepEqual(moves,['collect'])
  }
})
test('failed navigation halts a route', async () => {
  const r = await run(parse('visit camp\neat'), async () => ({ok:true,arrived:false,health:20}), () => true, () => {})
  assert.equal(r.ok, false)
  assert.equal(r.results.length, 1)
})
test('outfit preserves worn gear and skips binding curses', () => {
  const { armor } = require('./play')
  const items = ['diamond_boots','iron_helmet','netherite_helmet','shield'].map((name,slot)=>({name,slot}))
  items[2].enchants = ['binding_curse 1']
  assert.deepEqual(armor({items,worn:[{slot:'feet'}]}), [{name:'iron_helmet',from:1},{name:'shield',from:3}])
})
