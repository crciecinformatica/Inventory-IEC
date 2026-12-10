import { prisma } from '@/lib/prisma'

/**
 * Pontos de atenção calculados no servidor: inconsistências entre registros que a
 * lista da página não consegue ver sozinha (colaborador inativo, duplicados, vínculos
 * quebrados). Cada ponto devolve os ids afetados, para o overview filtrar a tabela.
 * Só olha registros fora da lixeira (o client `prisma` já filtra isso).
 */
export const RECURSOS_PONTOS_ATENCAO = [
  'maquinas',
  'notebooks',
  'aparelhos',
  'ramais',
  'monitores',
  'colaboradores',
  'impressoras',
] as const
export type RecursoPontosAtencao = (typeof RECURSOS_PONTOS_ATENCAO)[number]

export interface PontoAtencao {
  kind: string
  label: string
  detail: string
  tone: 'warning' | 'danger'
  ids: string[]
}

type ColaboradorRef = { status: string; excluido_em: Date | null } | null

function colaboradorInvalido(colaborador: ColaboradorRef) {
  return Boolean(colaborador && (colaborador.status !== 'Ativo' || colaborador.excluido_em))
}

// Valores de preenchimento ("-", "sem", "n/a"...) contam como vazio, não como duplicado.
const PLACEHOLDERS = new Set(['sem', 'nao', 'não', 'na', 'n/a', 'nd', 'n/d', 'none', 'null', 'nenhum', 'nenhuma', '0', 's/n', 'sn', 'sem patrimonio', 'sem patrimônio', 'sem ip', 'sem serial', 'dhcp'])

