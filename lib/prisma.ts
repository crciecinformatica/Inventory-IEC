import { PrismaClient } from '@prisma/client'

/**
 * Tabelas com exclusão lógica (lixeira): "excluir" grava excluido_em em vez de
 * apagar a linha (lib/exclusao-logica.ts). Toda LEITURA dessas tabelas pelo
 * `prisma` exportado abaixo ignora as linhas excluídas, então elas somem de
 * listas, buscas, seletores, overviews e telas de detalhe sem mexer em cada rota.
 *
 * Relações carregadas por `include` a partir de OUTRA tabela (ex.: o histórico de
 * alocações de um colaborador apontando para uma máquina excluída) continuam
 * resolvendo — a linha existe — então nada volta null. As alocações ativas são
 * encerradas no momento da exclusão.
 *
 * Para ver/restaurar excluídos use `prismaComExcluidos`, ou passe `excluido_em`
 * explicitamente no `where` (o filtro só é aplicado quando ele não foi informado).
 */
export const TABELAS_COM_EXCLUSAO_LOGICA = [
  'colaboradores',
  'maquinas',
  'notebooks',
  'aparelhos',
  'ramais',
  'impressoras',
  'racks',
  'monitores',
  'setores',
] as const

const TABELAS = new Set<string>(TABELAS_COM_EXCLUSAO_LOGICA)
const LEITURAS = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
])

function getDatabaseUrl() {
  if (!process.env.DATABASE_URL || process.env.NODE_ENV === 'production') {
    return process.env.DATABASE_URL
  }

  const url = new URL(process.env.DATABASE_URL)

  if (!url.searchParams.has('connection_limit')) {
    url.searchParams.set('connection_limit', '1')
  }

  return url.toString()
}

function criarClienteBase() {
  return new PrismaClient({
    // Logar cada SQL custa tempo e enche o log de produção; ligue com PRISMA_LOG_QUERIES=1 quando precisar.
    log: process.env.PRISMA_LOG_QUERIES === '1' ? ['query', 'warn', 'error'] : ['warn', 'error'],
    datasources: {
      db: {
        url: getDatabaseUrl(),
      },
    },
  })
}

function comFiltroDeExcluidos(base: PrismaClient) {
  return base.$extends({
    name: 'exclusao-logica',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (TABELAS.has(model) && LEITURAS.has(operation)) {
            const comWhere = (args ?? {}) as { where?: Record<string, unknown> }
            if (!comWhere.where || !('excluido_em' in comWhere.where)) {
              comWhere.where = { ...(comWhere.where ?? {}), excluido_em: null }
            }
            return query(comWhere as typeof args)
          }
          return query(args)
        },
      },
    },
  })
}

type ClienteFiltrado = ReturnType<typeof comFiltroDeExcluidos>

const globalForPrisma = globalThis as unknown as {
  prismaBase: PrismaClient | undefined
  prisma: ClienteFiltrado | undefined
}

/** Cliente sem o filtro: enxerga a lixeira. Use só para listar/restaurar excluídos. */
export const prismaComExcluidos = globalForPrisma.prismaBase ?? criarClienteBase()

export const prisma = globalForPrisma.prisma ?? comFiltroDeExcluidos(prismaComExcluidos)

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prismaBase = prismaComExcluidos
  globalForPrisma.prisma = prisma
}
