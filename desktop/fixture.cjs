// Preloaded in the integration test child ONLY. Never touch a real account.
if (process.env.GOLEM_DESKTOP === '1') {
  const assert = require('node:assert/strict')
  const mf = require('mineflayer')
  const create = mf.createBot
  mf.createBot = options => {
    assert.equal(options.auth, 'microsoft')
    assert.equal(options.host, '127.0.0.1')
    assert.equal(options.port, +process.env.FIXTURE_PORT)
    assert.equal(options.fakeHost, undefined)
    options.onMsaCode({ user_code: 'TEST' })
    return create({ ...options, auth: 'offline' })
  }
}
