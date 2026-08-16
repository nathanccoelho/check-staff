import { NavLink, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useColaborador } from '../context/ColaboradorContext'
import { useOrganizacao } from '../context/OrganizacaoContext'

const linkClasse = ({ isActive }) =>
  `px-4 py-2 rounded-cracha text-sm font-semibold tracking-wide transition-colors ${
    isActive
      ? 'bg-ambar-500 text-grafite-950'
      : 'text-grafite-200 hover:bg-grafite-800'
  }`

export default function Layout({ children }) {
  const { orgSlug } = useParams()
  const { colaborador, isAdmin } = useColaborador()
  const { organizacao } = useOrganizacao()
  const { sair } = useAuth()
  const navigate = useNavigate()

  async function handleSair() {
    await sair()
    navigate(`/${orgSlug}/login`)
  }

  return (
    <div className="min-h-screen bg-grafite-950">
      <header className="border-b border-grafite-800 bg-grafite-900">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl text-ambar-500 leading-none">CheckStaff</h1>
            {organizacao && <p className="text-xs text-grafite-400 mt-1">{organizacao.nome}</p>}
          </div>

          <nav className="flex items-center gap-2 flex-wrap">
            <NavLink to={`/${orgSlug}`} end className={linkClasse}>Eventos</NavLink>
            <NavLink to={`/${orgSlug}/meus-eventos`} className={linkClasse}>Meus eventos</NavLink>
            <NavLink to={`/${orgSlug}/perfil`} className={linkClasse}>Perfil</NavLink>
            {isAdmin && <NavLink to={`/${orgSlug}/admin`} className={linkClasse}>Admin</NavLink>}
            <button
              onClick={handleSair}
              className="px-4 py-2 rounded-cracha text-sm font-semibold tracking-wide text-grafite-400 hover:text-vermelho-500"
            >
              Sair
            </button>
          </nav>
        </div>

        {colaborador && (
          <div className="max-w-5xl mx-auto px-4 pb-3 text-xs text-grafite-400 font-tabular">
            {colaborador.nome} · {colaborador.role.toUpperCase()}
          </div>
        )}
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">{children}</main>
    </div>
  )
}