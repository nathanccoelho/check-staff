import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useOrganizacao } from '../context/OrganizacaoContext'
import { useColaborador } from '../context/ColaboradorContext'
import CapturaFacial3Poses from '../components/CapturaFacial3Poses'
const SENHA_PADRAO = 'varanda123'

export default function Cadastro() {
  const { orgSlug } = useParams()
  const navigate = useNavigate()
  const { usuario, cadastrarLogin } = useAuth()
  const { organizacao, carregando: carregandoOrg, naoEncontrada } = useOrganizacao()
  const { recarregar } = useColaborador()

  // Se já existe uma sessão ativa (a pessoa já é colaboradora em outra
  // organização e está usando o mesmo login), pulamos a criação de login
  // e só criamos o perfil de colaborador nesta organização.
  const jaTemSessao = !!usuario

  const [etapa, setEtapa] = useState('dados') // 'dados' | 'facial' | 'concluido'
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [email, setEmail] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  function validarDados() {
    if (!nome.trim()) return 'Preencha o nome completo.'
    if (cpf.replace(/\D/g, '').length !== 11) return 'CPF precisa ter 11 números.'
    if (!jaTemSessao && !email.trim()) return 'Preencha um e-mail — ele será usado para login.'
    return null
  }

  function irParaFacial(e) {
    e.preventDefault()
    const erroValidacao = validarDados()
    if (erroValidacao) {
      setErro(erroValidacao)
      return
    }
    setErro('')
    setEtapa('facial')
  }

  async function finalizarCadastro(descriptor) {
    setEnviando(true)
    setErro('')

    const cpfNormalizado = cpf.replace(/\D/g, '')
    let authUserId = usuario?.id

    // Só cria login novo se não houver sessão ativa ainda
    if (!authUserId) {
      const { data: authData, error: authError } = await cadastrarLogin(email, SENHA_PADRAO)

      if (authError) {
        const jaExiste = /already registered|already exists/i.test(authError.message)
        setErro(
          jaExiste
            ? 'Este e-mail já tem login em outra organização. Faça login primeiro e depois cadastre-se aqui.'
            : 'Erro ao criar login: ' + authError.message
        )
        setEnviando(false)
        setEtapa('dados')
        return
      }

      authUserId = authData.user.id
    }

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
      setErro('Erro ao salvar seus dados nesta organização: ' + colabError.message)
      return
    }

    await recarregar()
    setEtapa('concluido')
    setTimeout(() => navigate(`/${orgSlug}`), jaTemSessao ? 800 : 4000)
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
          <form onSubmit={irParaFacial}>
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
                  className="w-full mb-2 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
                  required
                />
                <p className="text-xs text-grafite-400 mb-4">
                  Sua senha padrão de acesso será <span className="font-tabular">{SENHA_PADRAO}</span>.
                </p>
              </>
            )}

            {erro && <p className="text-vermelho-500 text-sm mb-4">{erro}</p>}

            <button
              type="submit"
              className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold"
            >
              Continuar para cadastro facial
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
            {!jaTemSessao && (
              <p className="text-grafite-300 text-sm">
                Sua senha padrão é <span className="font-tabular">{SENHA_PADRAO}</span>. Redirecionando...
              </p>
            )}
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
