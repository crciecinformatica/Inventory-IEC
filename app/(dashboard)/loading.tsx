'use client'

import { usePathname } from 'next/navigation'
import { DashboardSkeleton, GenericSkeleton, InventorySkeleton } from '@/components/layout/page-skeletons'

// Telas com overview (métricas + setores) acima da tabela.
const COM_OVERVIEW = ['/maquinas', '/notebooks', '/aparelhos', '/ramais', '/monitores', '/impressoras', '/racks', '/colaboradores']
// Telas de lista simples (cabeçalho + filtros + tabela).
const SO_TABELA = ['/movimentacoes', '/pedidos', '/usuarios', '/lixeira']

export default function Loading() {
  const pathname = usePathname() ?? ''
  const raiz = `/${pathname.split('/')[1] ?? ''}`

  if (raiz === '/dashboard' || raiz === '/') return <DashboardSkeleton />
  if (COM_OVERVIEW.includes(raiz)) return <InventorySkeleton />
  if (SO_TABELA.includes(raiz)) return <InventorySkeleton withOverview={false} />
  return <GenericSkeleton />
}
