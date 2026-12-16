import type { Role, Ticket, TicketCategory, TicketPriority, TicketStatus } from './ticket'

export interface User {
  id: string
  name: string
  email: string
  passwordHash: string
  role: Role
  createdAt: Date
}
export type PublicUser = Pick<User, 'id' | 'name' | 'email' | 'role'>
export interface Reply {
  id: string
  ticketId: string
  authorId: string
  body: string
  createdAt: Date
  author: Pick<User, 'id' | 'name' | 'role'>
}
export interface Attachment {
  id: string
  ticketId: string
  uploaderId: string
  originalName: string
  storedName: string
  mimeType: string
  sizeBytes: number
  createdAt: Date
}
export type TicketDetails = Ticket & { replies: Reply[]; attachments: Attachment[] }
export interface UploadFile {
  originalName: string
  mimeType: string
  sizeBytes: number
  bytes: Buffer
}
export interface TicketStats {
  byStatus: Record<TicketStatus, number>
  byCategory: Record<TicketCategory | 'untriaged', number>
  byPriority: Record<TicketPriority | 'untriaged', number>
}
