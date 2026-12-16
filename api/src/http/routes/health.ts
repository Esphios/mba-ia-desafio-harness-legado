import { Router } from 'express'
import type { HealthService } from '../../services/system-service'

export function healthRoutes(health: HealthService) {
  const router = Router()

  router.get('/', async (_req, res) => {
    try {
      await health.check()
      res.json({ status: 'ok', db: 'ok' })
    } catch (err) {
      console.log('health: banco fora', err)
      res.status(503).json({ error: 'db_unavailable', message: 'Banco de dados não responde' })
    }
  })

  return router
}
