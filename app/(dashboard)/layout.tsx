import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { Sidebar } from '@/components/layout/sidebar'
import { InspectContextReturn } from '@/components/layout/inspect-context-return'
import { TituloEmTextosCortados } from '@/components/layout/titulo-em-textos-cortados'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')

  return (
    <div className="flex h-screen overflow-hidden bg-slate-950">
      <Sidebar />
      {/* pt-14 on mobile to offset fixed top bar; 0 on desktop (sidebar is in flow) */}
      <main className="flex-1 overflow-y-auto min-w-0 pt-14 lg:pt-0">
        {children}
      </main>
      <InspectContextReturn />
      <TituloEmTextosCortados />
    </div>
  )
}
