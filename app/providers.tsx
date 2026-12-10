'use client'

import { SessionProvider } from 'next-auth/react'
import { MotionConfig } from 'motion/react'
import { SWRConfig } from 'swr'
import { swrConfig } from '@/hooks/use-api-list'
import { ApiRequestToasts } from '@/components/system/api-request-toasts'
import { ClickGuard } from '@/components/system/click-guard'
import { SolicitacaoConfirmProvider } from '@/components/solicitacoes-inventario/solicitacao-confirm-provider'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      {/* reducedMotion="user": quem ativou "reduzir movimento" no sistema não vê transições. */}
      <MotionConfig reducedMotion="user">
        {/* Cache das listagens (hooks/use-api-list): revisitar uma tela mostra os dados na hora. */}
        <SWRConfig value={swrConfig}>
          <SolicitacaoConfirmProvider>
            <ApiRequestToasts />
            <ClickGuard />
            {children}
          </SolicitacaoConfirmProvider>
        </SWRConfig>
      </MotionConfig>
    </SessionProvider>
  )
}
