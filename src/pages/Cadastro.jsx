import { useState, useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useOrganizacao } from '../context/OrganizacaoContext'
import { useColaborador } from '../context/ColaboradorContext'
import CapturaFacial3Poses from '../components/CapturaFacial3Poses'
import CampoSenha from '../components/CampoSenha'
import { cpfValido, formatarCPF } from '../lib/cpf'
import { enviarCodigo, verificarCodigo as verificarCodigoServidor, retomarCadastro } from '../lib/verificacao'

export default function Cadastro() {
  const { orgSlug } = useParams()
  const navigate = useNavigate()
  const { usuario, cadastrarLogin, entrar } = useAuth()
  const { organizacao, carregando: carregandoOrg, naoEncontrada } = useOrganizacao()
  const { recarregar } = useColaborador()

  // Capturado uma única vez, no primeiro carregamento da página — não
  // pode ser recalculado depois, senão, assim que a sessão passa a
  // existir (depois do cadastro), o app trataria como se a pessoa já
  // estivesse logada de outra organização.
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
  const [reenviado, setReenviado] = useState(false)
  const [camposInvalidos, setCamposInvalidos] = useState([])
  const [enviando, setEnviando] = useState(false)

  function classeCampo(nomeCampo, extra = '') {
    const invalido = camposInvalidos.includes(nomeCampo)
    return `mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border text-grafite-100 ${
      invalido ? 'border-vermelho-500' : 'border-grafite-700'
    } ${extra}`
  }

  function limparCampoInvalido(nomeCampo) {
    setCamposInvalidos((atual) => atual.filter((c) => c !== nomeCampo))
  }

  // Avisa em tempo real se as senhas não coincidem — não precisa
  // esperar clicar em "Continuar" pra descobrir.
  useEffect(() => {
    if (!confirmarSenha) return
    setCamposInvalidos((atual) => {
      const semConfirmar = atual.filter((c) => c !== 'confirmarSenha')
      return senha !== confirmarSenha ? [...semConfirmar, 'confirmarSenha'] : semConfirmar
    })
  }, [senha, confirmarSenha])

  function validarDados() {
    const campos = []
    if (!nome.trim()) campos.push('nome')
    if (!cpfValido(cpf)) campos.push('cpf')
    if (!jaTemSessao) {
      if (!email.trim()) campos.push('email')
      if (senha.length < 6) campos.push('senha')
      if (senha !== confirmarSenha) campos.push('confirmarSenha')
    }

    if (campos.length === 0) return null

    setCamposInvalidos(campos)

    if (campos.includes('nome')) return 'Preencha o nome completo.'
    if (campos.includes('cpf')) return 'CPF inválido. Confira os números digitados.'
    if (campos.includes('email')) return 'Preencha um e-mail.'
    if (campos.includes('senha')) return 'A senha precisa ter pelo menos 6 caracteres.'
    if (campos.includes('confirmarSenha')) return 'As senhas não coincidem.'
    return 'Confira os campos destacados.'
  }

  async function handleContinuarDados(e) {
    e.preventDefault()
    const erroValidacao = validarDados()
    if (erroValidacao) {
      setErro(erroValidacao)
      return
    }
    setErro('')
    setCamposInvalidos([])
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

    const { data: emailJaExiste, error: erroCheckEmail } = await supabase.rpc('verificar_email_cadastrado', {
      org_id: organizacao.id,
      email_input: email.trim().toLowerCase(),
    })

    if (erroCheckEmail) {
      setEnviando(false)
      setErro('Erro ao validar e-mail: ' + erroCheckEmail.message)
      return
    }

    if (emailJaExiste) {
      setEnviando(false)
      setErro('Esse e-mail já está cadastrado nesta organização.')
      return
    }

    if (jaTemSessao) {
      setEnviando(false)
      setEtapa('facial')
      return
    }

    // Manda o código ANTES de criar o login — só criamos a conta de
    // verdade depois que a pessoa provar que é dona desse e-mail.
    const { data, error } = await enviarCodigo(email, 'cadastro')
    setEnviando(false)

    if (error || data?.error) {
      setErro('Erro ao enviar código: ' + (data?.error || error.message))
      return
    }

    setEtapa('codigo')
  }

  async function handleReenviarCodigo() {
    setErro('')
    setReenviado(false)
    setEnviando(true)

    const { data, error } = await enviarCodigo(email, 'cadastro')
    setEnviando(false)

    if (error || data?.error) {
      setErro('Erro ao reenviar código: ' + (data?.error || error.message))
      return
    }

    setReenviado(true)
  }

  async function handleConfirmarCodigo(e) {
    e.preventDefault()
    setErro('')
    setEnviando(true)

    const { data: verificacao, error: erroVerificacao } = await verificarCodigoServidor(email, codigo.trim(), 'cadastro')

    if (erroVerificacao || !verificacao?.valido) {
      setEnviando(false)
      setErro('Código incorreto ou expirado. Confira seu e-mail e tente de novo.')
      return
    }

    const { data: authData, error: authError } = await cadastrarLogin(email, senha)

    if (authError) {
      const jaExiste = /already registered|already exists/i.test(authError.message)

      if (!jaExiste) {
        setEnviando(false)
        setErro('Erro ao criar login: ' + authError.message)
        return
      }

      // O e-mail já tem uma conta de autenticação — mas pode ser um cadastro
      // que essa mesma pessoa começou antes e nunca terminou (ex: fechou o
      // app na etapa da facial). Tenta retomar em vez de travar direto.
      const { data: retomada, error: erroRetomada } = await retomarCadastro(email, senha)

      if (erroRetomada || retomada?.error) {
        setEnviando(false)
        setErro(
          retomada?.error === 'Este e-mail já tem um cadastro concluído.'
            ? 'Este e-mail já tem cadastro em outra organização. Faça login primeiro e depois cadastre-se aqui.'
            : 'Erro ao retomar cadastro: ' + (retomada?.error || erroRetomada.message)
        )
        return
      }

      const { data: loginData, error: erroLogin } = await entrar(email, senha)
      setEnviando(false)

      if (erroLogin) {
        setErro('Conta recuperada, mas houve um erro ao entrar: ' + erroLogin.message)
        return
      }

      setAuthUserId(loginData.user.id)
      setEtapa('facial')
      return
    }

    setEnviando(false)
    setAuthUserId(authData.user.id)
    setEtapa('facial')
  }

  async function finalizarCadastro(descriptor, foto) {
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
      foto_perfil: foto,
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
    setTimeout(() => navigate(`/${orgSlug}/login`), 1200)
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
              onChange={(e) => { setNome(e.target.value); limparCampoInvalido('nome') }}
              className={`w-full ${classeCampo('nome')}`}
              placeholder="Com acentuação, se tiver"
              required
            />

            <label className="block text-sm font-semibold text-grafite-200 mb-1">CPF</label>
            <input
              value={cpf}
              onChange={(e) => { setCpf(formatarCPF(e.target.value)); limparCampoInvalido('cpf') }}
              className={`w-full ${classeCampo('cpf', 'font-tabular')}`}
              placeholder="000.000.000-00"
              inputMode="numeric"
              maxLength={14}
              required
            />

            {!jaTemSessao && (
              <>
                <label className="block text-sm font-semibold text-grafite-200 mb-1">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); limparCampoInvalido('email') }}
                  className={`w-full ${classeCampo('email')}`}
                  required
                />

                <label className="block text-sm font-semibold text-grafite-200 mb-1">Senha</label>
                <CampoSenha
                  value={senha}
                  onChange={(e) => { setSenha(e.target.value); limparCampoInvalido('senha') }}
                  className={classeCampo('senha')}
                  required
                />

                <label className="block text-sm font-semibold text-grafite-200 mb-1">Confirmar senha</label>
                <CampoSenha
                  value={confirmarSenha}
                  onChange={(e) => { setConfirmarSenha(e.target.value); limparCampoInvalido('confirmarSenha') }}
                  className={classeCampo('confirmarSenha')}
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
              placeholder="000000"
              maxLength={8}
              inputMode="numeric"
              required
            />

            {erro && <p className="text-vermelho-500 text-sm mb-4">{erro}</p>}
            {reenviado && !erro && <p className="text-teal-400 text-sm mb-4">Novo código enviado!</p>}

            <button
              type="submit"
              disabled={enviando}
              className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
            >
              {enviando ? 'Confirmando...' : 'Confirmar código'}
            </button>

            <button
              type="button"
              onClick={handleReenviarCodigo}
              disabled={enviando}
              className="w-full mt-3 text-sm text-ambar-500 font-semibold disabled:opacity-50"
            >
              Reenviar código
            </button>

            <button
              type="button"
              onClick={() => { setEtapa('dados'); setErro(''); setCodigo(''); setReenviado(false) }}
              className="w-full mt-3 text-sm text-grafite-400 hover:text-grafite-200"
            >
              ← Voltar e corrigir dados
            </button>
          </form>
        )}

        {etapa === 'facial' && (
          <>
            <CapturaFacial3Poses
              onConcluir={finalizarCadastro}
              onCancelar={() => setEtapa('dados')}
              enviando={enviando}
            />
            {erro && <p className="text-vermelho-500 text-sm text-center mt-4">{erro}</p>}
          </>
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