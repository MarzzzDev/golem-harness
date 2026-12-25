const { createHash } = require('crypto')
const { readdirSync, writeFileSync } = require('fs')
const { join } = require('path')

const [folder, minecraft] = process.argv.slice(2)

async function newest (project) {
  const query = new URLSearchParams({ loaders: '["paper"]', game_versions: JSON.stringify([minecraft]) })
  const answer = await fetch(`https://api.modrinth.com/v2/project/${project}/version?${query}`)
  if (!answer.ok) throw new Error(`Modrinth answered ${answer.status} for ${project}`)
  const [version] = await answer.json()
  if (!version) throw new Error(`${project} has no build for Minecraft ${minecraft} yet`)
  return version.files.find(file => file.primary) || version.files[0]
}

async function fetchPlugin (project) {
  if (readdirSync(folder).some(name => name.toLowerCase().startsWith(project) && name.endsWith('.jar'))) {
    console.log(`${project} is already there`)
    return
  }
  const file = await newest(project)
  const jar = Buffer.from(await (await fetch(file.url)).arrayBuffer())
  if (createHash('sha512').update(jar).digest('hex') !== file.hashes.sha512) throw new Error(`${project} did not download cleanly`)
  writeFileSync(join(folder, `${project}.jar`), jar)
  console.log(`added ${project}`)
}

(async () => {
  for (const project of ['viaversion', 'viabackwards']) await fetchPlugin(project)
})().catch(error => {
  console.error(error.message)
  process.exit(1)
})
