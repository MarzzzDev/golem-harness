const test = require('node:test')
const assert = require('node:assert/strict')
const mc = require('minecraft-protocol')
const fs = require('node:fs')
const path = require('node:path')
const { fork } = require('node:child_process')
const { once } = require('node:events')
const sleep = require('node:timers/promises').setTimeout

test('desktop → mock Java server → driver', { timeout: 30000 }, async t => {
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'golem-'))
  const server = mc.createServer({ host: '127.0.0.1', port: 0, 'online-mode': false, version: '1.21.11' })
  t.after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }) })
  server.on('playerJoin', client => {
    client.write('login', {
      ...require('minecraft-data')(server.version).loginPacket, entityId: client.id,
      enforceSecureChat: false, isHardcore: false, gameMode: 0, previousGameMode: 1,
      hashedSeed: [0,0], maxPlayers: 4, viewDistance: 8, reducedDebugInfo: false,
      enableRespawnScreen: true, isDebug: false, isFlat: true
    })
    client.write('position', { x: 1, y: 70, z: 2, yaw: 0, pitch: 0, flags: 0, teleportId: 1, dx: 0, dy: 0, dz: 0 })
    client.write('update_health', { health: 20, food: 20, foodSaturation: 4 })
  })
  await once(server, 'listening')
  const port = server.socketServer.address().port
  const launcher = fork(path.join(__dirname, 'start.js'), [], {
    silent: true, execArgv: ['--require', path.join(__dirname, 'fixture.cjs')],
    env: { ...process.env, LOCALAPPDATA: tmp, FIXTURE_PORT: String(port), GOLEM_NO_OPEN: '1' }
  })
  t.after(() => launcher.kill())
  launcher.stderr.pipe(process.stderr)
  await Promise.race([once(launcher.stdout, 'data'), once(launcher, 'exit').then(() => { throw Error('Launcher failed') })])
  const api = async (op, data = {}, headers = { 'x-golem': 'desktop' }) => {
    const r = await fetch('http://127.0.0.1:3080/api', { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ op, ...data }) })
    return r.status === 403 ? 403 : r.json()
  }
  assert.equal(await api('status', {}, {}), 403)
  assert.equal(await api('status', {}, { 'x-golem': 'desktop', origin: 'https://example.com' }), 403)
  assert.equal((await api('connect', { server: '127.0.0.1:' + port, version: 'auto' })).ok, true)
  for (let i=0; i<100; i++) {
    await sleep(100)
    const s = await api('status')
    assert.ok(!s.error, s.error)
    if (s.phase === 'Online') break
  }
  assert.equal((await api('status')).name, 'Golem')
  const action = (verb, args) => api('action', { verb, args })
  const start = performance.now()
  for (let i=0; i<30; i++) assert.ok((await action('state')).ok)
  t.diagnostic('mean local state round trip ' + ((performance.now()-start)/30).toFixed(2) + ' ms')
  const r = await action('survey')
  assert.equal(r.state.health, 20)
  assert.ok(r.kit.warnings.includes('Pack food'))
  assert.ok((await action('waypoint', { name: 'camp' })).ok)
  assert.ok((await action('survey')).places.includes('camp'))
  assert.ok((await action('plan', { text: 'kit\nstate' })).ok)
  assert.ok((await action('stop')).ok)
  if (process.env.GOLEM_TEST_BROWSER) {
    const browser = await require('puppeteer-core').launch({ executablePath: process.env.GOLEM_TEST_BROWSER, headless: true })
    try {
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      await page.goto('http://127.0.0.1:3080/')
      await page.waitForSelector('#places button', { visible: true, timeout: 5000 })
      await page.click('[data-v=inventory]')
      await page.waitForFunction(() => document.getElementById('log').textContent.includes('emptySlots'))
      await page.click('#leave')
      await page.waitForSelector('#setup', { visible:true })
      await page.select('#mode', 'solo')
      assert.equal(await page.$eval('#agree', e => e.required), true)
      assert.deepEqual(errors, [])
    } finally { await browser.close() }
  } else await api('leave')
  for (let i=0; i<30 && (await api('status')).phase !== 'Offline'; i++) await sleep(100)
  assert.equal((await api('status')).phase, 'Offline')
})
