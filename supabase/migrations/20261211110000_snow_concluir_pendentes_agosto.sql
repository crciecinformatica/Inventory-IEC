-- Conclui os itens SNOW que já foram atendidos mas ficaram "assumido" no
-- inventário (a conclusão do Planner não chegou a ser computada), e por isso
-- mantinham o contador do menu Snow em 2:
--   * 2026-08-10 - [PSG] Ativos descobertos que não são inventariados (2 itens)
--   * 2026-08-11 - [PSG] Computadores a serem arquivados (1 item)
-- Mesmo efeito de markSnowItemCompleted. Idempotente: só altera o que ainda
-- não está concluído.
UPDATE public.solicitacoes_snow_itens
SET planner_status = 'concluido',
    concluido_em = COALESCE(concluido_em, now()),
    conclusao_observacao = COALESCE(conclusao_observacao, 'Concluído manualmente: atendido, mas a conclusão não foi computada no inventário'),
    planner_atualizado_em = now()
WHERE id IN (
    '4044b88e-50e9-4e53-9821-6ed72a020e7c',
    '86375749-e96d-443f-8e9c-914e45c1e983',
    '426d3f8a-6f8e-4e9e-8cf7-6c6b9bc5a493'
  )
  AND planner_status IS DISTINCT FROM 'concluido';
