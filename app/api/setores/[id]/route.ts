import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions, requireAdmin } from '@/lib/auth'
import { aplicarMovimento, planejarLiberacoes, planejarMovimento, validarNovas, registroDoMovimento, selecaoVazia, validarSelecao, listaExcluir } from '@/lib/setores-membros'
import { prisma, prismaComExcluidos } from '@/lib/prisma'
import { registrarAuditoria, getAuditSession, descricaoDiff } from '@/lib/audit'
import { contarVinculosDoSetor, desvincularItensDoSetor, resumoDoLote, type DesvinculoEmLote } from '@/lib/setores'
import type { Prisma } from '@prisma/client'

export const runtime = 'nodejs'
type Props = { params: Promise<{ id: string }> }

async function autorizar() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  return requireAdmin()
}

/** Dados do único registro "Processo em lote" de uma desativação/exclusão. */
function registroDoLote(
  setor: { id: string; nome: string; descricao: string | null; ativo: boolean },
  operacao: 'desativar' | 'excluir',
  lote: DesvinculoEmLote,
  usuario: { usuario_id: string | null; usuario_nome: string | null },
): Prisma.audit_logUncheckedCreateInput {
  const verbo = operacao === 'excluir' ? 'excluído (movido para a lixeira)' : 'desativado'
  return {
    tabela: 'setores',
    registro_id: setor.id,
    acao: 'LOTE',
    descricao: lote.total > 0
      ? `Setor "${setor.nome}" ${verbo}: ${resumoDoLote(lote)} desvinculado(s) em lote`
      : `Setor "${setor.nome}" ${verbo} (nenhum item vinculado)`,
    dados_anteriores: {
      setor: { nome: setor.nome, descricao: setor.descricao, ativo: setor.ativo },
      desvinculados: { ...lote.itens },
      ...(lote.emprestimos_encerrados.length ? { emprestimos_encerrados: lote.emprestimos_encerrados } : {}),
      ...(lote.emprestimos_sem_setor.length ? { emprestimos_sem_setor: lote.emprestimos_sem_setor } : {}),
      ...(lote.alocacoes_monitores_encerradas.length ? { alocacoes_monitores_encerradas: lote.alocacoes_monitores_encerradas } : {}),
    } as Prisma.InputJsonValue,
    dados_novos: {
      operacao: operacao === 'excluir' ? 'Setor movido para a lixeira' : 'Setor desativado',
      itens_desvinculados: lote.total,
      ...(operacao === 'desativar' ? { ativo: false } : {}),
    },
    usuario_id: usuario.usuario_id,
    usuario_nome: usuario.usuario_nome,
  }
}

