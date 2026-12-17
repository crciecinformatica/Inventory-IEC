/**
 * Aviso padrão das telas só para administradores (admin / dev).
 * `recurso` completa a frase: "...para visualizar {recurso}".
 */
export function AcessoRestrito({ recurso = 'esta página' }: { recurso?: string }) {
  return (
    <div
      role="alert"
      className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center"
    >
      <span aria-hidden="true" className="select-none text-6xl leading-none">😵</span>
      <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Acesso restrito</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Você precisa de direitos de administrador para visualizar {recurso}.
      </p>
    </div>
  )
}
