-- Auditoria: quem pediu x quem aprovou.
-- Alterações aplicadas por aprovação de pedido passam a ser registradas em nome
-- de quem SOLICITOU (usuario_id/usuario_nome) e guardam quem APROVOU em
-- aprovado_por_id/aprovado_por_nome. A tela mostra "Solicitado por" e "Aprovado por".
ALTER TABLE public.audit_log
  ADD COLUMN IF NOT EXISTS aprovado_por_id uuid,
  ADD COLUMN IF NOT EXISTS aprovado_por_nome text;

-- Registros antigos de aprovação (APROVAR no pedido): eram assinados pelo revisor.
UPDATE public.audit_log a
SET aprovado_por_id = a.usuario_id,
    aprovado_por_nome = a.usuario_nome,
    usuario_id = s.solicitante_id,
    usuario_nome = COALESCE(s.solicitante_nome, a.usuario_nome)
FROM public.solicitacoes_inventario s
WHERE a.aprovado_por_nome IS NULL
  AND a.tabela = 'solicitacoes_inventario'
  AND a.acao = 'APROVAR'
  AND a.registro_id = s.id::text
  AND s.solicitante_id IS NOT NULL;

-- Alterações aplicadas pela aprovação (gravadas segundos antes do revisado_em,
-- na tabela do recurso e pelo revisor): passam para o nome do solicitante.
UPDATE public.audit_log a
SET aprovado_por_id = a.usuario_id,
    aprovado_por_nome = a.usuario_nome,
    usuario_id = s.solicitante_id,
    usuario_nome = COALESCE(s.solicitante_nome, a.usuario_nome)
FROM public.solicitacoes_inventario s
WHERE a.aprovado_por_nome IS NULL
  AND s.status = 'aprovada'
  AND s.solicitante_id IS NOT NULL
  AND s.revisado_em IS NOT NULL
  AND a.tabela = s.tipo_recurso
  AND a.acao <> 'APROVAR'
  AND a.usuario_id = s.revisor_id
  AND a.created_at BETWEEN s.revisado_em - interval '30 seconds' AND s.revisado_em
  AND (s.recurso_id IS NULL OR a.registro_id = s.recurso_id::text OR a.tabela LIKE 'alocacoes_%');

-- Descrições sem o travessão "—": justificativa vira ". Justificativa:",
-- valor vazio vira "vazio" e o separador vira " - ".
UPDATE public.audit_log
SET descricao = replace(
      replace(
        replace(descricao, ' — Justificativa:', '. Justificativa:'),
        '"—"', 'vazio'),
      ' — ', ' - ')
WHERE descricao LIKE '%—%';
