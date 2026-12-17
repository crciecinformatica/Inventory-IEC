-- Setores entram na lixeira (exclusão lógica), como o restante do inventário.
-- Excluir um setor pela interface primeiro desvincula tudo o que estava nele
-- (itens ficam sem setor; nenhum item é excluído) e depois grava excluido_em.
-- excluido_snapshot guarda o que foi desvinculado e o nome original (o nome é
-- liberado na exclusão), para a restauração religar o que ainda estiver sem setor.
ALTER TABLE public.setores
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;

CREATE INDEX IF NOT EXISTS idx_setores_excluido_em ON public.setores (excluido_em);
