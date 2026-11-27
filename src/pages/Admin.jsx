import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useColaborador } from '../context/ColaboradorContext'
import { useOrganizacao } from '../context/OrganizacaoContext'
import { formatarCPF } from '../lib/cpf'
import EditarColaborador from '../components/EditarColaborador'
import BuscaEndereco from '../components/BuscaEndereco'

const ABAS = ['eventos', 'criar-evento', 'empresas-funcoes', 'dobras', 'equipe']

export default function Admin() {
  const [aba, setAba] = useState('eventos')

  const LABELS = {
    eventos: 'Eventos',
    'criar-evento': 'Criar evento',
    'empresas-funcoes': 'Empresas e funções',
    dobras: 'Dobras',
    equipe: 'Equipe',
  }

  return (
    <div>
      <h2 className="text-2xl mb-6">Gestão</h2>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
        {ABAS.map((a) => (
          <button
            key={a}
            onClick={() => setAba(a)}
            className={`px-4 py-2 rounded-cracha text-sm font-semibold whitespace-nowrap shrink-0 ${
              aba === a ? 'bg-ambar-500 text-grafite-950' : 'bg-grafite-800 text-grafite-300'
            }`}
          >
            {LABELS[a]}
          </button>
        ))}
      </div>

      {aba === 'eventos' && <GerenciarEventos />}
      {aba === 'criar-evento' && <CriarEvento />}
      {aba === 'empresas-funcoes' && <EmpresasFuncoes />}
      {aba === 'dobras' && <SolicitacoesDobra />}
      {aba === 'equipe' && <GerenciarEquipe />}
    </div>
  )
}

function GerenciarEventos() {
  const { orgSlug } = useParams()
  const { organizacao } = useOrganizacao()
  const [eventos, setEventos] = useState([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (!organizacao) return
    supabase
      .from('eventos')
      .select('*')
      .eq('organizacao_id', organizacao.id)
      .order('data', { ascending: false })
      .then(({ data }) => {
        setEventos(data || [])
        setCarregando(false)
      })
  }, [organizacao])

  if (carregando) return <p className="text-grafite-400">Carregando...</p>

  return (
    <div className="space-y-3">
      {eventos.map((ev) => (
        <div key={ev.id} className="flex items-center justify-between gap-4 bg-grafite-900 border border-grafite-800 rounded-cracha p-4">
          <div>
            <p className="font-semibold">{ev.nome}</p>
            <p className="text-sm text-grafite-400 font-tabular">
              {new Date(ev.data + 'T00:00:00').toLocaleDateString('pt-BR')} · {ev.hora_inicio.slice(0, 5)} às {ev.hora_fim.slice(0, 5)}
            </p>
          </div>
          <Link
            to={`/${orgSlug}/admin/credenciamento/${ev.id}`}
            className="px-4 py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm shrink-0"
          >
            Gerenciar
          </Link>
        </div>
      ))}
    </div>
  )
}

