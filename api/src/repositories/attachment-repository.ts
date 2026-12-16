import type { AttachmentRepository, NewAttachment } from '../domain/ports'
import { prisma } from './prisma'

class PrismaAttachmentRepository implements AttachmentRepository {
  create(data: NewAttachment) {
    return prisma.attachment.create({ data })
  }

  findById(id: string) {
    return prisma.attachment.findUnique({ where: { id } })
  }
}

export const attachmentRepository = new PrismaAttachmentRepository()
