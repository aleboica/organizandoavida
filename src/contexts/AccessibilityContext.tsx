import React, { createContext, useContext, useEffect, useState } from 'react'

interface AccessibilityContextType {
  fontLarge: boolean
  highContrast: boolean
  toggleFontLarge: () => void
  toggleHighContrast: () => void
}

const AccessibilityContext = createContext<AccessibilityContextType | undefined>(undefined)

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [fontLarge, setFontLarge] = useState<boolean>(() => {
    return localStorage.getItem('hub_familiar_font_large') === 'true'
  })
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    return localStorage.getItem('hub_familiar_high_contrast') === 'true'
  })

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('font-large', fontLarge)
    localStorage.setItem('hub_familiar_font_large', String(fontLarge))
  }, [fontLarge])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('high-contrast', highContrast)
    localStorage.setItem('hub_familiar_high_contrast', String(highContrast))
  }, [highContrast])

  return (
    <AccessibilityContext.Provider
      value={{
        fontLarge,
        highContrast,
        toggleFontLarge: () => setFontLarge((prev) => !prev),
        toggleHighContrast: () => setHighContrast((prev) => !prev),
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  )
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext)
  if (!ctx) {
    throw new Error('useAccessibility deve ser usado dentro de AccessibilityProvider')
  }
  return ctx
}
