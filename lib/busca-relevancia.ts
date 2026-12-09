/**
 * Relevância de busca compartilhada pela busca global e pelas telas de listagem.
 *
 * O banco continua filtrando com `contains` (barato e amplo); este módulo
 * reordena os candidatos para que o match exato venha primeiro e, quando o
 * termo é um IP, descarta os falsos positivos de substring (`10.0.0.1` não
 * pode trazer `10.0.0.10` / `10.0.0.100`).
 */

export type TipoTermo = 'ip' | 'ip-parcial' | 'numero' | 'texto'

export interface TermoBusca {
  original: string
  normalizado: string
  tipo: TipoTermo
}

/** Pontuações por tipo de match (maior = mais relevante). */
export const PONTUACAO = {
  EXATO: 100,
  TOKEN_EXATO: 90,
  PREFIXO: 70,
  SUFIXO: 60,
  PREFIXO_TOKEN: 60,
  LIMITE: 50,
  CONTEM: 30,
  NENHUM: 0,
} as const

export type ValorCampo = string | number | bigint | null | undefined

const IP_COMPLETO = /^\d{1,3}(\.\d{1,3}){3}$/
const IP_PARCIAL = /^\.?\d{1,3}(\.\d{1,3}){0,3}\.?$/
const SOMENTE_DIGITOS = /^\d+$/
const SEPARADORES = /[\s\-_./\\:;,|()[\]#]+/

export function normalizarTexto(valor: ValorCampo): string {
  if (valor === null || valor === undefined) return ''
  return String(valor)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function classificarTermo(termo: string): TermoBusca {
  const normalizado = normalizarTexto(termo)
  let tipo: TipoTermo = 'texto'
  if (IP_COMPLETO.test(normalizado)) tipo = 'ip'
  else if (normalizado.includes('.') && IP_PARCIAL.test(normalizado)) tipo = 'ip-parcial'
  else if (SOMENTE_DIGITOS.test(normalizado)) tipo = 'numero'
  return { original: termo, normalizado, tipo }
}

function ehDigito(ch: string | undefined) {
  return ch !== undefined && ch >= '0' && ch <= '9'
}

/** Todas as posições em que `agulha` aparece em `palheiro`. */
function ocorrencias(palheiro: string, agulha: string): number[] {
  const posicoes: number[] = []
  if (!agulha) return posicoes
  let idx = palheiro.indexOf(agulha)
  while (idx !== -1) {
    posicoes.push(idx)
    idx = palheiro.indexOf(agulha, idx + 1)
  }
  return posicoes
}

/**
 * Para IPs compara por limite de octeto: o trecho encontrado não pode estar
 * colado em outros dígitos (`.1` casa `10.0.0.1` e `10.1.0.5`, mas não
 * `10.0.0.10`). Substring sem limite de octeto vale zero.
 */
function pontuarIp(valor: string, termo: string): number {
  if (valor === termo) return PONTUACAO.EXATO

  const comecaComPonto = termo.startsWith('.')
  const terminaComPonto = termo.endsWith('.')
  let melhor: number = PONTUACAO.NENHUM

  for (const idx of ocorrencias(valor, termo)) {
    const antes = valor[idx - 1]
    const depois = valor[idx + termo.length]
    const limiteEsquerdo = comecaComPonto || !ehDigito(antes)
    const limiteDireito = terminaComPonto || !ehDigito(depois)
    if (!limiteEsquerdo || !limiteDireito) continue

    const tokenInteiro =
      (idx === 0 || (antes !== '.' && !ehDigito(antes))) &&
      (depois === undefined || (depois !== '.' && !ehDigito(depois)))

    let pontos: number
    if (tokenInteiro) pontos = PONTUACAO.TOKEN_EXATO
    else if (idx === 0) pontos = PONTUACAO.PREFIXO
    else if (idx + termo.length === valor.length) pontos = PONTUACAO.SUFIXO
    else pontos = PONTUACAO.LIMITE

    if (pontos > melhor) melhor = pontos
  }
  return melhor
}

function pontuarTexto(valor: string, termo: string): number {
  if (valor === termo) return PONTUACAO.EXATO
  if (!valor.includes(termo)) return PONTUACAO.NENHUM

  const tokens = valor.split(SEPARADORES).filter(Boolean)
  if (tokens.includes(termo)) return PONTUACAO.TOKEN_EXATO
  if (valor.startsWith(termo)) return PONTUACAO.PREFIXO
  if (tokens.some(token => token.startsWith(termo))) return PONTUACAO.PREFIXO_TOKEN

  if (SOMENTE_DIGITOS.test(termo)) {
    // Número isolado de outros dígitos (ex.: "PAT123A" para "123").
    const isolado = ocorrencias(valor, termo).some(
      idx => !ehDigito(valor[idx - 1]) && !ehDigito(valor[idx + termo.length]),
    )
    if (isolado) return PONTUACAO.LIMITE
  }
  return PONTUACAO.CONTEM
}

/** Pontua um único valor de campo contra o termo. */
export function pontuarValor(valor: ValorCampo, termo: TermoBusca | string): number {
  const t = typeof termo === 'string' ? classificarTermo(termo) : termo
  const v = normalizarTexto(valor)
  if (!t.normalizado || !v) return PONTUACAO.NENHUM
  if (t.tipo === 'ip' || t.tipo === 'ip-parcial') return pontuarIp(v, t.normalizado)
  return pontuarTexto(v, t.normalizado)
}

/**
 * Pontua um registro pelos seus campos, em ordem de prioridade: entre dois
 * registros com o mesmo tipo de match, vence o que casou num campo anterior.
 */
export function pontuarCampos(campos: ValorCampo[], termo: TermoBusca | string): number {
  const t = typeof termo === 'string' ? classificarTermo(termo) : termo
  let melhor = 0
  campos.forEach((campo, indice) => {
    const base = pontuarValor(campo, t)
    if (base === PONTUACAO.NENHUM) return
    const pontos = base * 100 - Math.min(indice, 99)
    if (pontos > melhor) melhor = pontos
  })
  return melhor
}

export function termoEhIp(termo: TermoBusca | string) {
  const t = typeof termo === 'string' ? classificarTermo(termo) : termo
  return t.tipo === 'ip' || t.tipo === 'ip-parcial'
}

/**
 * Ordena por relevância (estável: empates mantêm a ordem recebida do banco).
 *
 * Para termos de IP, registros sem nenhum match por limite de octeto são
 * descartados — são os `.10`/`.100` que o `contains` do banco trouxe. Para os
 * demais termos nada é descartado, porque o registro pode ter casado num campo
 * relacionado que não está em `campos` (setor, colaborador alocado…).
 */
export function ordenarPorRelevancia<T>(
  itens: readonly T[],
  termo: string,
  campos: (item: T) => ValorCampo[],
): T[] {
  const t = classificarTermo(termo)
  if (!t.normalizado) return [...itens]
  const descartarSemMatch = termoEhIp(t)

  return itens
    .map((item, ordem) => ({ item, ordem, pontos: pontuarCampos(campos(item), t) }))
    .filter(entrada => !descartarSemMatch || entrada.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos || a.ordem - b.ordem)
    .map(entrada => entrada.item)
}

/** Limite de candidatos lidos do banco quando a busca precisa ser ranqueada. */
export const LIMITE_CANDIDATOS_BUSCA = 5000

/**
 * Para rotas paginadas: com termo de busca, lê todos os candidatos, ranqueia
 * e pagina em memória (assim o match exato vai para a página 1 mesmo que a
 * ordenação da tabela o jogasse para outra página). Sem termo, use a
 * paginação do banco normalmente.
 */
export async function paginarPorRelevancia<T>(opcoes: {
  termo: string
  page: number
  limit: number
  buscarCandidatos: (take: number) => Promise<T[]>
  campos: (item: T) => ValorCampo[]
}): Promise<[T[], number]> {
  const { termo, page, limit, buscarCandidatos, campos } = opcoes
  const candidatos = await buscarCandidatos(LIMITE_CANDIDATOS_BUSCA)
  const ordenados = ordenarPorRelevancia(candidatos, termo, campos)
  const inicio = (page - 1) * limit
  return [ordenados.slice(inicio, inicio + limit), ordenados.length]
}