function CriarEvento() {
  const { colaborador } = useColaborador()
  const { organizacao } = useOrganizacao()
  const [nome, setNome] = useState('')
  const [data, setData] = useState('')
  const [horaInicio, setHoraInicio] = useState('')
  const [horaFim, setHoraFim] = useState('')
  const [localId, setLocalId] = useState('')
  const [locais, setLocais] = useState([])
  const [mensagem, setMensagem] = useState(null)

  useEffect(() => {
    if (!organizacao) return
    supabase
      .from('locais')
      .select('*')
      .eq('organizacao_id', organizacao.id)
      .eq('ativo', true)
      .order('nome')
      .then(({ data }) => setLocais(data || []))
  }, [organizacao])

  async function handleSubmit(e) {
    e.preventDefault()
    setMensagem(null)

    const localEscolhido = locais.find((l) => l.id === localId)

    if (!localEscolhido) {
      setMensagem({ tipo: 'erro', texto: 'Selecione um local cadastrado.' })
      return
    }

    const { error } = await supabase.from('eventos').insert({
      organizacao_id: organizacao.id,
      nome,
      data,
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      local: localEscolhido.endereco,
      local_id: localEscolhido.id,
      criado_por: colaborador?.id,
    })

    if (error) {
      setMensagem({ tipo: 'erro', texto: error.message })
      return
    }

    setMensagem({ tipo: 'ok', texto: 'Evento criado com sucesso!' })
    setNome(''); setData(''); setHoraInicio(''); setHoraFim(''); setLocalId('')
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md space-y-4">
      <div>
        <label className="block text-sm font-semibold mb-1">Nome do evento</label>
        <input value={nome} onChange={(e) => setNome(e.target.value)} required
          className="w-full px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700" />
      </div>
      <div>
        <label className="block text-sm font-semibold mb-1">Data</label>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} required
          className="w-full px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700" />
      </div>
      <div className="flex gap-3">
        <div className="flex-1">
          <label className="block text-sm font-semibold mb-1">Hora início</label>
          <input type="time" value={horaInicio} onChange={(e) => setHoraInicio(e.target.value)} required
            className="w-full px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700" />
        </div>
        <div className="flex-1">
          <label className="block text-sm font-semibold mb-1">Hora fim</label>
          <input type="time" value={horaFim} onChange={(e) => setHoraFim(e.target.value)} required
            className="w-full px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700" />
        </div>
      </div>
      <div>
        <label className="block text-sm font-semibold mb-1">Local</label>
        <select
          value={localId}
          onChange={(e) => setLocalId(e.target.value)}
          required
          className="w-full px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700"
        >
          <option value="" disabled>Selecione um local...</option>
          {locais.map((l) => (
            <option key={l.id} value={l.id}>{l.nome} — {l.endereco}</option>
          ))}
        </select>
        {locais.length === 0 && (
          <p className="text-xs text-grafite-500 mt-1">
            Nenhum local cadastrado ainda. Cadastra na aba "Empresas e funções" antes de criar o evento.
          </p>
        )}
      </div>

      {mensagem && (
        <p className={mensagem.tipo === 'ok' ? 'text-teal-400' : 'text-vermelho-500'}>{mensagem.texto}</p>
      )}

      <button type="submit" className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold">
        Criar evento
      </button>
    </form>
  )
}

