import type { AttachmentRepository, NewAttachment } from '../domain/ports'
export type { AttachmentRepository, NewAttachment } from '../domain/ports'
import { prisma } from './prisma'

export class PrismaAttachmentRepository implements AttachmentRepository {
  create(data: NewAttachment) {
    return prisma.attachment.create({ data })
  }

  findById(id: string) {
    return prisma.attachment.findUnique({ where: { id } })
  }
}

export const attachmentRepository = new PrismaAttachmentRepository()
