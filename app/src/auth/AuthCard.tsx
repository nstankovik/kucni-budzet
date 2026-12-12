import type { ReactNode } from 'react'

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-brand-50 to-slate-50 px-4">
      <div className="card w-full max-w-sm p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <img src="/icon.svg" alt="" className="h-10 w-10" />
          <span className="text-sm font-semibold uppercase tracking-wide text-brand-700">Kućni budžet</span>
        </div>
        <h1 className="mb-5 text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  )
}
