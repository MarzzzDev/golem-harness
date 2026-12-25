const { goals } = require('mineflayer-pathfinder')

const POLL = 500
const STALL = 7000
const LOST_FOOTING = 4000

module.exports = (app, bot, { ok, err, claimLane, releaseLane, getOut }) => {
  let trip = 0
  const rest = ms => new Promise(resolve => setTimeout(resolve, ms))

  async function travel (mine, x, z, range, seconds) {
    const until = Date.now() + seconds * 1000
    const left = () => Math.hypot(x - bot.entity.position.x, z - bot.entity.position.z)
    const goal = new goals.GoalNearXZ(x, z, range)
    let anchor = bot.entity.position.clone()
    let movedAt = Date.now()
    let dryAt = Date.now()
    while (Date.now() < until) {
      if (mine !== trip) return 'replaced'
      if (left() <= range + 0.5) return 'there'
      if (!bot.pathfinder.goal) {
        claimLane('travel', 60000)
        bot.pathfinder.setGoal(goal)
      }
      await rest(POLL)
      const at = bot.entity.position
      if (at.distanceTo(anchor) > 3) {
        anchor = at.clone()
        movedAt = Date.now()
      }
      if (bot.pathfinder.goal && bot.pathfinder.goal !== goal) movedAt = Date.now()
      if (!bot.entity.isInWater) dryAt = Date.now()
      if (Date.now() - dryAt > LOST_FOOTING) return 'water'
      if (Date.now() - movedAt > STALL) return 'stalled'
    }
    return 'time'
  }

  app.get('/travel', async (req, res) => {
    const x = parseFloat(req.query.x)
    const z = parseFloat(req.query.z)
    if (![x, z].every(Number.isFinite)) return err(res, new Error('x and z required'))
    const from = bot.entity.position.clone()
    const mine = ++trip
    bot.pathfinder.setGoal(null)
    try {
      await getOut()
      const why = await travel(mine, x, z, parseFloat(req.query.range || '4'), Math.min(90, parseFloat(req.query.seconds || '30')))
      const at = bot.entity.position
      ok(res, { arrived: why === 'there', why, moved: Math.round(at.distanceTo(from)), pos: { x: Math.round(at.x), y: Math.round(at.y), z: Math.round(at.z) } })
    } catch (e) {
      err(res, e)
    } finally {
      if (mine === trip) {
        bot.pathfinder.setGoal(null)
        bot.clearControlStates()
        releaseLane()
      }
    }
  })
}
