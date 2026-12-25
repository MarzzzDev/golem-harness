'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { spawn, spawnSync } = require('node:child_process')
const { createInterface } = require('node:readline')

// Official 1.21.11 server from Mojang's version manifest. Never redistribute it.
const hash = '64bb6d763bed0a9f1d632ec347938594144943ed'
const url = 'https://piston-data.mojang.com/v1/objects/' + hash + '/server.jar'
const valid = bytes => createHash('sha1').update(bytes).digest('hex') === hash
const properties = [
  'server-ip=127.0.0.1', 'server-port=25584', 'online-mode=true', 'max-players=1',
  'view-distance=6', 'simulation-distance=5', 'enable-rcon=false', 'enable-query=false',
  'network-compression-threshold=-1', 'level-name=world', 'pause-when-empty-seconds=5'
].join('\n')

async function startSolo (dir, agree, s, onExit) {
  const eula = path.join(dir, 'eula.txt')
  if (agree !== true && !accepted(dir)) throw Error('Read and accept the Minecraft EULA to start a private world.')
  try {
    const v = spawnSync('java', ['-version'], { windowsHide: true, encoding: 'utf8' })
    if (!(Number(v.stderr.match(/version "(\d+)/)?.[1]) >= 21)) throw Error()
  } catch { throw Error('Install Java 21 and reopen Play.cmd') }
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(eula, 'eula=true\n')
  const jar = path.join(dir, 'server.jar')
  if (!fs.existsSync(jar) || !valid(fs.readFileSync(jar))) {
    s.info.phase = 'Downloading Minecraft 1.21.11'
    const response = await fetch(url, { signal: s.abort.signal })
    if (!response.ok) throw Error('Minecraft server download failed')
    const bytes = Buffer.from(await response.arrayBuffer())
    if (!valid(bytes)) throw Error('Minecraft download incomplete. Retry.')
    fs.writeFileSync(jar, bytes)
  }
  s.abort.signal.throwIfAborted()
  fs.writeFileSync(path.join(dir, 'server.properties'), properties + '\n')
  s.info.phase = 'Loading solo world'
  await new Promise((resolve, reject) => {
    const j = s.java = spawn('java', ['-Xms512M', '-Xmx2G', '-jar', 'server.jar', 'nogui'], { cwd: dir, windowsHide: true })
    const timer = setTimeout(() => reject(Error('World startup timed out. Check solo/logs/latest.log')), 180000)
    j.stdin.on('error', () => {})
    j.stderr.resume()
    createInterface({ input: j.stdout }).on('line', line => {
      if (/Done \([\d.,]+s\)!/.test(line)) { clearTimeout(timer); resolve() }
    })
    j.on('error', reject)
    j.on('close', () => {
      clearTimeout(timer)
      s.java = null
      reject(Error('World failed to start. Check Java 21, port 25584 and solo/logs/latest.log'))
      onExit()
    })
  })
}
function accepted (dir) {
  try { return /^eula=true\s*$/m.test(fs.readFileSync(path.join(dir, 'eula.txt'), 'utf8')) } catch { return false }
}
module.exports = { startSolo, accepted, properties, valid, url }
