import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import EditarColaborador from '../components/EditarColaborador'
import CapturaFacial3Poses from '../components/CapturaFacial3Poses'
import { cpfValido, formatarCPF } from '../lib/cpf'

function slugify(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export default function SuperAdmin() {
  const { sair } = useAuth()
  const navigate = useNavigate()
  const [organizacoes, setOrganizacoes] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [nome, setNome] = useState('')
  const [slug, setSlug] = useState('')
  const [slugEditadoManualmente, setSlugEditadoManualmente] = useState(false)
  const [mensagem, setMensagem] = useState(null)
  const [orgAberta, setOrgAberta] = useState(null) // id da organização com a equipe expandida
  const [mostrarPerfil, setMostrarPerfil] = useState(false)
  const [editandoOrgId, setEditandoOrgId] = useState(null)
  const [editOrgNome, setEditOrgNome] = useState('')
  const [editOrgSlug, setEditOrgSlug] = useState('')

  useEffect(() => { carregar() }, [])

  async function carregar() {
    const { data } = await supabase.from('organizacoes').select('*').order('criado_em', { ascending: false })
    setOrganizacoes(data || [])
    setCarregando(false)
  }

  function handleNomeChange(valor) {
    setNome(valor)
    if (!slugEditadoManualmente) setSlug(slugify(valor))
  }

  async function criarOrganizacao(e) {
    e.preventDefault()
    setMensagem(null)

    const { error } = await supabase.from('organizacoes').insert({ nome: nome.trim(), slug })

    if (error) {
      setMensagem({ tipo: 'erro', texto: error.message })
      return
    }

    setMensagem({ tipo: 'ok', texto: 'Organização criada! Link: /' + slug })
    setNome('')
    setSlug('')
    setSlugEditadoManualmente(false)
    carregar()
  }

  async function handleSair() {
    await sair()
    navigate('/super-admin/login')
  }

  function copiarLinkCadastro(slugOrg) {
    const link = `${window.location.origin}/${slugOrg}/cadastro`
    navigator.clipboard.writeText(link)
    setMensagem({ tipo: 'ok', texto: 'Link copiado: ' + link })
  }

  function iniciarEdicaoOrg(org) {
    setEditandoOrgId(org.id)
    setEditOrgNome(org.nome)
    setEditOrgSlug(org.slug)
  }

  async function salvarEdicaoOrg(id) {
    if (!editOrgNome.trim() || !editOrgSlug.trim()) return
    const novoSlug = slugify(editOrgSlug)

    const { error } = await supabase
      .from('organizacoes')
      .update({ nome: editOrgNome.trim(), slug: novoSlug })
      .eq('id', id)

    if (error) {
      setMensagem({ tipo: 'erro', texto: 'Erro ao salvar: ' + error.message })
      return
    }

    setEditandoOrgId(null)
    setMensagem({ tipo: 'ok', texto: 'Organização atualizada!' })
    carregar()
  }

  async function alternarOrgAtiva(org) {
    await supabase.from('organizacoes').update({ ativa: !org.ativa }).eq('id', org.id)
    carregar()
  }

  async function excluirOrg(org) {
    const confirmacao = window.prompt(
      `Isso apaga PERMANENTEMENTE a organização "${org.nome}" e TODOS os dados dela (colaboradores, eventos, credenciamentos...). Não tem como desfazer.\n\nPra confirmar, digita exatamente o link da organização: ${org.slug}`
    )
    if (confirmacao !== org.slug) {
      if (confirmacao !== null) alert('Texto não confere. Nada foi excluído.')
      return
    }

    const { error } = await supabase.from('organizacoes').delete().eq('id', org.id)

    if (error) {
      setMensagem({ tipo: 'erro', texto: 'Erro ao excluir: ' + error.message })
      return
    }

    setMensagem({ tipo: 'ok', texto: 'Organização excluída.' })
    carregar()
  }

  return (
    <div className="min-h-screen bg-grafite-950 text-grafite-100">
      <header className="border-b border-grafite-800 bg-grafite-900">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-2 flex-wrap">
          <h1 className="text-2xl text-ambar-500">CheckStaff · Organizações</h1>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMostrarPerfil(!mostrarPerfil)}
              className="px-4 py-2 rounded-cracha text-sm font-semibold bg-grafite-800 text-ambar-500 hover:bg-grafite-700"
            >
              {mostrarPerfil ? '← Voltar' : '👤 Meu perfil'}
            </button>
            <button onClick={handleSair} className="text-sm text-grafite-400 hover:text-vermelho-500">Sair</button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {mostrarPerfil ? (
          <PerfilSuperAdmin />
        ) : (
          <>
        <form onSubmit={criarOrganizacao} className="bg-grafite-900 border border-grafite-800 rounded-cracha p-6 mb-8">
          <h2 className="text-lg mb-4">Nova organização</h2>

          <label className="block text-sm font-semibold mb-1">Nome</label>
          <input
            value={nome}
            onChange={(e) => handleNomeChange(e.target.value)}
            required
            className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700"
            placeholder="Ex: Varanda Estaiada"
          />

          <label className="block text-sm font-semibold mb-1">Link (slug)</label>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-grafite-500 text-sm font-tabular">checkstaff.app/</span>
            <input
              value={slug}
              onChange={(e) => { setSlug(slugify(e.target.value)); setSlugEditadoManualmente(true) }}
              required
              className="flex-1 px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 font-tabular text-sm"
            />
          </div>
          <p className="text-xs text-grafite-500 mb-4">É o link que você vai compartilhar com essa organização.</p>

          {mensagem && (
            <p className={`text-sm mb-4 ${mensagem.tipo === 'ok' ? 'text-teal-400' : 'text-vermelho-500'}`}>{mensagem.texto}</p>
          )}

          <button type="submit" className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold">
            Criar organização
          </button>
        </form>

        <h2 className="text-lg mb-1">Organizações existentes</h2>
        <p className="text-xs text-grafite-500 mb-4">
          O primeiro colaborador que se cadastra em cada organização já vira admin principal
          sozinho — você só precisa copiar o link e mandar pro cliente. "Ver equipe" é só pra
          conferir ou corrigir casos excepcionais.
        </p>

        {carregando && <p className="text-grafite-400">Carregando...</p>}

        <div className="space-y-2">
          {organizacoes.map((org) => (
            <div key={org.id} className={`bg-grafite-900 border rounded-cracha p-4 ${org.ativa ? 'border-grafite-800' : 'border-vermelho-500/40'}`}>
              {editandoOrgId === org.id ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-grafite-400 mb-1">Nome</label>
                    <input
                      value={editOrgNome}
                      onChange={(e) => setEditOrgNome(e.target.value)}
                      className="w-full px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-grafite-400 mb-1">Link (slug)</label>
                    <input
                      value={editOrgSlug}
                      onChange={(e) => setEditOrgSlug(e.target.value)}
                      className="w-full px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 text-sm font-tabular"
                    />
                    <p className="text-xs text-vermelho-500 mt-1">
                      Cuidado: mudar o link quebra os links já compartilhados com o cliente.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => salvarEdicaoOrg(org.id)} className="px-4 py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm">
                      Salvar
                    </button>
                    <button onClick={() => setEditandoOrgId(null)} className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-300 text-sm">
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <p className="font-semibold">
                        {org.nome}
                        {!org.ativa && <span className="ml-2 text-xs text-vermelho-500 font-bold">DESATIVADA</span>}
                      </p>
                      <p className="text-sm text-grafite-400 font-tabular">/{org.slug}</p>
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <button
                        onClick={() => copiarLinkCadastro(org.slug)}
                        className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-200 text-sm font-semibold"
                      >
                        Copiar link de cadastro
                      </button>
                      <button
                        onClick={() => setOrgAberta(orgAberta === org.id ? null : org.id)}
                        className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-200 text-sm font-semibold"
                      >
                        {orgAberta === org.id ? 'Fechar equipe' : 'Ver equipe'}
                      </button>
                      <button
                        onClick={() => iniciarEdicaoOrg(org)}
                        className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-200 text-sm font-semibold"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => alternarOrgAtiva(org)}
                        className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-200 text-sm font-semibold"
                      >
                        {org.ativa ? 'Desativar' : 'Reativar'}
                      </button>
                      <button
                        onClick={() => excluirOrg(org)}
                        className="px-4 py-2 rounded-cracha bg-grafite-800 text-vermelho-500 text-sm font-semibold"
                      >
                        Excluir
                      </button>
                      <a
                        href={`/${org.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-200 text-sm font-semibold"
                      >
                        Abrir →
                      </a>
                    </div>
                  </div>

                  {orgAberta === org.id && <EquipeDaOrganizacao organizacaoId={org.id} />}
                </>
              )}
            </div>
          ))}
        </div>
          </>
        )}
      </main>
    </div>
  )
}

function PerfilSuperAdmin() {
  const { usuario } = useAuth()
  const [carregando, setCarregando] = useState(true)
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [email, setEmail] = useState('')
  const [fotoPerfil, setFotoPerfil] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [mensagemOk, setMensagemOk] = useState(false)
  const [recadastrandoFacial, setRecadastrandoFacial] = useState(false)

  useEffect(() => {
    supabase
      .from('super_admins')
      .select('*')
      .eq('auth_user_id', usuario.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setNome(data.nome || '')
          setCpf(formatarCPF(data.cpf || ''))
          setEmail(data.email || usuario.email || '')
          setFotoPerfil(data.foto_perfil || null)
        } else {
          setEmail(usuario.email || '')
        }
        setCarregando(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function salvarDados(e) {
    e.preventDefault()
    setErro('')
    setMensagemOk(false)

    const cpfNormalizado = cpf.replace(/\D/g, '')
    if (cpfNormalizado && !cpfValido(cpfNormalizado)) {
      setErro('CPF inválido.')
      return
    }

    setSalvando(true)
    const { error } = await supabase
      .from('super_admins')
      .update({ nome: nome.trim(), cpf: cpfNormalizado || null, email: email.trim() || null })
      .eq('auth_user_id', usuario.id)
    setSalvando(false)

    if (error) {
      setErro('Erro ao salvar: ' + error.message)
      return
    }

    setMensagemOk(true)
  }

  async function salvarFacial(descriptor, foto) {
    setErro('')
    const { error } = await supabase
      .from('super_admins')
      .update({
        face_descriptor: descriptor,
        face_cadastrada_em: new Date().toISOString(),
        foto_perfil: foto,
      })
      .eq('auth_user_id', usuario.id)

    if (error) {
      setErro('Erro ao salvar facial: ' + error.message)
      setRecadastrandoFacial(false)
      return
    }

    setFotoPerfil(foto)
    setRecadastrandoFacial(false)
  }

  if (carregando) return <p className="text-grafite-400">Carregando...</p>

  if (recadastrandoFacial) {
    return (
      <div>
        <p className="text-grafite-400 text-sm mb-4">Recadastrando sua facial de super admin.</p>
        <CapturaFacial3Poses onConcluir={salvarFacial} onCancelar={() => setRecadastrandoFacial(false)} />
        {erro && <p className="text-vermelho-500 text-sm mt-4">{erro}</p>}
      </div>
    )
  }

  return (
    <div className="max-w-sm">
      <h2 className="text-lg mb-4">Meu perfil (super admin)</h2>

      <div className="w-20 h-20 rounded-full overflow-hidden bg-grafite-800 mb-4 flex items-center justify-center">
        {fotoPerfil ? (
          <img src={fotoPerfil} className="w-full h-full object-cover" alt="" />
        ) : (
          <span className="text-2xl font-bold text-grafite-500">{nome?.charAt(0).toUpperCase() || '?'}</span>
        )}
      </div>

      <form onSubmit={salvarDados} className="space-y-4">
        <div>
          <label className="block text-sm text-grafite-400 mb-1">Nome completo</label>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="w-full bg-grafite-900 border border-grafite-700 rounded-cracha px-4 py-2"
          />
        </div>

        <div>
          <label className="block text-sm text-grafite-400 mb-1">CPF</label>
          <input
            value={cpf}
            onChange={(e) => setCpf(formatarCPF(e.target.value))}
            className="w-full bg-grafite-900 border border-grafite-700 rounded-cracha px-4 py-2 font-tabular"
          />
        </div>

        <div>
          <label className="block text-sm text-grafite-400 mb-1">E-mail</label>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-grafite-900 border border-grafite-700 rounded-cracha px-4 py-2"
          />
          <p className="text-xs text-grafite-500 mt-1">
            Esse campo é só informativo aqui — pra trocar o e-mail de login, use a tela de Perfil de alguma organização.
          </p>
        </div>

        {erro && <p className="text-vermelho-500 text-sm">{erro}</p>}
        {mensagemOk && <p className="text-teal-400 text-sm">Dados salvos!</p>}

        <button
          type="submit"
          disabled={salvando}
          className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
        >
          {salvando ? 'Salvando...' : 'Salvar dados'}
        </button>

        <button
          type="button"
          onClick={() => setRecadastrandoFacial(true)}
          className="w-full py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold"
        >
          {fotoPerfil ? 'Recadastrar facial' : 'Cadastrar facial'}
        </button>
      </form>
    </div>
  )
}

function EquipeDaOrganizacao({ organizacaoId }) {
  const [equipe, setEquipe] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [editando, setEditando] = useState(null)

  async function carregar() {
    setCarregando(true)
    const { data } = await supabase
      .from('colaboradores')
      .select('*')
      .eq('organizacao_id', organizacaoId)
      .order('nome')
    setEquipe(data || [])
    setCarregando(false)
  }

  useEffect(() => { carregar() }, [organizacaoId])

  async function alternarAdmin(colab, tornarAdmin) {
    setErro('')
    const { error } = await supabase.rpc('definir_admin_super', {
      colaborador_id: colab.id,
      tornar_admin: tornarAdmin,
    })

    if (error) {
      setErro(error.message)
      return
    }

    carregar()
  }

  if (editando) {
    return (
      <div className="mt-4 pt-4 border-t border-grafite-800">
        <EditarColaborador
          colaborador={editando}
          onVoltar={() => setEditando(null)}
          onSalvo={() => {
            setEditando(null)
            carregar()
          }}
        />
      </div>
    )
  }

  if (carregando) return <p className="text-grafite-400 text-sm mt-4">Carregando equipe...</p>

  if (equipe.length === 0) return <p className="text-grafite-400 text-sm mt-4">Ninguém cadastrado ainda nessa organização.</p>

  return (
    <div className="mt-4 pt-4 border-t border-grafite-800 space-y-2">
      {erro && <p className="text-vermelho-500 text-sm">{erro}</p>}

      {equipe.map((colab) => (
        <div key={colab.id} className="flex items-center justify-between gap-2 flex-wrap bg-grafite-800/50 rounded-cracha px-3 py-2">
          <p className="text-sm">
            {colab.nome} {colab.admin_principal && <span title="Admin principal">⭐</span>}{' '}
            <span className="text-grafite-500">· {colab.role.toUpperCase()}</span>
          </p>

          <div className="flex gap-2">
            <button
              onClick={() => setEditando(colab)}
              className="px-3 py-1.5 rounded-cracha text-xs font-semibold bg-grafite-800 text-grafite-200"
            >
              Editar / recadastrar
            </button>

            {colab.role === 'admin' ? (
              <button
                onClick={() => alternarAdmin(colab, false)}
                className="px-3 py-1.5 rounded-cracha text-xs font-semibold bg-grafite-800 text-vermelho-500"
              >
                Remover admin
              </button>
            ) : (
              <button
                onClick={() => alternarAdmin(colab, true)}
                className="px-3 py-1.5 rounded-cracha text-xs font-semibold bg-ambar-500 text-grafite-950"
              >
                Tornar admin principal
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}