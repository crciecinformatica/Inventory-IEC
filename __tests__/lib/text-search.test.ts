import { idsMatchingSearch, matchesSearch, parseSearchTokens } from '@/lib/text-search'

const match = (query: string, values: Array<string | number | null | undefined>) =>
  matchesSearch(values, parseSearchTokens(query))

describe('text-search', () => {
  it('ignores accents and case', () => {
    expect(match('joao', ['João Victor Soares'])).toBe(true)
    expect(match('JOSÉ', ['jose carlos'])).toBe(true)
    expect(match('comunicacao', ['Comunicação'])).toBe(true)
    expect(match('erica', ['Érica Vaz'])).toBe(true)
  })

  it('accepts words in any order and partial words', () => {
    expect(match('soares joao', ['João Victor Soares'])).toBe(true)
    expect(match('jo vic', ['João Victor Soares'])).toBe(true)
    expect(match('joao maria', ['João Victor Soares'])).toBe(false)
  })

  it('lets each word match a different field', () => {
    expect(match('joao financeiro', ['João Victor Soares', 'Financeiro'])).toBe(true)
  })

  it('does not glue two fields together', () => {
    expect(match('soaresfinanceiro', ['João Soares', 'Financeiro'])).toBe(false)
  })

  it('ignores punctuation', () => {
    expect(match('central atendimento iec', ['Central de Atendimento - IEC'])).toBe(true)
    expect(match('a06090', ['A0-60-90-74-B8-EE'])).toBe(true)
    expect(match('a0:60:90', ['A0-60-90-74-B8-EE'])).toBe(true)
    expect(match('288.518', ['288518'])).toBe(true)
  })

  it('keeps IP fragments on octet boundaries', () => {
    expect(match('18.30', ['10.145.18.30'])).toBe(true)
    expect(match('18.30', ['10.145.18.130'])).toBe(false)
  })

  it('matches numbers', () => {
    expect(match('12345', [12345])).toBe(true)
  })

  it('treats an empty query as match-all and missing fields as no match', () => {
    expect(match('   ', ['x'])).toBe(true)
    expect(match('x', [null, undefined, ''])).toBe(false)
  })

  it('returns matching ids in input order', () => {
    const rows = [
      { id: '1', nome: 'João Victor' },
      { id: '2', nome: 'Maria' },
      { id: '3', nome: 'Joãozinho' },
    ]
    expect(idsMatchingSearch(rows, r => [r.nome], 'joao')).toEqual(['1', '3'])
  })
})
