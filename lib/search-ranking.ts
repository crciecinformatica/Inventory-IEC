// Relevância da busca global (caixa "Buscar colaboradores, máquinas, ramais...").
//
// Cada campo é comparado conforme o que ele é, e não por "contém" genérico:
//   - ip:    por octeto. "30" acha 10.145.18.30 (último octeto) antes de tudo;
//            "18.30", ".30" ou "10.145.18.3" funcionam como pedaço de IP.
//   - id:    identificadores (hostname, patrimônio, ramal): igual > começa > termina > contém.
//   - code:  códigos numéricos (código de pessoa): só igual.
//   - name:  nomes de pessoas: começo do nome / começo de palavra, sem acentos.
//   - text:  modelo, fabricante, setor, localidade (conteúdo secundário).
//            Busca numérica só casa palavra inteira: "30" NÃO acha "Optiplex 3020".
//   - mac:   só com 4+ caracteres hexadecimais, ignorando separadores.
//   - uuid:  só igual ou começo com 8+ caracteres (UUIDs têm "30" por toda parte).

export type SearchFieldKind = 'ip' | 'id' | 'code' | 'name' | 'text' | 'mac' | 'uuid'

export interface SearchField {
  kind: SearchFieldKind
  value: string | number | null | undefined
}

export interface SearchQuery {
  raw: string
  norm: string
  words: string[]
  isNumeric: boolean
  isIpFragment: boolean
  hex: string | null
}

export const MAX_RESULTS = 30

/**
 * Só ficam resultados a até esta distância do melhor. Com um IP terminado em .30 (95),
 * "contém 30" em patrimônio/hostname (50) e modelo (35) saem; sem acerto forte, eles aparecem.
 */
export const RELEVANCE_WINDOW = 35

export function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

export function parseQuery(raw: string): SearchQuery {
  const norm = normalize(raw).replace(/\s+/g, ' ')
  const isNumeric = /^\d+$/.test(norm)
  const isIpFragment = !isNumeric && /^[\d.]+$/.test(norm) && /\d/.test(norm)
  const hexCandidate = norm.replace(/[\s:.-]/g, '')
  const hex = /^[0-9a-f]{4,}$/.test(hexCandidate) ? hexCandidate : null
  return {
    raw,
    norm,
    words: norm.split(' ').filter(Boolean),
    isNumeric,
    isIpFragment,
    hex,
  }
}

const IP_RE = /^\d{1,3}(\.\d{1,3}){3}$/

function words(value: string) {
  return value.split(/[^0-9a-z]+/).filter(Boolean)
}

function sameNumber(a: string, b: string) {
  return /^\d+$/.test(a) && /^\d+$/.test(b) && Number(a) === Number(b)
}

function scoreIp(q: SearchQuery, value: string): number {
  if (!IP_RE.test(value)) return 0
  if (value === q.norm) return 100

  const octets = value.split('.')
  if (q.isNumeric) {
    if (sameNumber(octets[3], q.norm)) return 95
    // Outros octetos iguais (ex.: "18" = sub-rede 10.145.18.x) valem pouco:
    // quem digita um número quase sempre procura o final do IP.
    if (octets.slice(0, 3).some((o) => sameNumber(o, q.norm))) return 20
    return 0
  }

  if (!q.isIpFragment) return 0
  const frag = q.norm
  if (frag.startsWith('.')) {
    const tail = frag.slice(1)
    if (value.endsWith(frag)) return 95
    if (tail && value.split('.').some((o) => o === tail)) return 50
  }
  if (value.startsWith(frag)) return 90
  if (value.endsWith(frag) && value.charAt(value.length - frag.length - 1) === '.') return 92
  // Pedaço que respeita os pontos, no meio do IP.
  if (`.${value}.`.includes(`.${frag.replace(/^\.|\.$/g, '')}.`)) return 70
  return 0
}

function scoreId(q: SearchQuery, value: string): number {
  const v = normalize(value)
  if (!v || !q.norm) return 0
  if (v === q.norm) return 100
  // "30" = ramal "0030": forte, mas abaixo do IP terminado em .30 (95).
  if (sameNumber(v, q.norm)) return 90
  if (v.startsWith(q.norm)) return 80
  if (v.endsWith(q.norm)) return 55
  if (v.includes(q.norm)) return 50
  return 0
}

function scoreCode(q: SearchQuery, value: string): number {
  return q.isNumeric && sameNumber(value, q.norm) ? 100 : 0
}

function scoreName(q: SearchQuery, value: string): number {
  if (q.isNumeric || q.isIpFragment) return 0
  const v = normalize(value)
  if (!v) return 0
  if (v === q.norm) return 100
  if (v.startsWith(q.norm)) return 85
  const nameWords = words(v)
  const allWordsArePrefixes = q.words.every((qw) => nameWords.some((nw) => nw.startsWith(qw)))
  if (allWordsArePrefixes) return 75
  if (q.norm.length >= 3 && v.includes(q.norm)) return 40
  return 0
}

function scoreText(q: SearchQuery, value: string): number {
  const v = normalize(value)
  if (!v) return 0
  const tokens = words(v)
  if (q.isNumeric || q.isIpFragment) {
    // Número dentro de modelo ("Optiplex 3020", "E480") não conta: só palavra inteira.
    return tokens.includes(q.norm) ? 35 : 0
  }
  if (v === q.norm) return 45
  const allWordsArePrefixes = q.words.every((qw) => tokens.some((t) => t.startsWith(qw)))
  return allWordsArePrefixes ? 35 : 0
}

function scoreMac(q: SearchQuery, value: string): number {
  if (!q.hex) return 0
  const v = normalize(value).replace(/[\s:.-]/g, '')
  if (!/^[0-9a-f]{12}$/.test(v)) return 0
  if (v === q.hex) return 100
  if (v.startsWith(q.hex)) return 80
  if (v.includes(q.hex)) return 55
  return 0
}

function scoreUuid(q: SearchQuery, value: string): number {
  const v = normalize(value)
  if (!v) return 0
  if (v === q.norm) return 100
  if (q.norm.length >= 8 && v.startsWith(q.norm)) return 80
  return 0
}

export function scoreField(q: SearchQuery, field: SearchField): number {
  if (field.value == null) return 0
  const value = String(field.value).trim()
  if (!value || !q.norm) return 0
  switch (field.kind) {
    case 'ip': return scoreIp(q, value)
    case 'id': return scoreId(q, value)
    case 'code': return scoreCode(q, value)
    case 'name': return scoreName(q, value)
    case 'text': return scoreText(q, value)
    case 'mac': return scoreMac(q, value)
    case 'uuid': return scoreUuid(q, value)
  }
}

export function scoreItem(q: SearchQuery, fields: SearchField[]): number {
  return fields.reduce((best, field) => Math.max(best, scoreField(q, field)), 0)
}

export interface Ranked<T> {
  item: T
  score: number
  typeOrder: number
  label: string
}

/** Ordena por relevância, tira os que ficam longe do melhor e limita a quantidade. */
export function rankResults<T>(entries: Ranked<T>[], limit = MAX_RESULTS): Ranked<T>[] {
  const matched = entries.filter((e) => e.score > 0)
  const top = matched.reduce((best, e) => Math.max(best, e.score), 0)
  const kept = matched.filter((e) => e.score >= top - RELEVANCE_WINDOW)
  return kept
    .sort((a, b) =>
      b.score - a.score
      || a.typeOrder - b.typeOrder
      || a.label.localeCompare(b.label, 'pt-BR', { numeric: true, sensitivity: 'base' }))
    .slice(0, limit)
}
