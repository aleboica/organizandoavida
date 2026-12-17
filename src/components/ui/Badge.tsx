import type { ReactNode } from 'react'

export function Badge({
  children,
  variant = 'neutral',
  className = '',
}: {
  children: ReactNode
  variant?: 'neutral' | 'success' | 'warning' | 'danger'
  className?: string
}) {
  const styles = {
    neutral: 'bg-stone-100 text-stone-700 border-stone-200',
    success: 'bg-[#EAF2EE] text-[#1E3A2F] border-[#CBE0D5]',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-rose-50 text-rose-800 border-rose-200',
  }
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-medium border ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  )
}
