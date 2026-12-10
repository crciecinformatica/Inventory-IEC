-- Exclusão lógica (lixeira) do inventário.
-- Excluir pela interface não apaga mais a linha: grava quando (excluido_em) e
-- quem (excluido_por). Registros com excluido_em preenchido somem de todas as
-- telas e APIs (filtro em lib/prisma.ts), mas continuam no banco: o histórico
-- de alocações/movimentações segue apontando para eles e dá para restaurar
-- (POST /api/admin/lixeira). excluido_snapshot guarda o que a exclusão desfez
-- (alocações encerradas, empréstimos) para a restauração refazer tudo.
ALTER TABLE public.colaboradores
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;

ALTER TABLE public.maquinas
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;

ALTER TABLE public.notebooks
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;

ALTER TABLE public.aparelhos
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;

ALTER TABLE public.ramais
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;

ALTER TABLE public.impressoras
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;

ALTER TABLE public.racks
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;

ALTER TABLE public.monitores
  ADD COLUMN IF NOT EXISTS excluido_em timestamptz,
  ADD COLUMN IF NOT EXISTS excluido_por text,
  ADD COLUMN IF NOT EXISTS excluido_snapshot jsonb;
