import { createApp } from './http/app'
import { userRepository } from './repositories/user-repository'
import { ticketRepository } from './repositories/ticket-repository'
import { replyRepository } from './repositories/reply-repository'
import { attachmentRepository } from './repositories/attachment-repository'
import { PrismaHealthRepository, PrismaStatsRepository } from './repositories/system-repository'
import { AuthService } from './services/auth-service'
import { TicketService } from './services/ticket-service'
import { AttachmentService } from './services/attachment-service'
import { SuggestionService } from './services/suggestion-service'
import { HealthService, StatsService } from './services/system-service'
import { suggestReply } from './integrations/ai-client'

export function createApplication() {
  const tickets = new TicketService(ticketRepository, replyRepository)
  return createApp({
    auth: new AuthService(userRepository), tickets,
    attachments: new AttachmentService(attachmentRepository, tickets),
    suggestions: new SuggestionService(tickets, userRepository, suggestReply),
    health: new HealthService(new PrismaHealthRepository()),
    stats: new StatsService(new PrismaStatsRepository()),
  })
}
