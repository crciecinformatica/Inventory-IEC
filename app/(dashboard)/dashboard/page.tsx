import { prisma } from "@/lib/prisma";
import { StatsCards } from "@/components/dashboard/stats-cards";
import { SectorOverview, type LocationOverviewScope, type SectorOverviewRow } from "@/components/dashboard/sector-overview";
import { UltimasAuditoriasCard } from "@/components/dashboard/last-audits";
import { ExportPdfButton } from "@/components/dashboard/export-pdf-button";
import { GlobalSearch } from '@/components/layout/global-search'
import { DashboardMobileSections } from "@/components/dashboard/dashboard-mobile-sections";

export const dynamic = "force-dynamic";

async function getDashboardData() {
 const colaboradores = await prisma.colaboradores.count({ where: { status: "Ativo" } });
 const maquinas = await prisma.maquinas.count();
 const notebooks = await prisma.notebooks.count();
 const aparelhos = await prisma.aparelhos.count();
 // Só impressoras ativas (status false = inativa; nulo conta como ativa, igual à tela de Impressoras).
 const impressoras = await prisma.impressoras.count({ where: { OR: [{ status: true }, { status: null }] } });
 const ramais = await prisma.ramais.count();
 const racks = await prisma.racks.count();

 // groupBy retorna um item por dispositivo único com ativo: true.
 // Mantemos as consultas sequenciais para não estourar o pooler do Supabase local.
 const maquinasAlocadasGroup = await prisma.alocacoes_maquinas.groupBy({
   by: ["maquina_id"],
   where: { ativo: true },
  });
 const notebooksAlocadosGroup = await prisma.alocacoes_notebooks.groupBy({
   by: ["notebook_id"],
   where: { ativo: true },
  });
 const notebooksEmprestados = await prisma.notebooks.findMany({
   where: { emprestado: true },
   select: { id: true },
  });
 const aparelhosAlocadosGroup = await prisma.alocacoes_aparelhos.groupBy({
   by: ["aparelho_id"],
   where: { ativo: true },
  });
 const ramaisAlocadosGroup = await prisma.alocacoes_ramais.groupBy({
   by: ["ramal_id"],
   where: { ativo: true },
  });

 // Setor inativo não entra nas análises (desativar já tira todos os itens dele).
 const setores = await prisma.setores.findMany({
   where: { ativo: true },
   orderBy: { nome: "asc" },
   include: {
    _count: {
     select: {
      colaboradores: true,
      maquinas: true,
      notebooks: true,
      aparelhos: true,
      impressoras: true,
      ramais: true,
      racks: true,
     },
    },
   },
  });
 const localidades = await prisma.localidades.findMany({
   orderBy: { nome: "asc" },
   include: {
    _count: {
     select: {
      colaboradores: true,
      maquinas: true,
      notebooks: true,
      aparelhos: true,
      impressoras: true,
      ramais: true,
      racks: true,
     },
    },
   },
  });

 const maquinasKpi = await prisma.maquinas.findMany({
  select: {
   setor_id: true,
   localidade_id: true,
  },
 });
 const notebooksKpi = await prisma.notebooks.findMany({
 select: {
   setor_id: true,
   localidade_id: true,
   emprestado: true,
   emprestado_setor_id: true,
   emprestado_colaborador: { select: { setor_id: true } },
   alocacoes: {
    where: { ativo: true },
    select: {
     id: true,
     colaborador: { select: { setor_id: true } },
    },
    take: 1,
   },
  },
 });
 const aparelhosKpi = await prisma.aparelhos.findMany({
  select: {
   setor_id: true,
   localidade_id: true,
  },
 });
 const ramaisKpi = await prisma.ramais.findMany({
  select: {
   setor_id: true,
   localidade_id: true,
  },
 });
 const colaboradoresKpi = await prisma.colaboradores.findMany({
  where: { status: "Ativo" },
  select: { setor_id: true, localidade_id: true },
 });
 const impressorasKpi = await prisma.impressoras.findMany({
  select: { setor_id: true, localidade_id: true },
 });
 const racksKpi = await prisma.racks.findMany({
  select: { setor_id: true, localidade_id: true },
 });

 function getNotebookSectorId(item: (typeof notebooksKpi)[number]) {
  return item.emprestado_colaborador?.setor_id
   ?? item.emprestado_setor_id
   ?? item.alocacoes[0]?.colaborador?.setor_id
   ?? item.setor_id
 }

 const notebookUnavailableIds = new Set([
  ...notebooksAlocadosGroup.map(item => item.notebook_id).filter(Boolean),
  ...notebooksEmprestados.map(item => item.id),
 ]);

 const notebooksPorSetor = new Map<string, number>()
 for (const notebook of notebooksKpi) {
  const setorId = getNotebookSectorId(notebook)
  if (!setorId) continue
  notebooksPorSetor.set(setorId, (notebooksPorSetor.get(setorId) ?? 0) + 1)
 }

 const setoresOverview: SectorOverviewRow[] = setores.map(setor => ({
  id: setor.id,
  nome: setor.nome,
  descricao: setor.descricao,
  ativo: setor.ativo,
  created_at: setor.created_at?.toISOString() ?? null,
  counts: {
   colaboradores: countByScope(colaboradoresKpi, setor.id),
   maquinas: setor._count.maquinas,
   notebooks: notebooksPorSetor.get(setor.id) ?? 0,
   aparelhos: setor._count.aparelhos,
   impressoras: setor._count.impressoras,
   ramais: setor._count.ramais,
   racks: setor._count.racks,
  },
 }));
 function countByScope<T extends { setor_id: string | null; localidade_id: string | null }>(
  items: T[],
  setorId: string,
  localidadeId?: string
 ) {
  return items.filter(item =>
   item.setor_id === setorId &&
   (!localidadeId || item.localidade_id === localidadeId)
  ).length
 }

 function buildSetorRow(setor: (typeof setores)[number], localidadeId?: string): SectorOverviewRow {
  return {
   id: setor.id,
   nome: setor.nome,
   descricao: setor.descricao,
   ativo: setor.ativo,
   created_at: setor.created_at?.toISOString() ?? null,
   counts: {
    colaboradores: countByScope(colaboradoresKpi, setor.id, localidadeId),
    maquinas: localidadeId ? countByScope(maquinasKpi, setor.id, localidadeId) : setor._count.maquinas,
    notebooks: localidadeId ? countByScope(notebooksKpi.map(item => ({ ...item, setor_id: getNotebookSectorId(item) })), setor.id, localidadeId) : notebooksPorSetor.get(setor.id) ?? 0,
    aparelhos: localidadeId ? countByScope(aparelhosKpi, setor.id, localidadeId) : setor._count.aparelhos,
    impressoras: localidadeId ? countByScope(impressorasKpi, setor.id, localidadeId) : setor._count.impressoras,
    ramais: localidadeId ? countByScope(ramaisKpi, setor.id, localidadeId) : setor._count.ramais,
    racks: localidadeId ? countByScope(racksKpi, setor.id, localidadeId) : setor._count.racks,
   },
  }
 }

 const locationScopes: LocationOverviewScope[] = localidades.map(localidade => {
  const scopedSetores = setores
   .map(setor => buildSetorRow(setor, localidade.id))
   .filter(setor => Object.values(setor.counts).some(count => count > 0))
  return {
   id: localidade.id,
   nome: localidade.nome,
   counts: {
    colaboradores: colaboradoresKpi.filter(colaborador => colaborador.localidade_id === localidade.id).length,
    maquinas: localidade._count.maquinas,
    notebooks: localidade._count.notebooks,
    aparelhos: localidade._count.aparelhos,
    impressoras: localidade._count.impressoras,
    ramais: localidade._count.ramais,
    racks: localidade._count.racks,
   },
   setores: scopedSetores,
  }
 });

 return {
  stats: {
   colaboradores,
   maquinas,
   notebooks,
   aparelhos,
   impressoras,
   ramais,
   racks,
   maquinasAlocadas: maquinasAlocadasGroup.length,
   notebooksAlocados: notebookUnavailableIds.size,
   aparelhosAlocados: aparelhosAlocadosGroup.length,
   ramaisAlocados: ramaisAlocadosGroup.length,
  },
  setoresOverview,
  locationScopes,
 };
}

export default async function DashboardPage() {
 const { stats, setoresOverview, locationScopes } = await getDashboardData();

 return (
  <div className="mx-auto max-w-7xl p-4 md:p-6">
   {/* Header */}
   <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center">
  {/* Título — lado esquerdo */}
  <div className="min-w-0 shrink-0">
    <h1 className="text-xl font-bold text-slate-900 dark:text-white">
      Dashboard
    </h1>
    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
      Visão geral do inventário de TI
    </p>
  </div>

  <div className="flex w-full min-w-0 flex-col gap-3 sm:flex-row sm:items-center lg:flex-1">
    <GlobalSearch className="w-full min-w-0 sm:flex-1" />
    <ExportPdfButton />
  </div>
</div>

   <DashboardMobileSections
     overview={<SectorOverview setores={setoresOverview} locationScopes={locationScopes} />}
     ativos={<StatsCards stats={stats} />}
     auditoria={<UltimasAuditoriasCard />}
   />
  </div>
 );
}
