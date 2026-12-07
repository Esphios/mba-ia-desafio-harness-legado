import { Router } from 'express'
import { requireAuth, requireRole } from '../middlewares/auth'
import { asyncHandler } from '../errors'
import type { StatsService } from '../../services/system-service'

export function statsRoutes(stats: StatsService) {
  const router = Router()
  router.get('/', requireAuth, requireRole('admin'), asyncHandler(async (_req, res) => {
    res.json(await stats.read())
  }))
  return router
}
