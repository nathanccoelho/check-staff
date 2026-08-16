import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useColaborador } from '../context/ColaboradorContext'
import { useOrganizacao } from '../context/OrganizacaoContext'

const ABAS = ['eventos', 'criar-evento', 'empresas-funcoes', 'dobras']

export default function Admin() {
  const [aba, setAba] = useState('eventos')

  return (
    <div>
      <h2 className="text-2xl mb-6">Admin</h2>

      <div className="flex gap-2 mb-6 flex-wrap">
        {ABAS.map((a) => (
          <button
            key={a}
            onClick={() => setAba(a)}
            className={`px-4 py-2 rounded-cracha text-sm font-semibold ${
              aba === a ? 'bg-ambar-500 text-grafite-950' : 'bg-grafite-800 text-grafite-300'
            }`}
          >
            {a.replace('-', ' ')}
          </button>
        ))}
      </div>

      {aba === 'eventos' && <GerenciarEventos />}
      {aba === 'criar-evento' && <CriarEvento />}
      {aba === 'empresas-funcoes' && <EmpresasFuncoes />}
      {aba === 'dobras' && <SolicitacoesDobra />}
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
  const [local, setLocal] = useState('')
  const [mensagem, setMensagem] = useState(null)

  async function handleSubmit(e) {
    e.preventDefault()
    setMensagem(null)

    const { error } = await supabase.from('eventos').insert({
      organizacao_id: organizacao.id,
      nome,
      data,
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      local,
      criado_por: colaborador?.id,
    })

    if (error) {
      setMensagem({ tipo: 'erro', texto: error.message })
      return
    }

    setMensagem({ tipo: 'ok', texto: 'Evento criado com sucesso!' })
    setNome(''); setData(''); setHoraInicio(''); setHoraFim(''); setLocal('')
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
        <input value={local} onChange={(e) => setLocal(e.target.value)} required
          className="w-full px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700" />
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
  const [novaEmpresa, setNovaEmpresa] = useState('')
  const [novaFuncao, setNovaFuncao] = useState('')

  async function carregar() {
    const [{ data: emp }, { data: func }] = await Promise.all([
      supabase.from('empresas').select('*').eq('organizacao_id', organizacao.id).order('nome'),
      supabase.from('funcoes').select('*').eq('organizacao_id', organizacao.id).order('nome'),
    ])
    setEmpresas(emp || [])
    setFuncoes(func || [])
  }

  useEffect(() => { if (organizacao) carregar() }, [organizacao])

  async function adicionarEmpresa(e) {
    e.preventDefault()
    if (!novaEmpresa.trim()) return
    await supabase.from('empresas').insert({ organizacao_id: organizacao.id, nome: novaEmpresa.trim().toUpperCase() })
    setNovaEmpresa('')
    carregar()
  }

  async function adicionarFuncao(e) {
    e.preventDefault()
    if (!novaFuncao.trim()) return
    await supabase.from('funcoes').insert({ organizacao_id: organizacao.id, nome: novaFuncao.trim().toUpperCase() })
    setNovaFuncao('')
    carregar()
  }

  async function alternarAtiva(tabela, id, ativa) {
    await supabase.from(tabela).update({ ativa: !ativa }).eq('id', id)
    carregar()
  }

  return (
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
            <li key={emp.id} className="flex items-center justify-between bg-grafite-900 border border-grafite-800 rounded-cracha px-3 py-2 text-sm">
              <span className={emp.ativa ? '' : 'line-through text-grafite-500'}>{emp.nome}</span>
              <button onClick={() => alternarAtiva('empresas', emp.id, emp.ativa)} className="text-xs text-grafite-400">
                {emp.ativa ? 'desativar' : 'ativar'}
              </button>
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
            <li key={f.id} className="flex items-center justify-between bg-grafite-900 border border-grafite-800 rounded-cracha px-3 py-2 text-sm">
              <span className={f.ativa ? '' : 'line-through text-grafite-500'}>{f.nome}</span>
              <button onClick={() => alternarAtiva('funcoes', f.id, f.ativa)} className="text-xs text-grafite-400">
                {f.ativa ? 'desativar' : 'ativar'}
              </button>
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