function EmpresasFuncoes() {
  const { organizacao } = useOrganizacao()
  const [empresas, setEmpresas] = useState([])
  const [funcoes, setFuncoes] = useState([])
  const [locais, setLocais] = useState([])
  const [novaEmpresa, setNovaEmpresa] = useState('')
  const [novaFuncao, setNovaFuncao] = useState('')
  const [novoLocalNome, setNovoLocalNome] = useState('')
  const [novoLocalEndereco, setNovoLocalEndereco] = useState('')
  const [novoLocalCoord, setNovoLocalCoord] = useState({ lat: null, lng: null })
  const [editandoLocalId, setEditandoLocalId] = useState(null)
  const [editNome, setEditNome] = useState('')
  const [editEndereco, setEditEndereco] = useState('')
  const [editCoord, setEditCoord] = useState({ lat: null, lng: null })
  const [editandoEmpresaId, setEditandoEmpresaId] = useState(null)
  const [editEmpresaNome, setEditEmpresaNome] = useState('')
  const [editandoFuncaoId, setEditandoFuncaoId] = useState(null)
  const [editFuncaoNome, setEditFuncaoNome] = useState('')

  async function carregar() {
    const [{ data: emp }, { data: func }, { data: locs }] = await Promise.all([
      supabase.from('empresas').select('*').eq('organizacao_id', organizacao.id).order('nome'),
      supabase.from('funcoes').select('*').eq('organizacao_id', organizacao.id).order('nome'),
      supabase.from('locais').select('*').eq('organizacao_id', organizacao.id).order('nome'),
    ])
    setEmpresas(emp || [])
    setFuncoes(func || [])
    setLocais(locs || [])
  }

  useEffect(() => { if (organizacao) carregar() }, [organizacao])

  // ── Empresas ──────────────────────────────────────────────────────────
  async function adicionarEmpresa(e) {
    e.preventDefault()
    if (!novaEmpresa.trim()) return
    await supabase.from('empresas').insert({ organizacao_id: organizacao.id, nome: novaEmpresa.trim().toUpperCase() })
    setNovaEmpresa('')
    carregar()
  }

  async function salvarEdicaoEmpresa(id) {
    if (!editEmpresaNome.trim()) return
    await supabase.from('empresas').update({ nome: editEmpresaNome.trim().toUpperCase() }).eq('id', id)
    setEditandoEmpresaId(null)
    carregar()
  }

  async function excluirEmpresa(id) {
    if (!window.confirm('Excluir essa empresa?')) return
    const { error } = await supabase.from('empresas').delete().eq('id', id)
    if (error) {
      alert('Não foi possível excluir: ' + error.message + ' (tente apenas desativar em vez de excluir, se ela já tiver sido usada em alguma inscrição)')
      return
    }
    carregar()
  }

  // ── Funções ───────────────────────────────────────────────────────────
  async function adicionarFuncao(e) {
    e.preventDefault()
    if (!novaFuncao.trim()) return
    await supabase.from('funcoes').insert({ organizacao_id: organizacao.id, nome: novaFuncao.trim().toUpperCase() })
    setNovaFuncao('')
    carregar()
  }

  async function salvarEdicaoFuncao(id) {
    if (!editFuncaoNome.trim()) return
    await supabase.from('funcoes').update({ nome: editFuncaoNome.trim().toUpperCase() }).eq('id', id)
    setEditandoFuncaoId(null)
    carregar()
  }

  async function excluirFuncao(id) {
    if (!window.confirm('Excluir essa função?')) return
    const { error } = await supabase.from('funcoes').delete().eq('id', id)
    if (error) {
      alert('Não foi possível excluir: ' + error.message + ' (tente apenas desativar em vez de excluir, se ela já tiver sido usada em alguma inscrição)')
      return
    }
    carregar()
  }

  async function alternarAtiva(tabela, id, ativa) {
    await supabase.from(tabela).update({ ativa: !ativa }).eq('id', id)
    carregar()
  }

  // ── Locais ────────────────────────────────────────────────────────────
  async function adicionarLocal(e) {
    e.preventDefault()
    if (!novoLocalNome.trim() || !novoLocalEndereco.trim()) return
    await supabase.from('locais').insert({
      organizacao_id: organizacao.id,
      nome: novoLocalNome.trim(),
      endereco: novoLocalEndereco.trim(),
      latitude: novoLocalCoord.lat,
      longitude: novoLocalCoord.lng,
    })
    setNovoLocalNome('')
    setNovoLocalEndereco('')
    setNovoLocalCoord({ lat: null, lng: null })
    carregar()
  }

  async function alternarLocalAtivo(id, ativo) {
    await supabase.from('locais').update({ ativo: !ativo }).eq('id', id)
    carregar()
  }

  function iniciarEdicaoLocal(local) {
    setEditandoLocalId(local.id)
    setEditNome(local.nome)
    setEditEndereco(local.endereco)
    setEditCoord({ lat: local.latitude, lng: local.longitude })
  }

  async function salvarEdicaoLocal(id) {
    if (!editNome.trim() || !editEndereco.trim()) return
    await supabase.from('locais').update({
      nome: editNome.trim(),
      endereco: editEndereco.trim(),
      latitude: editCoord.lat,
      longitude: editCoord.lng,
    }).eq('id', id)
    setEditandoLocalId(null)
    carregar()
  }

  async function excluirLocal(id) {
    if (!window.confirm('Excluir esse local? Eventos já criados com ele continuam com o endereço salvo.')) return
    const { error } = await supabase.from('locais').delete().eq('id', id)
    if (error) {
      alert('Erro ao excluir: ' + error.message)
      return
    }
    carregar()
  }

  return (
    <div>
      <div className="grid md:grid-cols-2 gap-8">
        <div>
          <h3 className="text-lg mb-3">Empresas</h3>
          <form onSubmit={adicionarEmpresa} className="flex gap-2 mb-4">
            <input value={novaEmpresa} onChange={(e) => setNovaEmpresa(e.target.value)}
              placeholder="Nova empresa"
              className="flex-1 px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 text-sm" />
            <button className="px-4 py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm">+</button>
          </form>
          <ul className="space-y-1">
            {empresas.map((emp) => (
              <li key={emp.id} className="bg-grafite-900 border border-grafite-800 rounded-cracha px-3 py-2 text-sm">
                {editandoEmpresaId === emp.id ? (
                  <div className="flex gap-2">
                    <input
                      value={editEmpresaNome}
                      onChange={(e) => setEditEmpresaNome(e.target.value)}
                      className="flex-1 px-2 py-1 rounded bg-grafite-800 border border-grafite-700"
                    />
                    <button onClick={() => salvarEdicaoEmpresa(emp.id)} className="px-2 py-1 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-xs shrink-0">Salvar</button>
                    <button onClick={() => setEditandoEmpresaId(null)} className="px-2 py-1 rounded-cracha bg-grafite-800 text-grafite-300 text-xs shrink-0">Cancelar</button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className={emp.ativa ? '' : 'line-through text-grafite-500'}>{emp.nome}</span>
                    <div className="flex gap-3 shrink-0 text-xs">
                      <button onClick={() => { setEditandoEmpresaId(emp.id); setEditEmpresaNome(emp.nome) }} className="text-grafite-400">editar</button>
                      <button onClick={() => alternarAtiva('empresas', emp.id, emp.ativa)} className="text-grafite-400">
                        {emp.ativa ? 'desativar' : 'ativar'}
                      </button>
                      <button onClick={() => excluirEmpresa(emp.id)} className="text-vermelho-500">excluir</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-lg mb-3">Funções</h3>
          <form onSubmit={adicionarFuncao} className="flex gap-2 mb-4">
            <input value={novaFuncao} onChange={(e) => setNovaFuncao(e.target.value)}
              placeholder="Nova função"
              className="flex-1 px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 text-sm" />
            <button className="px-4 py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm">+</button>
          </form>
          <ul className="space-y-1">
            {funcoes.map((f) => (
              <li key={f.id} className="bg-grafite-900 border border-grafite-800 rounded-cracha px-3 py-2 text-sm">
                {editandoFuncaoId === f.id ? (
                  <div className="flex gap-2">
                    <input
                      value={editFuncaoNome}
                      onChange={(e) => setEditFuncaoNome(e.target.value)}
                      className="flex-1 px-2 py-1 rounded bg-grafite-800 border border-grafite-700"
                    />
                    <button onClick={() => salvarEdicaoFuncao(f.id)} className="px-2 py-1 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-xs shrink-0">Salvar</button>
                    <button onClick={() => setEditandoFuncaoId(null)} className="px-2 py-1 rounded-cracha bg-grafite-800 text-grafite-300 text-xs shrink-0">Cancelar</button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className={f.ativa ? '' : 'line-through text-grafite-500'}>{f.nome}</span>
                    <div className="flex gap-3 shrink-0 text-xs">
                      <button onClick={() => { setEditandoFuncaoId(f.id); setEditFuncaoNome(f.nome) }} className="text-grafite-400">editar</button>
                      <button onClick={() => alternarAtiva('funcoes', f.id, f.ativa)} className="text-grafite-400">
                        {f.ativa ? 'desativar' : 'ativar'}
                      </button>
                      <button onClick={() => excluirFuncao(f.id)} className="text-vermelho-500">excluir</button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-8">
        <h3 className="text-lg mb-3">Locais</h3>
        <form onSubmit={adicionarLocal} className="flex flex-col sm:flex-row gap-2 mb-4">
          <input
            value={novoLocalNome}
            onChange={(e) => setNovoLocalNome(e.target.value)}
            placeholder="Nome do local (ex: Galpão A)"
            className="px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 text-sm sm:w-48 shrink-0"
          />
          <BuscaEndereco
            valor={novoLocalEndereco}
            onChange={setNovoLocalEndereco}
            onEscolher={(endereco, lat, lng) => { setNovoLocalEndereco(endereco); setNovoLocalCoord({ lat, lng }) }}
            onNomeSugerido={(nome) => { if (!novoLocalNome.trim()) setNovoLocalNome(nome) }}
            placeholder="Buscar endereço..."
          />
          <button className="px-4 py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm shrink-0">+</button>
        </form>
        <ul className="space-y-1">
          {locais.map((l) => (
            <li key={l.id} className="bg-grafite-900 border border-grafite-800 rounded-cracha px-3 py-2 text-sm">
              {editandoLocalId === l.id ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={editNome}
                    onChange={(e) => setEditNome(e.target.value)}
                    className="px-2 py-1 rounded bg-grafite-800 border border-grafite-700 sm:w-48 shrink-0"
                  />
                  <BuscaEndereco
                    valor={editEndereco}
                    onChange={setEditEndereco}
                    onEscolher={(endereco, lat, lng) => { setEditEndereco(endereco); setEditCoord({ lat, lng }) }}
                    onNomeSugerido={(nome) => { if (!editNome.trim()) setEditNome(nome) }}
                  />
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => salvarEdicaoLocal(l.id)} className="px-3 py-1 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-xs">
                      Salvar
                    </button>
                    <button onClick={() => setEditandoLocalId(null)} className="px-3 py-1 rounded-cracha bg-grafite-800 text-grafite-300 text-xs">
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className={l.ativo ? '' : 'line-through text-grafite-500'}>
                    {l.nome} — <span className="text-grafite-400">{l.endereco}</span>
                  </span>
                  <div className="flex gap-3 shrink-0 text-xs">
                    <button onClick={() => iniciarEdicaoLocal(l)} className="text-grafite-400">editar</button>
                    <button onClick={() => alternarLocalAtivo(l.id, l.ativo)} className="text-grafite-400">
                      {l.ativo ? 'desativar' : 'ativar'}
                    </button>
                    <button onClick={() => excluirLocal(l.id)} className="text-vermelho-500">excluir</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function SolicitacoesDobra() {
  const { colaborador } = useColaborador()
  const { organizacao } = useOrganizacao()
  const [solicitacoes, setSolicitacoes] = useState([])

  async function carregar() {
    const { data } = await supabase
      .from('solicitacoes_dobra')
      .select('*, colaboradores(nome), empresas(nome), funcoes(nome), eventos!inner(organizacao_id)')
      .eq('eventos.organizacao_id', organizacao.id)
      .eq('status', 'pendente')
      .order('solicitado_em')
    setSolicitacoes(data || [])
  }

  useEffect(() => { if (organizacao) carregar() }, [organizacao])

  async function decidir(id, status) {
    await supabase
      .from('solicitacoes_dobra')
      .update({ status, aprovado_por: colaborador?.id, aprovado_em: new Date().toISOString() })
      .eq('id', id)

    if (status === 'aprovado') {
      const solicitacao = solicitacoes.find((s) => s.id === id)
      if (solicitacao) {
        await supabase.from('inscricoes').insert({
          evento_id: solicitacao.evento_id,
          colaborador_id: solicitacao.colaborador_id,
          empresa_id: solicitacao.empresa_id,
          funcao_id: solicitacao.funcao_id,
          tipo: 'dobra',
        })
      }
    }

    carregar()
  }

  if (solicitacoes.length === 0) return <p className="text-grafite-400">Nenhuma solicitação de dobra pendente.</p>

  return (
    <div className="space-y-3">
      {solicitacoes.map((s) => (
        <div key={s.id} className="bg-grafite-900 border border-grafite-800 rounded-cracha p-4">
          <p className="font-semibold">{s.colaboradores?.nome}</p>
          <p className="text-sm text-grafite-400">{s.empresas?.nome} · {s.funcoes?.nome}</p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => decidir(s.id, 'aprovado')} className="px-4 py-2 rounded-cracha bg-teal-500 text-grafite-950 font-bold text-sm">
              Aprovar
            </button>
            <button onClick={() => decidir(s.id, 'recusado')} className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-300 font-semibold text-sm">
              Recusar
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

function GerenciarEquipe() {
  const { organizacao } = useOrganizacao()
  const { colaborador: euMesmo } = useColaborador()
  const [equipe, setEquipe] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [editando, setEditando] = useState(null) // colaborador sendo editado/recadastrado

  async function carregar() {
    setCarregando(true)
    const { data } = await supabase
      .from('colaboradores')
      .select('*')
      .eq('organizacao_id', organizacao.id)
      .order('nome')
    setEquipe(data || [])
    setCarregando(false)
  }

  useEffect(() => {
    if (organizacao) carregar()
  }, [organizacao])

  async function alternarAdmin(colab, tornarAdmin) {
    setErro('')
    const { error } = await supabase.rpc('definir_admin', {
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
      <EditarColaborador
        colaborador={editando}
        onVoltar={() => setEditando(null)}
        onSalvo={() => {
          setEditando(null)
          carregar()
        }}
      />
    )
  }

  if (carregando) return <p className="text-grafite-400">Carregando equipe...</p>

  return (
    <div>
      <p className="text-grafite-400 text-sm mb-4">
        Qualquer admin pode promover ou remover outros admins, editar dados e recadastrar a
        facial de qualquer colaborador — útil pra ajudar quem tem dificuldade com celular ou
        câmera. O admin principal (⭐) só pode ser removido pelo super admin.
      </p>

      {erro && <p className="text-vermelho-500 text-sm mb-4">{erro}</p>}

      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por nome, CPF ou e-mail..."
        className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-900 border border-grafite-700 text-grafite-100"
      />

      <div className="space-y-2">
        {equipe
          .filter((colab) => {
            const termo = busca.toLowerCase().trim()
            if (!termo) return true
            return (
              colab.nome?.toLowerCase().includes(termo) ||
              colab.cpf?.includes(termo.replace(/\D/g, '')) ||
              colab.email?.toLowerCase().includes(termo)
            )
          })
          .map((colab) => (
          <div
            key={colab.id}
            className="bg-grafite-900 border border-grafite-800 rounded-cracha p-4 flex flex-col sm:flex-row sm:items-center gap-3"
          >
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-10 h-10 rounded-full overflow-hidden bg-grafite-800 flex-shrink-0 flex items-center justify-center">
                {colab.foto_perfil ? (
                  <img src={colab.foto_perfil} className="w-full h-full object-cover" alt="" />
                ) : (
                  <span className="text-sm font-bold">{colab.nome?.charAt(0).toUpperCase()}</span>
                )}
              </div>

              <div className="min-w-0">
                <p className="font-semibold truncate">
                  {colab.nome} {colab.admin_principal && <span title="Admin principal">⭐</span>}
                  {colab.id === euMesmo?.id && <span className="text-grafite-500 text-xs"> (você)</span>}
                </p>
                <p className="text-xs text-grafite-400 font-tabular">
                  {formatarCPF(colab.cpf)} · {colab.role.toUpperCase()}
                </p>
              </div>
            </div>

            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => setEditando(colab)}
                className="flex-1 sm:flex-none px-3 py-2 rounded-cracha text-sm font-semibold bg-grafite-800 text-grafite-200"
              >
                Editar / recadastrar
              </button>

              {colab.role === 'admin' ? (
                <button
                  onClick={() => alternarAdmin(colab, false)}
                  disabled={colab.admin_principal}
                  className="flex-1 sm:flex-none px-3 py-2 rounded-cracha text-sm font-semibold bg-grafite-800 text-vermelho-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Remover admin
                </button>
              ) : (
                <button
                  onClick={() => alternarAdmin(colab, true)}
                  className="flex-1 sm:flex-none px-3 py-2 rounded-cracha text-sm font-semibold bg-ambar-500 text-grafite-950"
                >
                  Tornar admin
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}