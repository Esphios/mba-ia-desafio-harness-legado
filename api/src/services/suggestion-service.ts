import { DomainError } from '../domain/errors'
import type { CurrentUser } from '../domain/ticket'
import type { UserRepository } from '../domain/ports'
import type { TicketService } from './ticket-service'

type Suggest = (input: { customerName: string; title: string; description: string }) => Promise<string | null>
export class SuggestionService {
  constructor(private tickets: TicketService, private users: UserRepository, private suggest: Suggest) {}
  async forTicket(user: CurrentUser, id: string) {
    if (user.role === 'customer') throw new DomainError('forbidden', 'Só atendentes e admins podem pedir sugestão')
    const ticket = await this.tickets.getById(user, id)
    const customer = await this.users.findById(ticket.customerId)
    return { suggestion: await this.suggest({ customerName: customer ? customer.name : 'cliente', title: ticket.title, description: ticket.description }) }
  }
}
