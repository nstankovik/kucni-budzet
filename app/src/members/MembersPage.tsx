import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { must, useAsync } from '../lib/useAsync'
import { SelectField } from '../layout/Field'
import { HistoryPanel } from '../history/HistoryPanel'

type Profile = { id: string; full_name: string; role: 'admin' | 'member' }

function MemberRow({ p }: { p: Profile }) {
  const [role, setRole] = useState(p.role)
  const [status, setStatus] = useState<string | null>(null)
  const [history, setHistory] = useState(false)
  async function save() {
    const { error, count } = await supabase.from('profiles').update({ role }, { count: 'exact' }).eq('id', p.id)
    setStatus(error ? error.message : count === 0 ? 'Nije sačuvano' : 'Sačuvano')
  }
  return (
    <li className="p-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="font-medium">{p.full_name || 'Bez imena'}</p>
        <div className="flex items-end gap-2">
          <SelectField label="Uloga" value={role} onChange={(e) => { setRole(e.target.value as Profile['role']); setStatus(null) }}>
            <option value="admin">Administrator</option>
            <option value="member">Član</option>
          </SelectField>
          <button type="button" className="btn-primary" onClick={save}>Sačuvaj</button>
          <button type="button" className="btn-ghost" onClick={() => setHistory((h) => !h)}>Istorija</button>
          {status && <span className="text-xs text-slate-600">{status}</span>}
        </div>
      </div>
      {history && <HistoryPanel table="profiles" rowId={p.id} onClose={() => setHistory(false)} />}
    </li>
  )
}

export function MembersPage() {
  const list = useAsync(async () => must(await supabase.from('profiles').select('id, full_name, role').order('full_name')) as Profile[], [])
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">Nove naloge pravite u Supabase-u (Authentication → Add user); ovde se dodeljuje uloga.</p>
      <ul className="card divide-y divide-slate-100" aria-label="Članovi">
        {list.data?.map((p) => <MemberRow key={p.id} p={p} />)}
      </ul>
    </div>
  )
}
