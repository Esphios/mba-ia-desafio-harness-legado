import { prisma } from './prisma'
import type { HealthRepository, StatsRepository } from '../domain/ports'

export class PrismaHealthRepository implements HealthRepository {
  async check() { await prisma.$queryRaw`SELECT 1` }
}
export class PrismaStatsRepository implements StatsRepository {
  async read() {
    const [status, category, priority] = await Promise.all([
      prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.ticket.groupBy({ by: ['category'], _count: { _all: true } }),
      prisma.ticket.groupBy({ by: ['priority'], _count: { _all: true } }),
    ])
    return {
      status: status.map(row => ({ value: row.status, count: row._count._all })),
      category: category.map(row => ({ value: row.category, count: row._count._all })),
      priority: priority.map(row => ({ value: row.priority, count: row._count._all })),
    }
  }
}
