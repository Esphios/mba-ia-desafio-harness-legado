import type { Attachment, Reply, TicketDetails, User } from './models'
import type { Ticket, TicketCategory, TicketPriority, TicketStatus } from './ticket'

export type NewUser = Pick<User, 'name' | 'email' | 'passwordHash'> & { role?: User['role'] }
export interface UserRepository {
  findById(id: string): Promise<User | null>
  findByEmail(email: string): Promise<User | null>
  create(data: NewUser): Promise<User>
}
export type TicketFilter = { customerId?: string; status?: TicketStatus }
export type TicketUpdate = Partial<Pick<Ticket, 'status' | 'assigneeId' | 'category' | 'priority' | 'triageStatus'>>
export interface TicketRepository {
  create(data: { title: string; description: string; customerId: string }): Promise<Ticket>
  findById(id: string): Promise<Ticket | null>
  findByIdWithDetails(id: string): Promise<TicketDetails | null>
  list(filter: TicketFilter, page: number, pageSize: number): Promise<{ items: Ticket[]; total: number }>
  update(id: string, data: TicketUpdate): Promise<Ticket>
}
export type NewReply = Pick<Reply, 'ticketId' | 'authorId' | 'body'>
export interface ReplyRepository { create(data: NewReply): Promise<Reply> }
export type NewAttachment = Omit<Attachment, 'id' | 'createdAt'>
export interface AttachmentRepository {
  create(data: NewAttachment): Promise<Attachment>
  findById(id: string): Promise<Attachment | null>
}
export interface HealthRepository { check(): Promise<void> }
export interface StatsRows {
  status: { value: TicketStatus; count: number }[]
  category: { value: TicketCategory | null; count: number }[]
  priority: { value: TicketPriority | null; count: number }[]
}
export interface StatsRepository { read(): Promise<StatsRows> }
