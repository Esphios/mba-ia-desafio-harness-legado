import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { DomainError } from '../domain/errors'
import { CurrentUser } from '../domain/ticket'
import { AttachmentRepository } from '../domain/ports'
import { TicketService } from './ticket-service'
import type { UploadFile } from '../domain/models'
import { getUploadDirectory } from '../config/application'

const uploadDir = getUploadDirectory()

const MAX_SIZE = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'application/pdf', 'text/plain']

export class AttachmentService {
  constructor(
    private attachments: AttachmentRepository,
    private tickets: TicketService,
  ) {}

  async upload(user: CurrentUser, ticketId: string, file: UploadFile | undefined) {
    await this.tickets.getById(user, ticketId)

    if (!file) {
      throw new DomainError('validation_error', 'Envie o arquivo no campo file')
    }
    if (file.sizeBytes > MAX_SIZE) {
      throw new DomainError('file_too_large', 'O arquivo pode ter no máximo 5 MB')
    }
    if (!ALLOWED_TYPES.includes(file.mimeType)) {
      throw new DomainError('unsupported_type', 'Tipo de arquivo não suportado')
    }

    fs.mkdirSync(uploadDir, { recursive: true })
    const storedName = crypto.randomUUID() + path.extname(file.originalName)
    fs.writeFileSync(path.join(uploadDir, storedName), file.bytes)

    return this.attachments.create({
      ticketId,
      uploaderId: user.id,
      originalName: file.originalName,
      storedName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
    })
  }

  async getForDownload(user: CurrentUser, attachmentId: string) {
    const attachment = await this.attachments.findById(attachmentId)
    if (!attachment) {
      throw new DomainError('not_found', 'Anexo não encontrado')
    }
    try {
      await this.tickets.getById(user, attachment.ticketId)
    } catch {
      throw new DomainError('not_found', 'Anexo não encontrado')
    }
    return { attachment, filePath: path.join(uploadDir, attachment.storedName) }
  }
}
