import { cn } from '@/lib/utils'

// Esqueletos de carregamento com a MESMA estrutura das telas reais (mesmos
// containers, grades e espaçamentos), para a página não "trocar de forma"
// quando os dados chegam.

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-800/80', className)} />
}

const card = 'rounded-xl border border-slate-100 bg-white dark:border-slate-800 dark:bg-slate-900'
const innerBox = 'rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40'

function PageHeader({ dashboard = false }: { dashboard?: boolean }) {
  return (
    <div className={cn('flex flex-col gap-4 lg:flex-row', dashboard ? 'mb-5 lg:items-center' : 'mb-4 lg:items-start lg:justify-between')}>
      <div className="min-w-0 shrink-0 space-y-1.5">
        <SkeletonBlock className="h-6 w-36" />
        <SkeletonBlock className="h-3 w-48" />
      </div>
      <div className={cn('flex w-full min-w-0 flex-col gap-3 sm:flex-row sm:items-center', dashboard ? 'lg:flex-1' : 'lg:w-auto lg:min-w-[min(640px,52vw)]')}>
        <SkeletonBlock className="h-[38px] w-full rounded-lg sm:flex-1" />
        <SkeletonBlock className="h-9 w-36 shrink-0 rounded-lg" />
      </div>
    </div>
  )
}

