import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()
const ticketIds = ['be201000-0000-4000-8000-000000000001', 'be201000-0000-4000-8000-000000000002', 'be201000-0000-4000-8000-000000000003']
const replyIds = ['be202000-0000-4000-8000-000000000001', 'be202000-0000-4000-8000-000000000002', 'be202000-0000-4000-8000-000000000003']

async function main() {
  const passwords = await Promise.all(['Admin@123', 'Agente@123', 'Cliente@123'].map(password => bcrypt.hash(password, 10)))
  await prisma.$transaction(async transaction => {
    const admin = await transaction.user.upsert({ where: { email: 'admin@balcao.dev' }, update: {}, create: {
      name: 'Admin', email: 'admin@balcao.dev', passwordHash: passwords[0], role: 'admin',
    } })
    const agent = await transaction.user.upsert({ where: { email: 'agente@balcao.dev' }, update: {}, create: {
      name: 'Ana Atendente', email: 'agente@balcao.dev', passwordHash: passwords[1], role: 'agent',
    } })
    const customer = await transaction.user.upsert({ where: { email: 'cliente@balcao.dev' }, update: {}, create: {
      name: 'Carlos Cliente', email: 'cliente@balcao.dev', passwordHash: passwords[2], role: 'customer',
    } })
    if (admin.role !== 'admin' || agent.role !== 'agent' || customer.role !== 'customer') throw new Error('Seed account identity collision')
    // Only identity is checked: user-edited content and states must survive.
    for (const id of ticketIds) {
      const existing = await transaction.ticket.findUnique({ where: { id } })
      if (existing && existing.customerId !== customer.id) throw new Error('Seed ticket identity collision')
    }
    await transaction.ticket.upsert({ where: { id: ticketIds[0] }, update: {}, create: {
      id: ticketIds[0], title: 'Não consigo emitir a segunda via do boleto',
      description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.', customerId: customer.id,
    } })
    await transaction.ticket.upsert({ where: { id: ticketIds[1] }, update: {}, create: {
      id: ticketIds[1], title: 'Erro ao salvar o perfil',
      description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
      status: 'in_progress', category: 'technical', priority: 'medium', triageStatus: 'done', customerId: customer.id, assigneeId: agent.id,
    } })
    await transaction.ticket.upsert({ where: { id: ticketIds[2] }, update: {}, create: {
      id: ticketIds[2], title: 'Dúvida sobre troca de senha', description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
      status: 'resolved', category: 'account', priority: 'low', triageStatus: 'done', customerId: customer.id, assigneeId: agent.id,
    } })
    const replies = [
      { id: replyIds[0], ticketId: ticketIds[1], authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' },
      { id: replyIds[1], ticketId: ticketIds[2], authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
      { id: replyIds[2], ticketId: ticketIds[2], authorId: customer.id, body: 'Obrigado!' },
    ]
    for (const reply of replies) {
      const existing = await transaction.reply.findUnique({ where: { id: reply.id } })
      if (existing && (existing.ticketId !== reply.ticketId || existing.authorId !== reply.authorId)) throw new Error('Seed reply identity collision')
      await transaction.reply.upsert({ where: { id: reply.id }, update: {}, create: reply })
    }
  }, { timeout: 15000 })
  console.log('seed ok')
}

main().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())
