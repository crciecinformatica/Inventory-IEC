// Nome de coluna do banco (snake_case, sem acento) -> rótulo legível em português.
// Compartilhado pela tela de auditoria e pelas descrições do histórico.

const PALAVRAS: Record<string, string> = {
  id: 'ID', ip: 'IP', cpu: 'CPU', ram: 'RAM', url: 'URL',
  endereco: 'endereço', patrimonio: 'patrimônio', memoria: 'memória',
  localizacao: 'localização', revisao: 'revisão', ultima: 'última', ultimo: 'último',
  tecnico: 'técnico', alocacao: 'alocação', alocacoes: 'alocações', operacao: 'operação',
  solicitacao: 'solicitação', solicitacoes: 'solicitações', aplicacao: 'aplicação',
  observacao: 'observação', observacoes: 'observações', descricao: 'descrição',
  numero: 'número', serie: 'série', conclusao: 'conclusão', funcao: 'função',
  usuario: 'usuário', modulo: 'módulo', previsao: 'previsão', devolucao: 'devolução',
  emprestimo: 'empréstimo', situacao: 'situação', area: 'área', codigo: 'código',
}

const ROTULOS_FIXOS: Record<string, string> = {
  nome_host: 'Hostname',
  endereco_ip: 'Endereço IP',
  codigo_pessoa: 'Código de pessoa',
  numero_ramal: 'Ramal',
  nome_switch: 'Switch',
  senha_acesso: 'Senha de acesso',
  numero_patrimonio: 'Patrimônio',
  numero_serie: 'Número de série',
  tipo_uso: 'Tipo de uso',
}

export function rotuloCampo(campo: string) {
  if (ROTULOS_FIXOS[campo]) return ROTULOS_FIXOS[campo]
  const texto = campo
    .split('_')
    .filter(Boolean)
    .map(palavra => PALAVRAS[palavra.toLowerCase()] ?? palavra.toLowerCase())
    .join(' ')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}