/** Rosca + lista de setores, como em "Ocupação por setor" / "Setores". */
function DonutAndList({ items = 9 }: { items?: number }) {
  return (
    <div className="mt-3 grid items-center gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
      <div className="mx-auto flex h-[180px] w-[180px] items-center justify-center">
        <div className="h-full w-full animate-pulse rounded-full border-[22px] border-slate-200/80 dark:border-slate-800/80" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: items }).map((_, index) => (
          <div key={index} className="rounded-lg border border-slate-100 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-3 w-8" />
            </div>
            <SkeletonBlock className="mt-2 h-2.5 w-32" />
            <SkeletonBlock className="mt-3 h-1.5 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Corpo do overview dos dispositivos (linha de métricas + setores). */
export function OverviewSkeletonBody({ metrics = 6 }: { metrics?: number }) {
  return (
    <div className="space-y-4" aria-label="Carregando overview">
      <div className={cn('grid grid-cols-2 gap-2', metrics >= 6 ? 'md:grid-cols-3 xl:grid-cols-6' : 'md:grid-cols-5')}>
        {Array.from({ length: metrics }).map((_, index) => (
          <div key={index} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-3.5 w-3.5 rounded-full" />
              <SkeletonBlock className="h-2.5 w-16" />
            </div>
            <SkeletonBlock className="mt-2 h-5 w-10" />
          </div>
        ))}
      </div>
      <div className={innerBox}>
        <SkeletonBlock className="h-3 w-32" />
        <DonutAndList />
      </div>
    </div>
  )
}

function TableSkeleton({ rows = 8, withFilters = true }: { rows?: number; withFilters?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {withFilters && (
        <div className="flex flex-wrap items-center gap-2">
          <SkeletonBlock className="h-9 w-64 max-w-full rounded-lg" />
          <SkeletonBlock className="h-9 w-40 rounded-lg" />
          <SkeletonBlock className="h-9 w-40 rounded-lg" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
          <SkeletonBlock className="h-9 w-28 rounded-lg" />
        </div>
      )}
      <div className={cn(card, 'overflow-hidden')}>
        <div className="grid grid-cols-5 gap-4 border-b border-slate-100 bg-slate-50/60 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/30">
          {Array.from({ length: 5 }).map((_, index) => <SkeletonBlock key={index} className="h-3 w-20" />)}
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {Array.from({ length: rows }).map((_, index) => (
            <div key={index} className="grid grid-cols-5 items-center gap-4 px-4 py-3.5">
              <div className="space-y-1.5">
                <SkeletonBlock className="h-3.5 w-28" />
                <SkeletonBlock className="h-2.5 w-20" />
              </div>
              <SkeletonBlock className="h-3.5 w-16" />
              <SkeletonBlock className="h-3.5 w-24" />
              <SkeletonBlock className="h-5 w-16 rounded-full" />
              <SkeletonBlock className="h-3.5 w-28" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-7xl p-4 md:p-6" aria-busy>
      <PageHeader dashboard />
      <div className="space-y-6">
        {/* Resumo geral: 4 cards com barra + 3 contadores (7 numa linha em xl) */}
        <div className="grid grid-cols-12 gap-2 sm:gap-3 xl:grid-cols-7">
          {Array.from({ length: 7 }).map((_, index) => {
            const progress = index < 4
            return (
              <div
                key={index}
                className={cn(
                  card,
                  'border-l-2 border-l-slate-300 dark:border-l-slate-700',
                  progress ? 'col-span-6 flex flex-col justify-between px-3 py-2.5 sm:col-span-3 xl:col-span-1 xl:p-4' : 'col-span-4 px-3 py-2.5 sm:p-3 xl:col-span-1 xl:p-4',
                )}
              >
                <div className={cn(progress ? 'flex items-center gap-2.5 xl:block' : 'sm:flex sm:items-center sm:gap-2.5 xl:block')}>
                  <SkeletonBlock className={cn('h-8 w-8 shrink-0 rounded-lg', progress ? 'xl:mb-3' : 'mb-2 sm:mb-0 xl:mb-3')} />
                  <div className="min-w-0 space-y-1.5">
                    <SkeletonBlock className="h-5 w-10 xl:h-6" />
                    <SkeletonBlock className="h-2.5 w-16" />
                  </div>
                </div>
                {progress && (
                  <div className="mt-2 space-y-1 xl:mt-3">
                    <SkeletonBlock className="h-1.5 w-full rounded-full" />
                    <div className="flex justify-between">
                      <SkeletonBlock className="h-2.5 w-12" />
                      <SkeletonBlock className="h-2.5 w-8" />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Overview por setores */}
        <div className={cn(card, 'p-4')}>
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-2.5 w-24" />
              <SkeletonBlock className="h-5 w-20" />
            </div>
            <SkeletonBlock className="h-8 w-8 rounded-lg" />
          </div>
          <SkeletonBlock className="mt-4 h-8 w-full rounded-lg" />
          <div className={cn(innerBox, 'mt-4')}>
            <SkeletonBlock className="h-3 w-40" />
            <DonutAndList items={12} />
          </div>
        </div>

        {/* Últimas auditorias */}
        <div className={cn(card, 'overflow-hidden')}>
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="h-3 w-20" />
          </div>
          <div className="divide-y divide-slate-50 dark:divide-slate-800/60">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 px-5 py-3">
                <SkeletonBlock className="h-2 w-2 shrink-0 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <SkeletonBlock className="h-3 w-32" />
                  <SkeletonBlock className="h-2.5 w-2/3" />
                </div>
                <div className="space-y-1.5">
                  <SkeletonBlock className="h-2.5 w-24" />
                  <SkeletonBlock className="ml-auto h-2.5 w-16" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function InventorySkeleton({ withOverview = true }: { withOverview?: boolean }) {
  return (
    <div className="mx-auto max-w-screen-2xl p-4 pb-28 md:p-6 md:pb-28 lg:pb-6" aria-busy>
      <PageHeader />
      {withOverview && (
        <section className={cn(card, 'mb-5 hidden p-4 lg:block')}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-2.5 w-24" />
              <SkeletonBlock className="h-5 w-28" />
            </div>
            <SkeletonBlock className="h-8 w-24 rounded-lg" />
          </div>
          <OverviewSkeletonBody />
        </section>
      )}
      <TableSkeleton />
    </div>
  )
}

export function GenericSkeleton() {
  return (
    <div className="mx-auto max-w-screen-2xl p-4 md:p-6" aria-busy>
      <PageHeader />
      <TableSkeleton withFilters={false} />
    </div>
  )
}
