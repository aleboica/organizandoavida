import { HeartPulse } from 'lucide-react'

export function SaudePlaceholderPage() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
      <HeartPulse className="mx-auto h-10 w-10 text-rose-600 mb-3" />
      <h2 className="text-xl font-bold text-slate-900">Aba Saúde</h2>
      <p className="mt-1 text-sm text-slate-600">
        Consultas, controle de medicações e prontuário histórico serão implementados no Prompt 5.
      </p>
    </div>
  )
}
