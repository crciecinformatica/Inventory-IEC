// Busca textual tolerante usada pelas listas (colaboradores, máquinas, ramais...).
//
// O `contains` do Prisma (ILIKE) exige acento e pontuação iguais: "joao" não achava "João",
// "comunicacao" não achava "Comunicação" e "a06090" não achava o MAC "A0-60-90-...".
// Aqui cada palavra digitada precisa aparecer em algum campo, ignorando maiúsculas,
// acentos e pontuação, e as palavras podem vir em qualquer ordem ("silva maria").
//
// As tabelas do inventário são pequenas (centenas de linhas), então a rota lê só os campos
// pesquisáveis, filtra aqui e devolve os ids para a consulta Prisma normal (com paginação,
// ordenação e os demais filtros intactos).

export type SearchableValue = string | number | null | undefined

/** Minúsculas e sem acentos. */
export function foldText(value: string) {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Sem acentos, pontuação vira espaço: "Central de Atendimento - IEC" -> "central de atendimento iec". */
export function spacedText(value: string) {
  return foldText(value).replace(/[^a-z0-9]+/g, ' ').trim()
}

/** Sem acentos, sem pontuação e sem espaços: "A0-60-90" -> "a06090". */
export function compactText(value: string) {
  return foldText(value).replace(/[^a-z0-9]+/g, '')
}

export interface SearchTokens {
  spaced: string[]
  compact: string[]
}

export function parseSearchTokens(query: string): SearchTokens {
  const raw = query.trim().split(/\s+/).filter(Boolean)
  const spaced: string[] = []
  const compact: string[] = []
  for (const token of raw) {
    const s = spacedText(token)
    if (!s) continue
    spaced.push(s)
    // Só para pedaços com número (IP, MAC, patrimônio): "a06090", "288518".
    compact.push(/\d/.test(s) ? compactText(token) : '')
  }
  return { spaced, compact }
}

/** Verdadeiro quando toda palavra da busca aparece em algum dos campos. */
export function matchesSearch(values: SearchableValue[], tokens: SearchTokens) {
  if (tokens.spaced.length === 0) return true
  const fields = values
    .filter((value): value is string | number => value !== null && value !== undefined && value !== '')
    .map(value => String(value))
  if (fields.length === 0) return false

  // Separador fora do alfabeto normalizado: uma palavra nunca "cola" dois campos.
  const spacedDoc = ` ${fields.map(spacedText).join(' \u0001 ')} `
  const compactFields = fields.map(compactText)

  return tokens.spaced.every((token, index) => {
    if (spacedDoc.includes(token)) return true
    const compact = tokens.compact[index]
    return compact ? compactFields.some(field => field.includes(compact)) : false
  })
}

/** Ids das linhas cujos campos casam com a busca, na ordem recebida. */
export function idsMatchingSearch<T extends { id: string }>(
  rows: T[],
  fields: (row: T) => SearchableValue[],
  query: string,
): string[] {
  const tokens = parseSearchTokens(query)
  return rows.filter(row => matchesSearch(fields(row), tokens)).map(row => row.id)
}

/** Nomes dos colaboradores com alocação ativa (relação comum a máquinas, notebooks, aparelhos, ramais). */
export function activeAllocationNames(
  alocacoes: Array<{ colaborador: { nome: string | null } | null }> | null | undefined,
): SearchableValue[] {
  return (alocacoes ?? []).map(alocacao => alocacao.colaborador?.nome)
}