/** Quantos itens serão desvinculados (aviso antes de desativar/excluir). */
export async function GET(_: Request, { params }: Props) {
  try {
    const denied = await autorizar()
    if (denied) return denied
    const { id } = await params
    const setor = await prisma.setores.findUnique({ where: { id }, select: { id: true } })
    if (!setor) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
    return NextResponse.json(await contarVinculosDoSetor(id))
  } catch (err) {
    console.error('[GET /api/setores/[id]]', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}

/**
 * Edita o setor. Passar de ativo para inativo desvincula tudo o que estava
 * nele (itens ficam sem setor; nada é excluído) num único processo em lote.
 */
export async function PUT(request: Request, { params }: Props) {
  try {
    const denied = await autorizar()
    if (denied) return denied

    const { id } = await params
    const usuario = await getAuditSession()
    const { nome, descricao, ativo, membros, levar_vinculados, novas_alocacoes, excluir_vinculados } = await request.json()
    const selecao = validarSelecao(membros)
    const novas = validarNovas(novas_alocacoes)

    const anterior = await prisma.setores.findUnique({ where: { id } })
    if (!anterior) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })

    const data: Prisma.setoresUncheckedUpdateInput = {}
    if (nome !== undefined)      data.nome      = nome.trim()
    if (descricao !== undefined) data.descricao = descricao || null
    if (ativo !== undefined)     data.ativo     = ativo

    const desativando = anterior.ativo && ativo === false
    if (!desativando) {
      const plano = selecaoVazia(selecao) ? [] : await planejarMovimento(selecao, { levarVinculados: levar_vinculados !== false, excluir: listaExcluir(excluir_vinculados) })
      const liberacoes = plano.length ? await planejarLiberacoes(plano, id) : []
      const item = await prisma.setores.update({ where: { id }, data })
      if (Object.keys(data).length) {
        await registrarAuditoria({
          tabela: 'setores', registro_id: id, acao: 'UPDATE',
          descricao: descricaoDiff(anterior, data),
          dados_anteriores: anterior,
          dados_novos: data,
          ...usuario,
        })
      }
      let movidos = 0
      if (plano.length || novas.length) {
        movidos = await prismaComExcluidos.$transaction(async tx => {
          const movimento = await aplicarMovimento(tx, id, plano, liberacoes, novas)
          if (movimento.movidos.length || movimento.novas.length || movimento.liberadas.length) await tx.audit_log.create({ data: registroDoMovimento(item, movimento, usuario) })
          return movimento.movidos.length
        })
      }
      return NextResponse.json({ ...item, movidos })
    }

    // Desativação: o "ativo" entra no registro do lote; o resto (nome etc.), se mudou, vira uma edição normal.
    const { ativo: _ativo, ...outros } = data
    const mudouOutros = Object.keys(outros).some(campo =>
      (outros as Record<string, unknown>)[campo] !== (anterior as Record<string, unknown>)[campo])

    const { item, lote } = await prismaComExcluidos.$transaction(async tx => {
      const item = await tx.setores.update({ where: { id }, data })
      const lote = await desvincularItensDoSetor(tx, id)
      if (mudouOutros) {
        await tx.audit_log.create({
          data: {
            tabela: 'setores', registro_id: id, acao: 'UPDATE',
            descricao: descricaoDiff(anterior, outros),
            dados_anteriores: anterior as unknown as Prisma.InputJsonValue,
            dados_novos: outros as Prisma.InputJsonValue,
            ...usuario,
          },
        })
      }
      await tx.audit_log.create({ data: registroDoLote({ ...anterior, ...item }, 'desativar', lote, usuario) })
      return { item, lote }
    })

    return NextResponse.json({ ...item, desvinculados: lote.total })
  } catch (err) {
    console.error('[PUT /api/setores/[id]]', err)
    if (err instanceof Error && /^(Colaborador já possui|Seleção grande)/.test(err.message)) return NextResponse.json({ error: err.message }, { status: 400 })
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}

/**
 * Manda o setor para a lixeira. Antes, desvincula tudo o que estava nele: os
 * itens ficam sem setor e NENHUM item é excluído. Tudo vira um único registro
 * "Processo em lote" na auditoria. O nome é liberado (ganha um sufixo) para um
 * setor novo poder usá-lo; a restauração devolve o nome e religa os itens que
 * continuarem sem setor (lib/exclusao-logica.ts → religarSetor).
 */
export async function DELETE(_: Request, { params }: Props) {
  try {
    const denied = await autorizar()
    if (denied) return denied

    const { id } = await params
    const usuario = await getAuditSession()

    const setor = await prisma.setores.findUnique({ where: { id } })
    if (!setor) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })

    const lote = await prismaComExcluidos.$transaction(async tx => {
      const lote = await desvincularItensDoSetor(tx, id)
      await tx.setores.update({
        where: { id },
        data: {
          nome: `${setor.nome} (excluído ${id.slice(0, 8)})`,
          excluido_em: new Date(),
          excluido_por: usuario.usuario_nome,
          excluido_snapshot: { justificativa: null, alocacoes: [], emprestimos: [], lote, nome_original: setor.nome } as unknown as Prisma.InputJsonValue,
        },
      })
      await tx.audit_log.create({ data: registroDoLote(setor, 'excluir', lote, usuario) })
      return lote
    })

    return NextResponse.json({ ok: true, desvinculados: lote.total })
  } catch (err) {
    console.error('[DELETE /api/setores/[id]]', err)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
