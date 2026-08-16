import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useOrganizacao } from '../context/OrganizacaoContext'
import { useColaborador } from '../context/ColaboradorContext'
import CapturaFacial3Poses from '../components/CapturaFacial3Poses'
import CampoSenha from '../components/CampoSenha'
import { cpfValido } from '../lib/cpf'

export default function Cadastro() {
  const { orgSlug } = useParams()
  const navigate = useNavigate()
  const { usuario, cadastrarLogin, verificarCodigo } = useAuth()
  const { organizacao, carregando: carregandoOrg, naoEncontrada } = useOrganizacao()
  const { recarregar } = useColaborador()

  // Capturado uma única vez, no primeiro carregamento da página — não
  // pode ser recalculado depois, senão, assim que o código é confirmado
  // e a sessão passa a existir, o app erraria e trataria como se a
  // pessoa já estivesse logada de outra organização (escondendo os
  // campos de e-mail/senha se ela cancelar e quiser corrigir algo).
  const [jaTemSessao] = useState(() => !!usuario)

  const [etapa, setEtapa] = useState('dados') // 'dados' | 'codigo' | 'facial' | 'concluido'
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [codigo, setCodigo] = useState('')
  const [authUserId, setAuthUserId] = useState(usuario?.id || null)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  function validarDados() {
    if (!nome.trim()) return 'Preencha o nome completo.'
    if (!cpfValido(cpf)) return 'CPF inválido. Confira os números digitados.'
    if (!jaTemSessao) {
      if (!email.trim()) return 'Preencha um e-mail.'
      if (senha.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.'
      if (senha !== confirmarSenha) return 'As senhas não coincidem.'
    }
    return null
  }

  async function handleContinuarDados(e) {
    e.preventDefault()
    const erroValidacao = validarDados()
    if (erroValidacao) {
      setErro(erroValidacao)
      return
    }
    setErro('')
    setEnviando(true)

    const cpfNormalizado = cpf.replace(/\D/g, '')

    const { data: cpfJaExiste, error: erroCheckCpf } = await supabase.rpc('verificar_cpf_cadastrado', {
      org_id: organizacao.id,
      cpf_input: cpfNormalizado,
    })

    if (erroCheckCpf) {
      setEnviando(false)
      setErro('Erro ao validar CPF: ' + erroCheckCpf.message)
      return
    }

    if (cpfJaExiste) {
      setEnviando(false)
      setErro('Esse CPF já está cadastrado nesta organização.')
      return
    }

    if (jaTemSessao) {
      setEnviando(false)
      setEtapa('facial')
      return
    }

    const { error } = await cadastrarLogin(email, senha)
    setEnviando(false)

    if (error) {
      const jaExiste = /already registered|already exists/i.test(error.message)
      setErro(
        jaExiste
          ? 'Este e-mail já tem login em outra organização. Faça login primeiro e depois cadastre-se aqui.'
          : 'Erro ao criar login: ' + error.message
      )
      return
    }

    setEtapa('codigo')
  }

  async function handleConfirmarCodigo(e) {
    e.preventDefault()
    setErro('')
    setEnviando(true)

    const { data, error } = await verificarCodigo(email, codigo.trim(), 'signup')

    setEnviando(false)

    if (error) {
      setErro('Código incorreto ou expirado. Confira seu e-mail e tente de novo.')
      return
    }

    setAuthUserId(data.session.user.id)
    setEtapa('facial')
  }

  async function finalizarCadastro(descriptor) {
    setEnviando(true)
    setErro('')

    const cpfNormalizado = cpf.replace(/\D/g, '')

    const { error: colabError } = await supabase.from('colaboradores').insert({
      organizacao_id: organizacao.id,
      auth_user_id: authUserId,
      nome: nome.trim(),
      cpf: cpfNormalizado,
      email: email || usuario?.email,
      face_descriptor: descriptor,
      face_cadastrada_em: new Date().toISOString(),
    })

    setEnviando(false)

    if (colabError) {
      const duplicado = colabError.code === '23505'
      setErro(
        duplicado
          ? 'Esse CPF já está cadastrado nesta organização.'
          : 'Erro ao salvar seus dados nesta organização: ' + colabError.message
      )
      return
    }

    await recarregar()
    setEtapa('concluido')
    setTimeout(() => navigate(`/${orgSlug}`), 1200)
  }

  if (carregandoOrg) return null

  if (naoEncontrada) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-grafite-950 text-grafite-200 px-4 text-center">
        Organização não encontrada. Confira o link com quem te passou o acesso.
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-grafite-950 px-4 py-10">
      <div className="w-full max-w-sm bg-grafite-900 border border-grafite-800 rounded-cracha p-8">
        <h1 className="text-3xl text-ambar-500 mb-1">Cadastro</h1>
        <p className="text-grafite-400 text-sm mb-8">{organizacao?.nome}</p>

        {jaTemSessao && etapa === 'dados' && (
          <p className="text-teal-400 text-sm mb-4">
            Você já está logado. Vamos só criar seu perfil nesta organização.
          </p>
        )}

        {etapa === 'dados' && (
          <form onSubmit={handleContinuarDados}>
            <label className="block text-sm font-semibold text-grafite-200 mb-1">Nome completo</label>
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
              placeholder="Com acentuação, se tiver"
              required
            />

            <label className="block text-sm font-semibold text-grafite-200 mb-1">CPF</label>
            <input
              value={cpf}
              onChange={(e) => setCpf(e.target.value)}
              className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
              placeholder="Somente números"
              maxLength={14}
              required
            />

            {!jaTemSessao && (
              <>
                <label className="block text-sm font-semibold text-grafite-200 mb-1">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
                  required
                />

                <label className="block text-sm font-semibold text-grafite-200 mb-1">Senha</label>
                <CampoSenha
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
                  required
                />

                <label className="block text-sm font-semibold text-grafite-200 mb-1">Confirmar senha</label>
                <CampoSenha
                  value={confirmarSenha}
                  onChange={(e) => setConfirmarSenha(e.target.value)}
                  className="mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
                  required
                />
              </>
            )}

            {erro && <p className="text-vermelho-500 text-sm mb-4">{erro}</p>}

            <button
              type="submit"
              disabled={enviando}
              className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
            >
              {enviando ? 'Enviando...' : jaTemSessao ? 'Continuar para cadastro facial' : 'Continuar'}
            </button>
          </form>
        )}

        {etapa === 'codigo' && (
          <form onSubmit={handleConfirmarCodigo}>
            <p className="text-grafite-300 text-sm mb-4">
              Mandamos um código de confirmação para <span className="font-semibold">{email}</span>. Confira sua
              caixa de entrada (e o spam).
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

            {erro && <p className="text-vermelho-500 text-sm mb-4">{erro}</p>}

            <button
              type="submit"
              disabled={enviando}
              className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
            >
              {enviando ? 'Confirmando...' : 'Confirmar código'}
            </button>

            <button
              type="button"
              onClick={() => { setEtapa('dados'); setErro(''); setCodigo('') }}
              className="w-full mt-3 text-sm text-grafite-400 hover:text-grafite-200"
            >
              ← Voltar e corrigir dados
            </button>
          </form>
        )}

        {etapa === 'facial' && (
          <CapturaFacial3Poses
            onConcluir={finalizarCadastro}
            onCancelar={() => setEtapa('dados')}
          />
        )}

        {enviando && etapa === 'facial' && (
          <p className="text-center text-grafite-400 mt-4">Salvando cadastro...</p>
        )}

        {etapa === 'concluido' && (
          <div className="text-center">
            <p className="text-teal-400 font-semibold mb-2">Cadastro realizado com sucesso!</p>
            <p className="text-grafite-300 text-sm">Redirecionando...</p>
          </div>
        )}

        {etapa === 'dados' && !jaTemSessao && (
          <p className="text-center text-sm text-grafite-400 mt-6">
            Já tem conta?{' '}
            <Link to={`/${orgSlug}/login`} className="text-ambar-500 font-semibold">
              Faça login
            </Link>
          </p>
        )}
      </div>
    </div>
  )
}