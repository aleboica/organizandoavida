import type { ReactNode } from 'react'

export function EmptyState({
  icon,
  message,
  action,
}: {
  icon?: ReactNode
  message: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-lg border border-[#E7E2DA] bg-white p-8 text-center flex flex-col items-center gap-2">
      {icon && <div className="text-stone-400">{icon}</div>}
      <p className="text-sm text-stone-500">{message}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
