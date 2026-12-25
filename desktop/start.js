'use strict'
const express = require('express')
const fs = require('node:fs')
const path = require('node:path')
const { fork, spawn } = require('node:child_process')
const { randomUUID, createHash } = require('node:crypto')
const { address, supplies, parse, run, armor } = require('./play')
const root = path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'GolemDesktop')
const soloDir = path.join(root, 'solo')
const { startSolo, accepted } = require('./solo')
const auth = path.join(root, 'account')
const prefs = path.join(root, 'server.json')
const origin = 'http://127.0.0.1:3080'
const versions = ['auto', ...require('mineflayer/lib/version').testedVersions.filter(v => v.startsWith('1.21')).reverse()]
let settings = { server: '', version: 'auto' }
try { settings = JSON.parse(fs.readFileSync(prefs)) } catch {}
let session, error = ''
const app = express()
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  res.set('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  if (req.headers.host !== '127.0.0.1:3080' || (req.headers.origin && req.headers.origin !== origin)) return res.sendStatus(403)
  if (req.method !== 'GET' && req.get('x-golem') !== 'desktop') return res.sendStatus(403)
  next()
})
app.use(express.json({ limit: '16kb' }))
app.get('/', (_, res) => res.sendFile(path.join(__dirname, 'index.html')))
app.get('/ui.js', (_, res) => res.sendFile(path.join(__dirname, 'ui.js')))