function normalizar(value: string | null | undefined) {
  const texto = (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  if (!/[a-z0-9à-ú]/i.test(texto) || PLACEHOLDERS.has(texto)) return ''
  return texto
}

/** Ids dos registros que repetem um valor (vazio não conta). */
function duplicados<T extends { id: string }>(items: T[], getValue: (item: T) => string | null | undefined) {
  const porValor = new Map<string, string[]>()
  for (const item of items) {
    const valor = normalizar(getValue(item))
    if (!valor) continue
    porValor.set(valor, [...(porValor.get(valor) ?? []), item.id])
  }
  return Array.from(porValor.values()).filter(ids => ids.length > 1).flat()
}

function ponto(kind: string, label: string, detail: string, ids: string[], tone: PontoAtencao['tone'] = 'warning'): PontoAtencao {
  return { kind: `attention:${kind}`, label, detail, tone, ids: Array.from(new Set(ids)) }
}

const COLABORADOR_REF = { select: { status: true, excluido_em: true } } as const
const ALOCACAO_ATIVA = { where: { ativo: true }, select: { colaborador: COLABORADOR_REF } } as const

export async function calcularPontosAtencao(recurso: RecursoPontosAtencao): Promise<PontoAtencao[]> {
  switch (recurso) {
    case 'maquinas': {
      const rows = await prisma.maquinas.findMany({
        select: { id: true, nome_host: true, endereco_ip: true, patrimonio_cpu: true, data_revisao: true, alocacoes: ALOCACAO_ATIVA },
      })
      return [
        ponto('inactive-holder', 'Com colaborador inativo', 'alocadas a quem está inativo ou na lixeira',
          rows.filter(row => row.alocacoes.some(a => colaboradorInvalido(a.colaborador))).map(row => row.id), 'danger'),
        ponto('duplicate-ip', 'IP repetido', 'mesmo endereço IP em mais de uma máquina', duplicados(rows, row => row.endereco_ip), 'danger'),
        ponto('duplicate-host', 'Hostname repetido', 'mesmo nome de host em mais de uma máquina', duplicados(rows, row => row.nome_host)),
        ponto('duplicate-patrimonio', 'Patrimônio repetido', 'mesmo patrimônio de CPU em mais de uma máquina', duplicados(rows, row => row.patrimonio_cpu)),
        ponto('no-revision', 'Nunca revisadas', 'sem data de revisão registrada', rows.filter(row => !row.data_revisao).map(row => row.id)),
      ]
    }
    case 'notebooks': {
      const rows = await prisma.notebooks.findMany({
        select: {
          id: true, numero_patrimonio: true, data_revisao: true, emprestado: true,
          emprestado_colaborador_id: true, emprestado_setor_id: true,
          emprestado_colaborador: COLABORADOR_REF,
          alocacoes: ALOCACAO_ATIVA,
        },
      })
      return [
        ponto('inactive-holder', 'Com colaborador inativo', 'emprestados a quem está inativo ou na lixeira',
          rows.filter(row => row.alocacoes.some(a => colaboradorInvalido(a.colaborador)) || (row.emprestado && colaboradorInvalido(row.emprestado_colaborador))).map(row => row.id), 'danger'),
        ponto('loan-without-holder', 'Empréstimo sem responsável', 'marcado como emprestado sem colaborador nem setor',
          rows.filter(row => row.emprestado && !row.emprestado_colaborador_id && !row.emprestado_setor_id).map(row => row.id)),
        ponto('duplicate-patrimonio', 'Patrimônio repetido', 'mesmo patrimônio em mais de um notebook', duplicados(rows, row => row.numero_patrimonio)),
        ponto('no-revision', 'Nunca revisados', 'sem data de revisão registrada', rows.filter(row => !row.data_revisao).map(row => row.id)),
      ]
    }
    case 'aparelhos': {
      const rows = await prisma.aparelhos.findMany({
        select: { id: true, endereco_ip: true, endereco_mac: true, status: true, alocacoes: ALOCACAO_ATIVA },
      })
      return [
        ponto('inactive-holder', 'Com colaborador inativo', 'alocados a quem está inativo ou na lixeira',
          rows.filter(row => row.alocacoes.some(a => colaboradorInvalido(a.colaborador))).map(row => row.id), 'danger'),
        ponto('inactive-allocated', 'Inativo mas alocado', 'aparelho marcado como inativo com alocação ativa',
          rows.filter(row => row.status === false && row.alocacoes.length > 0).map(row => row.id)),
        ponto('duplicate-ip', 'IP repetido', 'mesmo endereço IP em mais de um aparelho', duplicados(rows, row => row.endereco_ip), 'danger'),
        ponto('duplicate-mac', 'MAC repetido', 'mesmo endereço MAC em mais de um aparelho', duplicados(rows, row => row.endereco_mac), 'danger'),
      ]
    }
    case 'ramais': {
      const rows = await prisma.ramais.findMany({
        select: { id: true, numero_ramal: true, prefixo_telefonico: true, senha_acesso: true, password: true, alocacoes: ALOCACAO_ATIVA },
      })
      return [
        ponto('inactive-holder', 'Com colaborador inativo', 'alocados a quem está inativo ou na lixeira',
          rows.filter(row => row.alocacoes.some(a => colaboradorInvalido(a.colaborador))).map(row => row.id), 'danger'),
        ponto('duplicate-number', 'Número repetido', 'mesmo número de ramal cadastrado mais de uma vez',
          duplicados(rows, row => row.numero_ramal ? `${row.prefixo_telefonico ?? ''}-${row.numero_ramal}` : null), 'danger'),
        ponto('no-password', 'Sem senha', 'ramal sem senha de acesso registrada',
          rows.filter(row => !normalizar(row.senha_acesso) && !normalizar(row.password)).map(row => row.id)),
      ]
    }
    case 'monitores': {
      const rows = await prisma.monitores.findMany({
        select: {
          id: true, serial: true, codigo_interno: true, patrimonio: true,
          alocacoes: { where: { ativo: true }, select: { maquina: { select: { excluido_em: true } } } },
        },
      })
      return [
        ponto('deleted-machine', 'Em máquina na lixeira', 'vinculados a uma máquina excluída',
          rows.filter(row => row.alocacoes.some(a => a.maquina?.excluido_em)).map(row => row.id), 'danger'),
        ponto('multiple-machines', 'Em mais de uma máquina', 'com mais de um vínculo ativo',
          rows.filter(row => row.alocacoes.length > 1).map(row => row.id), 'danger'),
        ponto('duplicate-serial', 'Serial repetido', 'mesmo número de série em mais de um monitor', duplicados(rows, row => row.serial)),
        ponto('no-identity', 'Sem código nem patrimônio', 'sem código interno e sem patrimônio',
          rows.filter(row => !normalizar(row.codigo_interno) && !normalizar(row.patrimonio)).map(row => row.id)),
      ]
    }
    case 'colaboradores': {
      const ativa = { where: { ativo: true }, select: { id: true } } as const
      const rows = await prisma.colaboradores.findMany({
        select: {
          id: true, nome: true, codigo: true, status: true, setor_id: true,
          alocacoes_maquinas: ativa, alocacoes_notebooks: ativa, alocacoes_aparelhos: ativa, alocacoes_ramais: ativa,
          notebooks_emprestados: { where: { emprestado: true }, select: { id: true } },
        },
      })
      const ativos = rows.filter(row => row.status === 'Ativo')
      return [
        ponto('inactive-with-devices', 'Inativos com equipamentos', 'inativos que ainda têm alocação ou empréstimo ativo',
          rows.filter(row => row.status !== 'Ativo' && (
            row.alocacoes_maquinas.length + row.alocacoes_notebooks.length + row.alocacoes_aparelhos.length +
            row.alocacoes_ramais.length + row.notebooks_emprestados.length > 0
          )).map(row => row.id), 'danger'),
        ponto('active-without-sector', 'Ativos sem setor', 'colaboradores ativos sem setor definido',
          ativos.filter(row => !row.setor_id).map(row => row.id)),
        ponto('duplicate-code', 'Código repetido', 'mesmo código em mais de um colaborador',
          duplicados(rows, row => row.codigo === null ? null : String(row.codigo)), 'danger'),
        ponto('duplicate-name', 'Nome repetido', 'colaboradores ativos com o mesmo nome', duplicados(ativos, row => row.nome)),
      ]
    }
    case 'impressoras': {
      const rows = await prisma.impressoras.findMany({ select: { id: true, endereco_ip: true, numero_serie: true, nome_host: true } })
      return [
        ponto('duplicate-ip', 'IP repetido', 'mesmo endereço IP em mais de uma impressora', duplicados(rows, row => row.endereco_ip), 'danger'),
        ponto('duplicate-serial', 'Serial repetido', 'mesmo número de série em mais de uma impressora', duplicados(rows, row => row.numero_serie)),
        ponto('duplicate-host', 'Hostname repetido', 'mesmo nome de host em mais de uma impressora', duplicados(rows, row => row.nome_host)),
      ]
    }
  }
}
