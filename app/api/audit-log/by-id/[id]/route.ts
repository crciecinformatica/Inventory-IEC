import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { enriquecerAuditoria } from '@/lib/audit-rotulos'

export const runtime = 'nodejs'
type Props = { params: Promise<{ id: string }> }

export async function GET(_: Request, { params }: Props) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const { id } = await params
  const log = await prisma.audit_log.findUnique({ where: { id } })
  if (!log) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })

  const [enriquecido] = await enriquecerAuditoria([log])
  return NextResponse.json(enriquecido)
}