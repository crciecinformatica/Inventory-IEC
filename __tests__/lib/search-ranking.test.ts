import { parseQuery, rankResults, scoreField, scoreItem, type Ranked, type SearchField } from '@/lib/search-ranking'

const score = (q: string, field: SearchField) => scoreField(parseQuery(q), field)

describe('search-ranking: IP', () => {
  it('ranks the last octet first for a bare number', () => {
    expect(score('30', { kind: 'ip', value: '10.145.18.30' })).toBe(95)
    expect(score('30', { kind: 'ip', value: '10.145.18.130' })).toBe(0)
    expect(score('30', { kind: 'ip', value: '10.145.18.230' })).toBe(0)
  })

  it('gives other octets only a low score (a subnet is not what a number usually means)', () => {
    expect(score('18', { kind: 'ip', value: '10.145.18.30' })).toBe(20)
    expect(score('10', { kind: 'ip', value: '10.145.18.30' })).toBe(20)
    expect(score('10', { kind: 'ip', value: '10.145.18.10' })).toBe(95)
  })

  it('understands IP fragments with dots', () => {
    expect(score('.30', { kind: 'ip', value: '10.145.18.30' })).toBe(95)
    expect(score('18.30', { kind: 'ip', value: '10.145.18.30' })).toBe(92)
    expect(score('8.30', { kind: 'ip', value: '10.145.18.30' })).toBe(0)
    expect(score('10.145.18.3', { kind: 'ip', value: '10.145.18.30' })).toBe(90)
    expect(score('10.145.18.30', { kind: 'ip', value: '10.145.18.30' })).toBe(100)
    expect(score('145.18', { kind: 'ip', value: '10.145.18.30' })).toBe(70)
  })

  it('ignores values that are not IPs', () => {
    expect(score('30', { kind: 'ip', value: '-' })).toBe(0)
    expect(score('30', { kind: 'ip', value: '' })).toBe(0)
    expect(score('30', { kind: 'ip', value: null })).toBe(0)
  })
})

describe('search-ranking: secondary text (model, maker, sector)', () => {
  it('does not match numbers inside model names', () => {
    expect(score('30', { kind: 'text', value: 'Optiplex 3020' })).toBe(0)
    expect(score('30', { kind: 'text', value: 'OptiPlex 3030 SFF' })).toBe(0)
    expect(score('480', { kind: 'text', value: 'E480' })).toBe(0)
  })

  it('matches a whole number word', () => {
    expect(score('800', { kind: 'text', value: 'ELITEDESK 800' })).toBe(35)
  })

  it('matches words by their start, accent-insensitive', () => {
    expect(score('opti', { kind: 'text', value: 'Optiplex SFF 7020' })).toBe(35)
    expect(score('plex', { kind: 'text', value: 'Optiplex SFF 7020' })).toBe(0)
    expect(score('comunicacao', { kind: 'text', value: 'Comunicação' })).toBe(45)
    expect(score('dell', { kind: 'text', value: 'DELL' })).toBe(45)
  })
})

describe('search-ranking: identifiers', () => {
  it('orders equal > starts > ends > contains', () => {
    expect(score('sgbieccrel08030', { kind: 'id', value: 'SGBIECCREL08030' })).toBe(100)
    expect(score('sgbiec', { kind: 'id', value: 'SGBIECCREL08030' })).toBe(80)
    expect(score('08030', { kind: 'id', value: 'SGBIECCREL08030' })).toBe(55)
    expect(score('crel', { kind: 'id', value: 'SGBIECCREL08030' })).toBe(50)
  })

  it('treats numbers with leading zeros as equal (ramal 0043), but below an IP last octet', () => {
    expect(score('43', { kind: 'id', value: '0043' })).toBe(90)
    expect(score('0043', { kind: 'id', value: '0043' })).toBe(100)
    expect(score('43', { kind: 'id', value: '0043' })).toBeLessThan(score('43', { kind: 'ip', value: '10.145.18.43' }))
  })

  it('never matches fragments inside UUIDs', () => {
    expect(score('30', { kind: 'uuid', value: 'b204574a-8f54-4019-8643-29b5a2f631ef' })).toBe(0)
    expect(score('b204574a', { kind: 'uuid', value: 'b204574a-8f54-4019-8643-29b5a2f631ef' })).toBe(80)
  })

  it('matches person codes only exactly', () => {
    expect(score('12345', { kind: 'code', value: 12345 })).toBe(100)
    expect(score('123', { kind: 'code', value: 12345 })).toBe(0)
  })

  it('matches MACs only with 4+ hex chars, ignoring separators', () => {
    expect(score('30', { kind: 'mac', value: 'C0-74-AD-50-50-84' })).toBe(0)
    expect(score('c074ad', { kind: 'mac', value: 'C0-74-AD-50-50-84' })).toBe(80)
    expect(score('c0:74:ad:50:50:84', { kind: 'mac', value: 'C0-74-AD-50-50-84' })).toBe(100)
  })
})

describe('search-ranking: names', () => {
  it('matches start of name and start of words, accent-insensitive', () => {
    expect(score('joao', { kind: 'name', value: 'João Victor Soares' })).toBe(85)
    expect(score('victor', { kind: 'name', value: 'João Victor Soares' })).toBe(75)
    expect(score('jo so', { kind: 'name', value: 'João Victor Soares' })).toBe(75)
    expect(score('ares', { kind: 'name', value: 'João Victor Soares' })).toBe(40)
    expect(score('30', { kind: 'name', value: 'João Victor Soares' })).toBe(0)
  })
})

describe('search-ranking: rankResults', () => {
  const machine = (label: string, fields: SearchField[], q: string): Ranked<string> => ({
    item: label, label, typeOrder: 0, score: scoreItem(parseQuery(q), fields),
  })

  it('puts the .30 IP first and drops model/UUID noise for "30"', () => {
    const q = '30'
    const ranked = rankResults([
      machine('10.145.18.105', [
        { kind: 'ip', value: '10.145.18.105' },
        { kind: 'text', value: 'OptiPlex 3020' },
        { kind: 'uuid', value: '3030aaaa-0000-0000-0000-000000000000' },
      ], q),
      machine('10.145.18.130', [
        { kind: 'ip', value: '10.145.18.130' },
        { kind: 'id', value: 'SGBIECCREL08130' },
      ], q),
      machine('10.145.18.30', [
        { kind: 'ip', value: '10.145.18.30' },
        { kind: 'id', value: 'SGBIECCREL08030' },
      ], q),
      machine('notebook 288530', [{ kind: 'id', value: '288530' }], q),
    ])

    expect(ranked.map((r) => r.item)).toEqual(['10.145.18.30'])
  })

  it('keeps weak matches when nothing strong exists', () => {
    const q = 'dell'
    const ranked = rankResults([
      machine('a', [{ kind: 'text', value: 'DELL' }], q),
      machine('b', [{ kind: 'text', value: 'Lenovo' }], q),
    ])
    expect(ranked.map((r) => r.item)).toEqual(['a'])
  })

  it('sorts IPs naturally on ties', () => {
    const q = '30'
    const ranked = rankResults([
      machine('10.145.241.30', [{ kind: 'ip', value: '10.145.241.30' }], q),
      machine('10.145.18.30', [{ kind: 'ip', value: '10.145.18.30' }], q),
    ])
    expect(ranked.map((r) => r.item)).toEqual(['10.145.18.30', '10.145.241.30'])
  })
})
