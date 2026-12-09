import {
  classificarTermo,
  ordenarPorRelevancia,
  paginarPorRelevancia,
  pontuarCampos,
  pontuarValor,
  PONTUACAO,
} from '@/lib/busca-relevancia'

describe('classificarTermo', () => {
  it.each([
    ['10.0.0.1', 'ip'],
    [' 192.168.1.254 ', 'ip'],
    ['.1', 'ip-parcial'],
    ['192.168.1', 'ip-parcial'],
    ['192.168.', 'ip-parcial'],
    ['4521', 'numero'],
    ['PC-FIN-01', 'texto'],
    ['João', 'texto'],
  ])('%s -> %s', (termo, tipo) => {
    expect(classificarTermo(termo).tipo).toBe(tipo)
  })

  it('normaliza caixa, acentos e espaços', () => {
    expect(classificarTermo('  Recepção   Térreo ').normalizado).toBe('recepcao terreo')
  })
})

describe('pontuarValor — IP', () => {
  it('IP completo casa só o exato, nunca .10/.100', () => {
    expect(pontuarValor('10.0.0.1', '10.0.0.1')).toBe(PONTUACAO.EXATO)
    expect(pontuarValor('10.0.0.10', '10.0.0.1')).toBe(PONTUACAO.NENHUM)
    expect(pontuarValor('10.0.0.100', '10.0.0.1')).toBe(PONTUACAO.NENHUM)
    expect(pontuarValor('110.0.0.1', '10.0.0.1')).toBe(PONTUACAO.NENHUM)
  })

  it('IP completo dentro de um campo com mais de um IP', () => {
    expect(pontuarValor('10.0.0.1 / 10.0.0.2', '10.0.0.1')).toBe(PONTUACAO.TOKEN_EXATO)
    expect(pontuarValor('10.0.0.2, 10.0.0.1', '10.0.0.1')).toBe(PONTUACAO.TOKEN_EXATO)
    expect(pontuarValor('10.0.0.2, 10.0.0.15', '10.0.0.1')).toBe(PONTUACAO.NENHUM)
  })

  it('.1 respeita o limite de octeto', () => {
    expect(pontuarValor('10.0.0.1', '.1')).toBe(PONTUACAO.SUFIXO)
    expect(pontuarValor('10.1.0.5', '.1')).toBe(PONTUACAO.LIMITE)
    expect(pontuarValor('10.0.0.10', '.1')).toBe(PONTUACAO.NENHUM)
    expect(pontuarValor('10.0.0.100', '.1')).toBe(PONTUACAO.NENHUM)
  })

  it('IP parcial casa por prefixo de octeto', () => {
    expect(pontuarValor('192.168.1.20', '192.168.1')).toBe(PONTUACAO.PREFIXO)
    expect(pontuarValor('192.168.10.20', '192.168.1')).toBe(PONTUACAO.NENHUM)
    expect(pontuarValor('10.192.168.1', '192.168.1')).toBe(PONTUACAO.SUFIXO)
  })
})

describe('pontuarValor — hostname, patrimônio e ramal', () => {
  it('hostname exato > prefixo > contém', () => {
    const exato = pontuarValor('PC-FIN-01', 'pc-fin-01')
    const prefixo = pontuarValor('PC-FIN-010', 'pc-fin-01')
    const contem = pontuarValor('NB-PC-FIN-011', 'pc-fin-01')
    expect(exato).toBe(PONTUACAO.EXATO)
    expect(prefixo).toBe(PONTUACAO.PREFIXO)
    expect(contem).toBe(PONTUACAO.CONTEM)
    expect(exato).toBeGreaterThan(prefixo)
    expect(prefixo).toBeGreaterThan(contem)
  })

  it('número exato vem antes de números que só começam/contêm o termo', () => {
    expect(pontuarValor('4521', '4521')).toBe(PONTUACAO.EXATO)
    expect(pontuarValor(4521, '4521')).toBe(PONTUACAO.EXATO)
    expect(pontuarValor('45210', '4521')).toBe(PONTUACAO.PREFIXO)
    expect(pontuarValor('PAT-4521', '4521')).toBe(PONTUACAO.TOKEN_EXATO)
    expect(pontuarValor('PAT4521A', '4521')).toBe(PONTUACAO.LIMITE)
    expect(pontuarValor('145210', '4521')).toBe(PONTUACAO.CONTEM)
  })

  it('valores vazios não pontuam', () => {
    expect(pontuarValor(null, 'x')).toBe(PONTUACAO.NENHUM)
    expect(pontuarValor(undefined, '10.0.0.1')).toBe(PONTUACAO.NENHUM)
    expect(pontuarValor('abc', '   ')).toBe(PONTUACAO.NENHUM)
  })
})

