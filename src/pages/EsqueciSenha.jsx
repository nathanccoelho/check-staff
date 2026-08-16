import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useOrganizacao } from '../context/OrganizacaoContext'
import CampoSenha from '../components/CampoSenha'

export default function EsqueciSenha() {
  const { orgSlug } = useParams()
  const navigate = useNavigate()
  const { enviarCodigoRecuperacao, verificarCodigo, atualizarSenha } = useAuth()
  const { organizacao, carregando, naoEncontrada } = useOrganizacao()

  const [etapa, setEtapa] = useState('email') // 'email' | 'codigo' | 'concluido'
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function handleEnviarEmail(e) {
    e.preventDefault()
    setErro('')
    setEnviando(true)

    const { error } = await enviarCodigoRecuperacao(email)

    setEnviando(false)

    if (error) {
      setErro('Erro ao enviar código: ' + error.message)
      return
    }

    setEtapa('codigo')
  }

  async function handleRedefinir(e) {
    e.preventDefault()
    setErro('')

    if (novaSenha.length < 6) {
      setErro('A senha precisa ter pelo menos 6 caracteres.')
      return
    }
    if (novaSenha !== confirmarSenha) {
      setErro('As senhas não coincidem.')
      return
    }

    setEnviando(true)

    const { error: erroCodigo } = await verificarCodigo(email, codigo.trim(), 'recovery')

    if (erroCodigo) {
      setEnviando(false)
      setErro('Código incorreto ou expirado. Confira seu e-mail e tente de novo.')
      return
    }

    const { error: erroSenha } = await atualizarSenha(novaSenha)

    setEnviando(false)

    if (erroSenha) {
      setErro('Erro ao definir nova senha: ' + erroSenha.message)
      return
    }

    setEtapa('concluido')
    setTimeout(() => navigate(`/${orgSlug}/login`), 1500)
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
      <div className="w-full max-w-sm bg-grafite-900 border border-grafite-800 rounded-cracha p-8">
        <h1 className="text-3xl text-ambar-500 mb-1">Esqueci minha senha</h1>
        <p className="text-grafite-400 text-sm mb-8">{organizacao?.nome}</p>

        {etapa === 'email' && (
          <form onSubmit={handleEnviarEmail}>
            <label className="block text-sm font-semibold text-grafite-200 mb-1">E-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
            />

            {erro && <p className="text-vermelho-500 text-sm mb-4">{erro}</p>}

            <button
              type="submit"
              disabled={enviando}
              className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
            >
              {enviando ? 'Enviando...' : 'Enviar código'}
            </button>
          </form>
        )}

        {etapa === 'codigo' && (
          <form onSubmit={handleRedefinir}>
            <p className="text-grafite-300 text-sm mb-4">
              Mandamos um código de confirmação para <span className="font-semibold">{email}</span>.
            </p>

            <label className="block text-sm font-semibold text-grafite-200 mb-1">Código</label>
            <input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100 font-tabular text-center text-xl tracking-[0.2em]"
              placeholder="00000000"
              maxLength={12}
              inputMode="numeric"
              required
            />

            <label className="block text-sm font-semibold text-grafite-200 mb-1">Nova senha</label>
            <CampoSenha
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              className="mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
              required
            />

            <label className="block text-sm font-semibold text-grafite-200 mb-1">Confirmar nova senha</label>
            <CampoSenha
              value={confirmarSenha}
              onChange={(e) => setConfirmarSenha(e.target.value)}
              className="mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
              required
            />

            {erro && <p className="text-vermelho-500 text-sm mb-4">{erro}</p>}

            <button
              type="submit"
              disabled={enviando}
              className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
            >
              {enviando ? 'Salvando...' : 'Redefinir senha'}
            </button>

            <button
              type="button"
              onClick={() => { setEtapa('email'); setErro(''); setCodigo('') }}
              className="w-full mt-3 text-sm text-grafite-400 hover:text-grafite-200"
            >
              ← Voltar
            </button>
          </form>
        )}

        {etapa === 'concluido' && (
          <div className="text-center">
            <p className="text-teal-400 font-semibold mb-2">Senha redefinida com sucesso!</p>
            <p className="text-grafite-300 text-sm">Redirecionando para o login...</p>
          </div>
        )}

        {etapa === 'email' && (
          <p className="text-center text-sm text-grafite-400 mt-6">
            <Link to={`/${orgSlug}/login`} className="text-ambar-500 font-semibold">
              Voltar para o login
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}