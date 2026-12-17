import { Contrast, Type } from 'lucide-react'
import { useAccessibility } from '../contexts/AccessibilityContext'

export function AccessibilityBar() {
  const { fontLarge, highContrast, toggleFontLarge, toggleHighContrast } = useAccessibility()

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggleFontLarge}
        aria-pressed={fontLarge}
        className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
          fontLarge
            ? 'border-zinc-900 bg-zinc-900 text-white'
            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
        }`}
        title="Alternar Fonte Ampliada"
      >
        <Type className="h-3.5 w-3.5" strokeWidth={1.75} />
        <span>Fonte A+</span>
      </button>
      <button
        type="button"
        onClick={toggleHighContrast}
        aria-pressed={highContrast}
        className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors duration-150 cursor-pointer ${
          highContrast
            ? 'border-zinc-900 bg-zinc-900 text-white'
            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
        }`}
        title="Alternar Alto Contraste"
      >
        <Contrast className="h-3.5 w-3.5" strokeWidth={1.75} />
        <span>Contraste</span>
      </button>
    </div>
  )
}
