export interface AuditLog {
  id: string
  tabela: string
  registro_id: string
  acao: string
  descricao: string | null
  dados_anteriores: unknown
  dados_novos: unknown
  usuario_id: string | null
  usuario_nome: string | null
  usuario_nome_original?: string | null
  /** Quem aprovou (alterações vindas de pedido); usuario_* é quem solicitou. */
  aprovado_por_id?: string | null
  aprovado_por_nome?: string | null
  /** Preenchidos pela API: nome do registro auditado e id -> nome dos vínculos. */
  registro_rotulo?: string | null
  referencias?: Record<string, string>
  /** Restaurações antigas sem dados: estado atual do registro restaurado. */
  registro_atual?: Record<string, unknown> | null
  created_at: string | null
}

export const ACAO_COLORS: Record<string, string> = {
  CREATE:          'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
  UPDATE:          'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  DELETE:          'bg-red-200 text-red-800 dark:bg-red-950 dark:text-red-300',
  ALOCAR:          'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  DESALOCAR:       'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  EDITAR_ALOCACAO: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  APROVAR:         'bg-green-100 text-green-600 dark:bg-green-950 dark:text-green-400',
  REJEITAR:        'bg-red-100 text-red-500 dark:bg-red-950 dark:text-red-400',
  RECUSAR:         'bg-red-100 text-red-500 dark:bg-red-950 dark:text-red-400',
  RESTAURAR:       'bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300',
  LOTE:            'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300',
}

/** Cor (hex) de cada ação nos gráficos: exclusão vermelho, recusa/rejeição um vermelho-rosado, aprovação verde. */
export const ACAO_HEX: Record<string, string> = {
  CREATE: '#14b8a6',
  UPDATE: '#3b82f6',
  DELETE: '#dc2626',
  ALOCAR: '#8b5cf6',
  DESALOCAR: '#f97316',
  EDITAR_ALOCACAO: '#f59e0b',
  APROVAR: '#22c55e',
  REJEITAR: '#f87171',
  RECUSAR: '#f87171',
  RESTAURAR: '#06b6d4',
  LOTE: '#d946ef',
}

export const ACAO_LABELS: Record<string, string> = {
  CREATE:          'Criação',
  UPDATE:          'Edição',
  DELETE:          'Exclusão',
  ALOCAR:          'Alocação',
  DESALOCAR:       'Desalocação',
  EDITAR_ALOCACAO: 'Edição de Alocação',
  APROVAR:         'Aprovação',
  REJEITAR:        'Rejeição',
  RECUSAR:         'Recusa',
  RESTAURAR:       'Restauração',
  LOTE:            'Processo em lote',
}

export const TABELAS_OPCOES = [
  { value: 'maquinas',            label: 'Máquinas' },
  { value: 'notebooks',           label: 'Notebooks' },
  { value: 'aparelhos',           label: 'Aparelhos' },
  { value: 'impressoras',         label: 'Impressoras' },
  { value: 'monitores',           label: 'Monitores' },
  { value: 'ramais',              label: 'Ramais' },
  { value: 'racks',               label: 'Racks' },
  { value: 'colaboradores',       label: 'Colaboradores' },
  { value: 'setores',             label: 'Setores' },
  { value: 'movimentacoes',       label: 'Movimentações' },
  { value: 'usuarios',            label: 'Usuários' },
  { value: 'solicitacoes_usuarios', label: 'Solicitações de Usuário' },
  { value: 'solicitacoes_inventario', label: 'Solicitações de Inventário' },
  { value: 'forum',               label: 'Fórum - Todos' },
  { value: 'forum_topicos',       label: 'Fórum - Tópicos' },
  { value: 'forum_comentarios',   label: 'Fórum - Comentários' },
  { value: 'forum_reacoes',       label: 'Fórum - Reações' },
  { value: 'forum_arquivos',      label: 'Fórum - Arquivos' },
  { value: 'forum_pastas',        label: 'Fórum - Pastas' },
  { value: 'alocacoes_maquinas',  label: 'Alocações - Máquinas' },
  { value: 'alocacoes_notebooks', label: 'Alocações - Notebooks' },
  { value: 'alocacoes_aparelhos', label: 'Alocações - Aparelhos' },
  { value: 'alocacoes_ramais',    label: 'Alocações - Ramais' },
  { value: 'alocacoes_monitores', label: 'Alocações - Monitores' },
]

/** Nome do item no singular, para montar o nome do processo ("Criação de Ramal"). */
const ITEM_SINGULAR: Record<string, string> = {
  maquinas: 'Máquina',
  notebooks: 'Notebook',
  aparelhos: 'Aparelho',
  impressoras: 'Impressora',
  monitores: 'Monitor',
  ramais: 'Ramal',
  racks: 'Rack',
  colaboradores: 'Colaborador',
  setores: 'Setor',
  localidades: 'Localidade',
  usuarios: 'Usuário',
  alocacoes_maquinas: 'Máquina',
  alocacoes_notebooks: 'Notebook',
  alocacoes_aparelhos: 'Aparelho',
  alocacoes_ramais: 'Ramal',
  alocacoes_monitores: 'Monitor',
  forum_topicos: 'Tópico',
  forum_comentarios: 'Comentário',
  forum_reacoes: 'Reação',
  forum_arquivos: 'Arquivo',
  forum_pastas: 'Pasta',
}

/** Nome do processo, no lugar da ação técnica: "Alocação de Ramal", "Criação de Máquina", "Aprovação de Pedido". */
export function nomeDoProcesso(acao: string, tabela: string): string {
  if (acao === 'LOTE') return 'Processo em lote'
  const item = ITEM_SINGULAR[tabela]
  if (tabela === 'solicitacoes_inventario') {
    const pedido: Record<string, string> = {
      CREATE: 'Abertura de Pedido',
      UPDATE: 'Atualização de Pedido',
      APROVAR: 'Aprovação de Pedido',
      RECUSAR: 'Recusa de Pedido',
      REJEITAR: 'Recusa de Pedido',
      DELETE: 'Exclusão de Pedido',
    }
    return pedido[acao] ?? `${ACAO_LABELS[acao] ?? acao} de Pedido`
  }
  if (tabela === 'solicitacoes_usuarios') return `${ACAO_LABELS[acao] ?? acao} de Solicitação de Acesso`
  const base = ACAO_LABELS[acao] ?? acao
  return item ? `${base} de ${item}` : base
}