describe('pontuarCampos', () => {
  it('desempata pelo campo de maior prioridade', () => {
    const noPrimeiro = pontuarCampos(['dell', 'outro'], 'dell')
    const noSegundo = pontuarCampos(['outro', 'dell'], 'dell')
    expect(noPrimeiro).toBeGreaterThan(noSegundo)
  })

  it('match melhor num campo secundário vence match fraco no principal', () => {
    expect(pontuarCampos(['xpc-01x', 'pc-01'], 'pc-01')).toBeGreaterThan(pontuarCampos(['pc-01x', 'y'], 'pc-01'))
  })
})

type Maquina = { id: number; ip: string | null; host: string | null; setor?: string }
const campos = (m: Maquina) => [m.ip, m.host, m.setor]

describe('ordenarPorRelevancia', () => {
  const maquinas: Maquina[] = [
    { id: 1, ip: '10.0.0.100', host: 'PC-100' },
    { id: 2, ip: '10.0.0.10', host: 'PC-10' },
    { id: 3, ip: '10.0.0.1', host: 'PC-1' },
    { id: 4, ip: '10.0.0.15', host: 'PC-15' },
  ]

  it('IP completo devolve só o IP exato', () => {
    const res = ordenarPorRelevancia(maquinas, '10.0.0.1', campos)
    expect(res.map(m => m.id)).toEqual([3])
  })

  it('.1 traz o terminado em .1 e descarta .10/.100/.15', () => {
    const res = ordenarPorRelevancia(maquinas, '.1', campos)
    expect(res.map(m => m.id)).toEqual([3])
  })

  it('hostname exato vem primeiro e parciais continuam na lista', () => {
    const res = ordenarPorRelevancia(maquinas, 'pc-1', campos)
    expect(res[0].id).toBe(3)
    expect(res.map(m => m.id).sort()).toEqual([1, 2, 3, 4])
  })

  it('termo de texto não descarta itens que casaram por campo fora da lista', () => {
    const itens: Maquina[] = [
      { id: 1, ip: null, host: 'SRV-01' },
      { id: 2, ip: null, host: 'financeiro' },
    ]
    const res = ordenarPorRelevancia(itens, 'financeiro', m => [m.ip])
    expect(res.map(m => m.id)).toEqual([1, 2])
  })

  it('empates preservam a ordem recebida (ordenação da tabela)', () => {
    const itens: Maquina[] = [
      { id: 1, ip: null, host: 'DELL-A', setor: 'x' },
      { id: 2, ip: null, host: 'DELL-B', setor: 'x' },
      { id: 3, ip: null, host: 'DELL-C', setor: 'x' },
    ]
    expect(ordenarPorRelevancia(itens, 'dell', campos).map(m => m.id)).toEqual([1, 2, 3])
  })

  it('número de ramal exato no topo', () => {
    const ramais = [{ n: '21000' }, { n: '1210' }, { n: '210' }, { n: '2100' }]
    const res = ordenarPorRelevancia(ramais, '210', r => [r.n])
    expect(res.map(r => r.n)).toEqual(['210', '21000', '2100', '1210'])
  })
})

describe('paginarPorRelevancia', () => {
  it('coloca o exato na página 1 e conta só o que sobrou após o filtro de IP', async () => {
    const candidatos: Maquina[] = Array.from({ length: 30 }, (_, i) => ({
      id: i,
      ip: `10.0.0.${i === 29 ? 1 : 100 + i}`,
      host: null,
    }))
    const buscar = jest.fn(async () => candidatos)
    const [pagina, total] = await paginarPorRelevancia({
      termo: '10.0.0.1',
      page: 1,
      limit: 10,
      buscarCandidatos: buscar,
      campos,
    })
    expect(buscar).toHaveBeenCalled()
    expect(pagina.map(m => m.id)).toEqual([29])
    expect(total).toBe(1)
  })

  it('pagina o resultado ranqueado', async () => {
    const candidatos = ['b', 'ab', 'abc', 'a'].map((host, id) => ({ id, ip: null, host }))
    const [pagina2, total] = await paginarPorRelevancia({
      termo: 'a',
      page: 2,
      limit: 2,
      buscarCandidatos: async () => candidatos,
      campos,
    })
    expect(total).toBe(4)
    expect(pagina2.map(m => m.host)).toEqual(['abc', 'b'])
  })
})
