// Ordenação das listas do inventário pela seta no nome da coluna.
// Cada coluna manda o próprio id como `sort`; aqui ele vira o orderBy do Prisma.
// Setor e localidade ordenam pelo NOME (relações setor_rel / localidade_rel),
// aceitando os ids de coluna usados nas telas (setor, setor_nome, setor_id...).

type Direcao = 'asc' | 'desc'

const ALIASES_RELACAO: Record<string, 'setor_rel' | 'localidade_rel'> = {
  setor: 'setor_rel',
  setor_nome: 'setor_rel',
  setor_id: 'setor_rel',
  localidade: 'localidade_rel',
  localidade_nome: 'localidade_rel',
  localidade_id: 'localidade_rel',
}

export function ordenarInventario(
  sort: string,
  dir: Direcao,
  camposDiretos: readonly string[],
  padrao: string,
  { relacoes = true, aliases = {} }: { relacoes?: boolean; aliases?: Record<string, string> } = {},
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): any {
  const relacao = relacoes ? ALIASES_RELACAO[sort] : undefined
  if (relacao) return { [relacao]: { nome: dir } }
  const campo = aliases[sort] ?? sort
  return { [camposDiretos.includes(campo) ? campo : padrao]: dir }
}
