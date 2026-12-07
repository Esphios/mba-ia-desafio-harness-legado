import type { NewUser, UserRepository } from '../domain/ports'
export type { NewUser, UserRepository } from '../domain/ports'
import { prisma } from './prisma'

export class PrismaUserRepository implements UserRepository {
  findById(id: string) {
    return prisma.user.findUnique({ where: { id } })
  }

  findByEmail(email: string) {
    return prisma.user.findUnique({ where: { email } })
  }

  create(data: NewUser) {
    return prisma.user.create({ data })
  }
}

export const userRepository = new PrismaUserRepository()
