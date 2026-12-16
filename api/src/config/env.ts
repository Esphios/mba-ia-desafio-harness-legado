import { z } from 'zod'

// Getters allow pure consumers to import configuration without a database.
export const env = {
  get DATABASE_URL(): string {
    return z.string().min(1).parse(process.env.DATABASE_URL)
  },
  get NODE_ENV(): 'development' | 'test' | 'production' {
    return z.enum(['development', 'test', 'production']).default('development').parse(process.env.NODE_ENV)
  },
}

export function getCorsOrigin(): string {
  return process.env.WEB_ORIGIN || 'http://localhost:5173'
}
