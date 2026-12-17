/** Valor do filtro de unidade quando a pessoa escolhe "Sem localidade". */
export const SEM_LOCALIDADE = '__sem_localidade__'

/** O filtro de unidade guarda várias unidades separadas por vírgula. */
export function localidadeCombina(localidadeId: string | null | undefined, valor: string | null | undefined) {
  const escolhidas = (valor ?? '').split(',').map(v => v.trim()).filter(Boolean)
  if (escolhidas.length === 0) return true
  return escolhidas.some(id => (id === SEM_LOCALIDADE ? !localidadeId : localidadeId === id))
}
