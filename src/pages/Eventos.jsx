import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useColaborador } from '../context/ColaboradorContext'
import { useOrganizacao } from '../context/OrganizacaoContext'

export default function Eventos() {
  const { colaborador } = useColaborador()
  const { organizacao } = useOrganizacao()
  const [eventos, setEventos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [eventoSelecionado, setEventoSelecionado] = useState(null)
  const [empresas, setEmpresas] = useState([])
  const [funcoes, setFuncoes] = useState([])
  const [empresaId, setEmpresaId] = useState('')
  const [funcaoId, setFuncaoId] = useState('')
  const [mensagem, setMensagem] = useState(null)
  const [confirmando, setConfirmando] = useState(false)

  useEffect(() => {
    if (!organizacao) return
    carregarEventos()
    carregarListasMestras()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizacao])

  async function carregarEventos() {
    setCarregando(true)
    const hoje = new Date().toISOString().slice(0, 10)

    const { data, error } = await supabase
      .from('eventos')
      .select('*')
      .eq('organizacao_id', organizacao.id)
      .gte('data', hoje)
      .order('data', { ascending: true })

    if (!error) setEventos(data || [])
    setCarregando(false)
  }

  async function carregarListasMestras() {
    const [{ data: emp }, { data: func }] = await Promise.all([
      supabase.from('empresas').select('*').eq('organizacao_id', organizacao.id).eq('ativa', true).order('nome'),
      supabase.from('funcoes').select('*').eq('organizacao_id', organizacao.id).eq('ativa', true).order('nome'),
    ])
    setEmpresas(emp || [])
    setFuncoes(func || [])
  }

  function abrirInscricao(evento) {
    setEventoSelecionado(evento)
    setEmpresaId('')
    setFuncaoId('')
    setMensagem(null)
  }

  async function confirmarInscricao(e) {
    e.preventDefault()
    setMensagem(null)

    if (!colaborador) {
      setMensagem({
        tipo: 'erro',
        texto: 'Você precisa ter um cadastro de colaborador nesta organização pra se inscrever em eventos.',
      })
      return
    }

    if (!empresaId || !funcaoId) return

    setConfirmando(true)

    const { error } = await supabase.from('inscricoes').insert({
      evento_id: eventoSelecionado.id,
      colaborador_id: colaborador.id,
      empresa_id: empresaId,
      funcao_id: funcaoId,
      tipo: 'normal',
    })

    setConfirmando(false)

    if (error) {
      if (error.code === '23505') {
        setMensagem({ tipo: 'aviso', texto: 'Você já está inscrito neste evento.' })
      } else {
        setMensagem({ tipo: 'erro', texto: 'Erro ao inscrever: ' + error.message })
      }
      return
    }

    setMensagem({ tipo: 'ok', texto: 'Inscrição realizada com sucesso!' })
    setTimeout(() => setEventoSelecionado(null), 1200)
  }

  if (carregando) return <p className="text-grafite-400">Carregando eventos...</p>

  return (
    <div>
      <h2 className="text-2xl mb-6">Eventos disponíveis</h2>

      {eventos.length === 0 && (
        <p className="text-grafite-400">Nenhum evento disponível no momento.</p>
      )}

      <div className="space-y-3">
        {eventos.map((ev) => (
          <div
            key={ev.id}
            className="flex items-center justify-between gap-4 bg-grafite-900 border border-grafite-800 rounded-cracha p-4"
          >
            <div>
              <p className="font-semibold text-grafite-100">{ev.nome}</p>
              <p className="text-sm text-grafite-400 font-tabular">
                {new Date(ev.data + 'T00:00:00').toLocaleDateString('pt-BR')} · {ev.hora_inicio.slice(0, 5)} às{' '}
                {ev.hora_fim.slice(0, 5)} · {ev.local}
              </p>
            </div>
            <button
              onClick={() => abrirInscricao(ev)}
              className="shrink-0 px-4 py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm"
            >
              Inscrever-se
            </button>
          </div>
        ))}
      </div>

      {eventoSelecionado && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={confirmarInscricao}
            className="w-full max-w-sm bg-grafite-900 border border-grafite-800 rounded-cracha p-6"
          >
            <h3 className="text-xl mb-4">Inscrever-se em {eventoSelecionado.nome}</h3>

            <label className="block text-sm font-semibold text-grafite-200 mb-1">Empresa</label>
            <select
              value={empresaId}
              onChange={(e) => setEmpresaId(e.target.value)}
              required
              className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
            >
              <option value="">-- Selecione --</option>
              {empresas.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.nome}</option>
              ))}
            </select>

            <label className="block text-sm font-semibold text-grafite-200 mb-1">Função</label>
            <select
              value={funcaoId}
              onChange={(e) => setFuncaoId(e.target.value)}
              required
              className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
            >
              <option value="">-- Selecione --</option>
              {funcoes.map((f) => (
                <option key={f.id} value={f.id}>{f.nome}</option>
              ))}
            </select>

            {mensagem && (
              <p className={`text-sm mb-4 ${mensagem.tipo === 'ok' ? 'text-teal-400' : mensagem.tipo === 'aviso' ? 'text-ambar-400' : 'text-vermelho-500'}`}>
                {mensagem.texto}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setEventoSelecionado(null)}
                className="flex-1 py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={confirmando}
                className="flex-1 py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
              >
                {confirmando ? 'Confirmando...' : 'Confirmar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}