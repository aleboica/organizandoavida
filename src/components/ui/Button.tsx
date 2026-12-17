import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  children: ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const variants = {
    primary: 'bg-[#1E3A2F] text-white hover:bg-[#162B23] border border-transparent',
    secondary: 'bg-white text-[#1C1917] border border-[#E7E2DA] hover:bg-stone-50',
    ghost: 'bg-transparent text-stone-600 hover:bg-stone-100 hover:text-[#1C1917] border border-transparent',
    danger: 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100',
  }
  const sizes = {
    sm: 'h-8 px-2.5 text-xs',
    md: 'h-9 px-3.5 text-xs',
    lg: 'h-10 px-4 text-sm',
  }
  return (
    <button
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors duration-150 disabled:opacity-50 cursor-pointer ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
