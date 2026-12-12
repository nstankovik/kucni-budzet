import { PageHeader } from '../layout/PageHeader'

export function Placeholder({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="card p-6 text-sm text-slate-500">Ova stranica se pravi u sledećem koraku.</div>
    </>
  )
}