async function connect ({ server, version, solo = false, agree }) {
  if (session) throw Error('Disconnect first')
  if (!solo) return launch(server, version)
  error = ''
  const s = session = { solo: true, abort: new AbortController(), info: { phase: 'Preparing world' } }
  try {
    await startSolo(soloDir, agree, s, () => {
      if (s !== session) return
      if (s.child && !s.closing) {
        error = 'Solo world closed unexpectedly'
        leave()
      } else if (s.closing && !s.child) session = null
    })
    if (!s.closing) launch('127.0.0.1:25584', '1.21.11', s)
  } catch (e) {
    if (!s.closing) error = e.message
    finish(s)
  }
}
function finish (s) {
  if (session !== s) return
  s.child = null
  if (!s.java) { session = null; return }
  s.closing = true
  s.info = { phase: 'Saving world' }
  s.java.stdin.end('stop\n')
}
function launch (server, version, s = {}) {
  const { host, port } = address(server)
  if (!versions.includes(version)) throw Error('Choose a supported Java version')
  const id = createHash('sha256').update(host + '/' + port).digest('hex')
  const cwd = path.join(root, 'worlds', id)
  fs.mkdirSync(cwd, { recursive: true })
  fs.mkdirSync(auth, { recursive: true })
  settings = s.solo ? { ...settings, solo: true } : { server, version, solo: false }
  fs.writeFileSync(prefs, JSON.stringify(settings))
  error = ''
  const key = randomUUID()
  const child = fork(path.resolve(__dirname, '../bot.js'), [], {
    cwd, silent: true, env: { ...process.env, GOLEM_DESKTOP: '1', GOLEM_AUTH: auth, GOLEM_KEY: key,
      MC_HOST: host, MC_PORT: String(port), MC_VERSION: version, HOME_COMMAND: '', ESCAPE_COMMAND: '', MC_LOGIN_KEY_FILE: '' }
  })
  child.stdout.resume()
  child.stderr.resume()
  session = Object.assign(s, { child, key, generation: 0, info: { phase: 'Connecting' } })
  child.on('message', ({ port, ...data }) => {
    if (port) s.port = port
    if (data.died) { s.generation++; delete s.info.step; return }
    if (!s.closing) Object.assign(s.info, data)
  })
  child.on('error', () => { s.info.error = 'Could not start client' })
  child.on('close', () => {
    if (s !== session) return
    if (!s.closing) error = s.info.error || 'Disconnected. Check the server address and Java version.'
    finish(s)
  })
}
function leave () {
  if (!session || session.closing) return
  const s = session
  s.closing = true
  s.generation++
  s.info = { phase: 'Leaving' }
  if (!s.child) { s.abort.abort(); finish(s); return }
  if (s.child.connected) s.child.send('quit')
  setTimeout(() => { if (session === s) s.child?.kill() }, 1500)
}
async function action (s, verb, args = {}) {
  if (!s || s !== session || s.info.phase !== 'Online') throw Error('Join a server first')
  if (typeof verb !== 'string' || !/^[a-z_]+$/.test(verb) || ['stream','pov','record','snapshot'].includes(verb)) throw Error('Use a JSON gameplay command')
  if (verb === 'stop') { s.generation++; delete s.info.step }
  if (verb === 'outfit') {
    const n = s.generation
    const equipped = []
    for (const item of armor(await action(s, 'inventory'))) {
      if (s.generation !== n) throw Error('Cancelled')
      const result = await action(s, 'equip', item)
      if (!result.ok) return { ...result, equipped }
      equipped.push(item.name)
    }
    return { ok: true, equipped }
  }
  if (verb === 'kit') return { ok: true, ...supplies(await action(s, 'inventory')) }
  if (verb === 'survey') {
    const [state, nearby, kit, places] = await Promise.all(['state','entities','kit','waypoints'].map(v => action(s, v)))
    return { ok: true, state, nearby: nearby.entities, kit, places: places.names }
  }
  if (verb === 'visit') {
    const n = s.generation
    const [{ waypoints }, state] = await Promise.all([action(s, 'waypoints', { verbose: 1 }), action(s, 'state')])
    if (n !== s.generation) throw Error('Cancelled')
    if (!Object.hasOwn(waypoints, args.name)) throw Error('No such waypoint')
    const { x, y, z, dimension } = waypoints[args.name]
    if (dimension && dimension !== state.dimension) throw Error('Waypoint is in ' + dimension)
    return action(s, 'goto', { x, y, z, range: 2 })
  }
  if (verb === 'plan') {
    if (s.info.step) throw Error('Stop the current plan first')
    const steps = parse(args.text)
    const n = ++s.generation
    s.info.step = 'Checking route'
    const current = () => n === s.generation && s === session
    try {
      return await run(steps, (v, a) => action(s, v, a), current, (v, i) => { s.info.step = i + '/' + steps.length + ' · ' + v })
    } finally { if (current()) delete s.info.step }
  }
  const r = await fetch('http://127.0.0.1:' + s.port + '/' + verb + '?' + new URLSearchParams(args), {
    headers: { 'x-golem-key': s.key }, redirect: 'error'
  })
  if (!r.ok) throw Error('Command unavailable: ' + verb)
  return r.json()
}
app.post('/api', async (req, res) => {
  const { op, verb, args } = req.body || {}
  if (op === 'status') return res.json({ ...settings, accepted: accepted(soloDir), versions, phase: 'Offline', error, ...session?.info })
  if (op === 'connect') await connect(req.body)
  else if (op === 'leave') leave()
  else if (op === 'forget') {
    if (session) throw Error('Disconnect first')
    fs.rmSync(auth, { recursive: true, force: true })
  } else if (op === 'action') return res.json(await action(session, verb, args))
  else throw Error('Unknown operation')
  res.json({ ok: true })
})
app.use((err, req, res, next) => res.status(400).json({ ok: false, error: err.message }))
const server = app.listen(3080, '127.0.0.1', () => {
  console.log('Golem  •  ' + origin + '\nKeep this window open during play. Ctrl+C disconnects.')
  if (process.platform === 'win32' && !process.env.GOLEM_NO_OPEN) spawn('rundll32.exe', ['url.dll,FileProtocolHandler', origin], { windowsHide: true })
})
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'Port 3080 is busy. Check for an existing Golem window.' : e.message); process.exitCode = 1 })
process.on('SIGINT', () => { leave(); server.close() })
