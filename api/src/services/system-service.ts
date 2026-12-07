import type { HealthRepository, StatsRepository } from '../domain/ports'
import type { TicketStats } from '../domain/models'

export class HealthService {
  constructor(private health: HealthRepository) {}
  check() { return this.health.check() }
}
export class StatsService {
  constructor(private stats: StatsRepository) {}
  async read(): Promise<TicketStats> {
    const rows = await this.stats.read()
    const result: TicketStats = {
      byStatus: { open: 0, in_progress: 0, resolved: 0 },
      byCategory: { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 },
    }
    rows.status.forEach(row => { result.byStatus[row.value] = row.count })
    rows.category.forEach(row => { result.byCategory[row.value || 'untriaged'] = row.count })
    rows.priority.forEach(row => { result.byPriority[row.value || 'untriaged'] = row.count })
    return result
  }
}
