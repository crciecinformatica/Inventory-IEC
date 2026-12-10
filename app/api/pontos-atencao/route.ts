import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { calcularPontosAtencao, RECURSOS_PONTOS_ATENCAO, type RecursoPontosAtencao } from '@/lib/pontos-atencao'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })

  const recurso = new URL(request.url).searchParams.get('recurso') as RecursoPontosAtencao | null
  if (!recurso || !RECURSOS_PONTOS_ATENCAO.includes(recurso)) {
    return NextResponse.json({ error: 'Recurso inválido' }, { status: 400 })
  }

  try {
    const pontos = await calcularPontosAtencao(recurso)
    return NextResponse.json({ data: pontos, atualizado_em: new Date().toISOString() })
  } catch (error) {
    console.error('[pontos-atencao]', error)
    return NextResponse.json({ error: 'Erro ao calcular pontos de atenção' }, { status: 500 })
  }
}
