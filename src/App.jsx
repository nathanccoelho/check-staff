import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { OrganizacaoProvider } from './context/OrganizacaoContext'
import { ColaboradorProvider, useColaborador } from './context/ColaboradorContext'
import { useSuperAdmin } from './hooks/useSuperAdmin'
import RotaProtegida from './components/RotaProtegida'
import Layout from './components/Layout'

import Login from './pages/Login'
import Cadastro from './pages/Cadastro'
import EsqueciSenha from './pages/EsqueciSenha'
import Eventos from './pages/Eventos'
import MeusEventos from './pages/MeusEventos'
import Admin from './pages/Admin'
import Perfil from './pages/Perfil'
import Credenciamento from './pages/Credenciamento'
import Facial from './pages/Facial'
import SuperAdminLogin from './pages/SuperAdminLogin'
import SuperAdmin from './pages/SuperAdmin'

// Envolve as rotas de uma organização com os contextos de organização e colaborador
function OrgProviders({ children }) {
  return (
    <OrganizacaoProvider>
      <ColaboradorProvider>{children}</ColaboradorProvider>
    </OrganizacaoProvider>
  )
}

// Perfil "facial" (modo totem) pula direto para a câmera, sem menu.
function AreaLogada({ children }) {
  const { isFacial } = useColaborador()

  if (isFacial) {
    return (
      <div className="min-h-screen bg-grafite-950 px-4 py-8">
        <div className="max-w-md mx-auto">
          <Facial />
        </div>
      </div>
    )
  }

  return <Layout>{children}</Layout>
}

function RotaSuperAdmin({ children }) {
  const { session, carregando: carregandoAuth } = useAuth()
  const { souSuperAdmin, carregando: carregandoSA } = useSuperAdmin()

  if (carregandoAuth || carregandoSA) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-grafite-950 text-grafite-200">
        Carregando...
      </div>
    )
  }

  if (!session) return <Navigate to="/super-admin/login" replace />
  if (!souSuperAdmin) return <Navigate to="/super-admin/login" replace />

  return children
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/super-admin" replace />} />

          {/* Painel global do super admin */}
          <Route path="/super-admin/login" element={<SuperAdminLogin />} />
          <Route
            path="/super-admin"
            element={
              <RotaSuperAdmin>
                <SuperAdmin />
              </RotaSuperAdmin>
            }
          />

          {/* Área de cada organização */}
          <Route
            path="/:orgSlug/login"
            element={
              <OrgProviders>
                <Login />
              </OrgProviders>
            }
          />
          <Route
            path="/:orgSlug/cadastro"
            element={
              <OrgProviders>
                <Cadastro />
              </OrgProviders>
            }
          />
          <Route
            path="/:orgSlug/esqueci-senha"
            element={
              <OrgProviders>
                <EsqueciSenha />
              </OrgProviders>
            }
          />
          <Route
            path="/:orgSlug"
            element={
              <OrgProviders>
                <RotaProtegida>
                  <AreaLogada><Eventos /></AreaLogada>
                </RotaProtegida>
              </OrgProviders>
            }
          />
          <Route
            path="/:orgSlug/meus-eventos"
            element={
              <OrgProviders>
                <RotaProtegida>
                  <AreaLogada><MeusEventos /></AreaLogada>
                </RotaProtegida>
              </OrgProviders>
            }
          />
          <Route
            path="/:orgSlug/perfil"
            element={
              <OrgProviders>
                <RotaProtegida>
                  <AreaLogada><Perfil /></AreaLogada>
                </RotaProtegida>
              </OrgProviders>
            }
          />
          <Route
            path="/:orgSlug/admin"
            element={
              <OrgProviders>
                <RotaProtegida apenasAdmin>
                  <AreaLogada><Admin /></AreaLogada>
                </RotaProtegida>
              </OrgProviders>
            }
          />
          <Route
            path="/:orgSlug/admin/credenciamento/:eventoId"
            element={
              <OrgProviders>
                <RotaProtegida apenasAdmin>
                  <AreaLogada><Credenciamento /></AreaLogada>
                </RotaProtegida>
              </OrgProviders>
            }
          />
          <Route
            path="/:orgSlug/admin/facial/:eventoId"
            element={
              <OrgProviders>
                <RotaProtegida apenasAdmin>
                  <AreaLogada><Facial /></AreaLogada>
                </RotaProtegida>
              </OrgProviders>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App