import { prisma } from './prisma'
import type { ReplyRepository } from '../domain/ports'
export type { ReplyRepository } from '../domain/ports'

class PrismaReplyRepository implements ReplyRepository {
  create(data: { ticketId: string; authorId: string; body: string }) {
    return prisma.reply.create({
      data,
      include: { author: { select: { id: true, name: true, role: true } } },
    })
  }
}

export const replyRepository = new PrismaReplyRepository()
