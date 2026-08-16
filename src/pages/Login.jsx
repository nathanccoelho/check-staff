import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useOrganizacao } from '../context/OrganizacaoContext'
import CampoSenha from '../components/CampoSenha'

export default function Login() {
  const { orgSlug } = useParams()
  const { entrar } = useAuth()
  const { organizacao, carregando, naoEncontrada } = useOrganizacao()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setErro('')
    setEnviando(true)

    const { error } = await entrar(email, senha)

    setEnviando(false)

    if (error) {
      setErro('E-mail ou senha incorretos.')
      return
    }

    navigate(`/${orgSlug}`)
  }

  if (carregando) return null

  if (naoEncontrada) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-grafite-950 text-grafite-200 px-4 text-center">
        Organização não encontrada. Confira o link com quem te passou o acesso.
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-grafite-950 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-grafite-900 border border-grafite-800 rounded-cracha p-8"
      >
        <h1 className="text-3xl text-ambar-500 mb-1">CheckStaff</h1>
        <p className="text-grafite-400 text-sm mb-8">{organizacao?.nome}</p>

        <label className="block text-sm font-semibold text-grafite-200 mb-1">E-mail</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
        />

        <label className="block text-sm font-semibold text-grafite-200 mb-1">Senha</label>
        <CampoSenha
          required
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          className="mb-6 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
        />

        {erro && <p className="text-vermelho-500 text-sm mb-4">{erro}</p>}

        <button
          type="submit"
          disabled={enviando}
          className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
        >
          {enviando ? 'Entrando...' : 'Entrar'}
        </button>

        <p className="text-center text-sm text-grafite-400 mt-6">
          Não tem conta nesta organização?{' '}
          <Link to={`/${orgSlug}/cadastro`} className="text-ambar-500 font-semibold">
            Cadastre-se
          </Link>
        </p>
        <p className="text-center text-sm text-grafite-400 mt-2">
          <Link to={`/${orgSlug}/esqueci-senha`} className="text-grafite-400 hover:text-grafite-200">
            Esqueci minha senha
          </Link>
        </p>
      </form>
    </div>
  )
}