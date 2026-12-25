'use strict'
const [verb = 'survey', ...fields] = process.argv.slice(2)
const args = Object.fromEntries(fields.map(s => {
  const pos = s.indexOf('=')
  if (pos < 1) throw Error('Use name=value arguments')
  return [s.slice(0, pos), s.slice(pos + 1)]
}))
if (verb === 'plan' && args.text) args.text = args.text.split('|').join('\n')
fetch('http://127.0.0.1:3080/api', {
  method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Golem': 'desktop' },
  body: JSON.stringify({ op: 'action', verb, args })
}).then(r => r.json()).then(data => {
  console.log(JSON.stringify(data))
  if (!data.ok) process.exitCode = 1
}).catch(() => { console.error('Open Play.cmd and connect first.'); process.exitCode = 1 })
