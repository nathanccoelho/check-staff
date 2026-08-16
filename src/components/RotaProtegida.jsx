import { Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useOrganizacao } from '../context/OrganizacaoContext'
import { useColaborador } from '../context/ColaboradorContext'

export default function RotaProtegida({ apenasAdmin = false, children }) {
  const { orgSlug } = useParams()
  const { session, carregando: carregandoAuth } = useAuth()
  const { organizacao, carregando: carregandoOrg, naoEncontrada } = useOrganizacao()
  const { colaborador, isAdmin, carregando: carregandoColaborador, temCadastroNestaOrg } = useColaborador()

  if (carregandoAuth || carregandoOrg || carregandoColaborador) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-grafite-950 text-grafite-200">
        Carregando...
      </div>
    )
  }

  if (naoEncontrada) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-grafite-950 text-grafite-200 px-4 text-center">
        Organização não encontrada. Confira o link com quem te passou o acesso.
      </div>
    )
  }

  if (!session) return <Navigate to={`/${orgSlug}/login`} replace />

  // Logado, mas ainda sem perfil de colaborador nesta organização específica
  if (!temCadastroNestaOrg) return <Navigate to={`/${orgSlug}/cadastro`} replace />

  if (apenasAdmin && !isAdmin) return <Navigate to={`/${orgSlug}`} replace />

  return children
}
