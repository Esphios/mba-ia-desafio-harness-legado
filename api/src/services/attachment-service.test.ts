import { describe, expect, it } from 'vitest'
import { AttachmentService } from './attachment-service'
import { TicketService } from './ticket-service'
import { DomainError as HttpError } from '../domain/errors'
import type { NewAttachment } from '../domain/ports'
import type { CurrentUser, Ticket } from '../domain/ticket'

interface RawFile { originalname: string; mimetype: string; size: number; buffer: Buffer }
interface RawRequest { user: CurrentUser; file?: RawFile }

function fakeTicketService(ticket: Pick<Ticket, 'id' | 'customerId'>) {
  return {
    getById: async (user: CurrentUser, id: string) => {
      if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
        throw new HttpError('not_found', 'Chamado não encontrado')
      }
      return ticket
    },
  } as unknown as TicketService
}

const fakeAttachments = {
  create: async (data: NewAttachment) => ({ id: 'att1', createdAt: new Date(), ...data }),
  findById: async () => null,
}

const ticket = { id: 't1', customerId: 'c1' }

describe('AttachmentService', () => {
  const service = new AttachmentService(fakeAttachments, fakeTicketService(ticket))

  it('exige arquivo', async () => {
    const req: RawRequest = { user: { id: 'c1', role: 'customer' } }
    await expect(legacyFailure(service.upload(req.user, 't1', uploadFile(req.file)))).rejects.toMatchObject({ status: 422 })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    const req: RawRequest = {
      user: { id: 'c1', role: 'customer' },
      file: { size: 5 * 1024 * 1024 + 1, mimetype: 'text/plain', originalname: 'a.txt', buffer: Buffer.from('') },
    }
    await expect(legacyFailure(service.upload(req.user, 't1', uploadFile(req.file)))).rejects.toMatchObject({ status: 413, code: 'file_too_large' })
  })

  it('recusa tipo não suportado', async () => {
    const req: RawRequest = {
      user: { id: 'c1', role: 'customer' },
      file: { size: 10, mimetype: 'image/gif', originalname: 'a.gif', buffer: Buffer.from('') },
    }
    await expect(legacyFailure(service.upload(req.user, 't1', uploadFile(req.file)))).rejects.toMatchObject({ status: 415, code: 'unsupported_type' })
  })

  it('não deixa outro cliente enviar', async () => {
    const req: RawRequest = { user: { id: 'c2', role: 'customer' } }
    await expect(legacyFailure(service.upload(req.user, 't1', uploadFile(req.file)))).rejects.toMatchObject({ status: 404 })
  })
})

// Test-only projection: HTTP characterization independently fixes these statuses.
function legacyError(error: unknown) {
  if (!(error instanceof HttpError)) throw error
  const statusByCode = { forbidden: 403, not_found: 404, invalid_transition: 409, validation_error: 422, file_too_large: 413, unsupported_type: 415 }
  return { status: statusByCode[error.code as keyof typeof statusByCode], code: error.code }
}
function legacyFailure(promise: Promise<unknown>) { return promise.catch((error) => { throw legacyError(error) }) }
function uploadFile(file: RawFile | undefined) {
  if (!file) return undefined
  return { originalName: file.originalname, mimeType: file.mimetype, sizeBytes: file.size, bytes: file.buffer }
}
