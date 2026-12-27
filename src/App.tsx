import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AccessibilityProvider } from './contexts/AccessibilityContext'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { FamilyProvider } from './contexts/FamilyContext'
import { FamilyShareProvider } from './contexts/FamilyShareContext'
import { AppShell } from './components/AppShell'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { AgendaPage } from './pages/AgendaPage'
import { AtividadeFisicaPage } from './pages/AtividadeFisicaPage'
import { FinanceiroPage } from './pages/FinanceiroPage'
import { SaudePage } from './pages/SaudePage'
import { DocumentosPage } from './pages/DocumentosPage'
import { AssistentePage } from './pages/AssistentePage'
import { ModoSimplificadoPage } from './pages/ModoSimplificadoPage'
import { LandingPage } from './pages/LandingPage'

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600">
        Carregando...
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace />
  }
  return (
    <FamilyProvider>
      <FamilyShareProvider>
        <AppShell>{children}</AppShell>
      </FamilyShareProvider>
    </FamilyProvider>
  )
}

export function App() {
  return (
    <AccessibilityProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/apresentacao" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/cadastro" element={<RegisterPage />} />
            <Route
              path="/agenda"
              element={
                <ProtectedRoute>
                  <AgendaPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/financeiro"
              element={
                <ProtectedRoute>
                  <FinanceiroPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/atividade-fisica"
              element={
                <ProtectedRoute>
                  <AtividadeFisicaPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/saude"
              element={
                <ProtectedRoute>
                  <SaudePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/documentos"
              element={
                <ProtectedRoute>
                  <DocumentosPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/assistente"
              element={
                <ProtectedRoute>
                  <AssistentePage />
                </ProtectedRoute>
              }
            />
            <Route path="/simples" element={<ModoSimplificadoPage />} />
            <Route path="*" element={<Navigate to="/agenda" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </AccessibilityProvider>
  )
}

export default App
