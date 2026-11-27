import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useColaborador } from '../context/ColaboradorContext'

const STATUS_LABEL = {
  pendente: 'Pendente',
  em_operacao: 'Em operação',
  finalizado: 'Finalizado',
}

function paraDatetimeLocal(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatarHora(iso) {
  if (!iso) return '--:--'
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export default function Credenciamento() {
  const { orgSlug, eventoId } = useParams()
  const { colaborador } = useColaborador()
  const [evento, setEvento] = useState(null)
  const [inscritos, setInscritos] = useState([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [editando, setEditando] = useState(null) // inscricao sendo editada manualmente
  const [formEdicao, setFormEdicao] = useState({ entrada: '', saida: '', status: 'pendente' })
  const [salvandoEdicao, setSalvandoEdicao] = useState(false)

  useEffect(() => {
    carregar()
    const intervalo = setInterval(carregar, 8000)
    return () => clearInterval(intervalo)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventoId])

  async function carregar() {
    const [{ data: ev }, { data: insc }] = await Promise.all([
      supabase.from('eventos').select('*').eq('id', eventoId).single(),
      supabase
        .from('inscricoes')
        .select(`
          id, tipo,
          colaboradores ( id, nome, cpf ),
          empresas ( nome ),
          funcoes ( nome ),
          credenciamento ( id, entrada, saida, status, pulseira )
        `)
        .eq('evento_id', eventoId),
    ])

    setEvento(ev)
    setInscritos(insc || [])
    setCarregando(false)
  }

  async function registrarEntradaSaida(inscricao) {
    const cred = inscricao.credenciamento?.[0]
    const agora = new Date().toISOString()

    if (!cred) {
      await supabase.from('credenciamento').upsert({
        inscricao_id: inscricao.id,
        entrada: agora,
        status: 'em_operacao',
        metodo: 'manual',
        registrado_por: colaborador?.nome,
      }, { onConflict: 'inscricao_id' })
    } else if (!cred.entrada) {
      await supabase.from('credenciamento').upsert({
        inscricao_id: inscricao.id,
        entrada: agora, status: 'em_operacao', metodo: 'manual', registrado_por: colaborador?.nome, atualizado_em: agora,
      }, { onConflict: 'inscricao_id' })
    } else if (!cred.saida) {
      await supabase.from('credenciamento').upsert({
        inscricao_id: inscricao.id,
        saida: agora, status: 'finalizado', metodo: 'manual', registrado_por: colaborador?.nome, atualizado_em: agora,
      }, { onConflict: 'inscricao_id' })
    }

    carregar()
  }

  async function salvarPulseira(inscricao, valor) {
    const cred = inscricao.credenciamento?.[0]
    if (!cred) return // precisa registrar entrada primeiro
    await supabase.from('credenciamento').update({ pulseira: valor }).eq('id', cred.id)
  }

  function abrirEdicaoManual(inscricao) {
    const cred = inscricao.credenciamento?.[0]
    setEditando(inscricao)
    setFormEdicao({
      entrada: paraDatetimeLocal(cred?.entrada),
      saida: paraDatetimeLocal(cred?.saida),
      status: cred?.status || 'pendente',
    })
  }

  async function salvarEdicaoManual(e) {
    e.preventDefault()
    setSalvandoEdicao(true)

    const entradaIso = formEdicao.entrada ? new Date(formEdicao.entrada).toISOString() : null
    const saidaIso = formEdicao.saida ? new Date(formEdicao.saida).toISOString() : null

    const { error } = await supabase.from('credenciamento').upsert({
      inscricao_id: editando.id,
      entrada: entradaIso,
      saida: saidaIso,
      status: formEdicao.status,
      metodo: 'manual',
      registrado_por: colaborador?.nome,
      atualizado_em: new Date().toISOString(),
    }, { onConflict: 'inscricao_id' })

    setSalvandoEdicao(false)

    if (error) {
      alert('Erro ao salvar: ' + error.message)
      return
    }

    setEditando(null)
    carregar()
  }

  const filtrados = inscritos
    .filter((i) => {
      const termo = busca.toLowerCase()
      return (
        i.colaboradores?.nome?.toLowerCase().includes(termo) ||
        i.empresas?.nome?.toLowerCase().includes(termo) ||
        i.funcoes?.nome?.toLowerCase().includes(termo)
      )
    })
    .sort((a, b) => {
      const credA = a.credenciamento?.[0]
      const credB = b.credenciamento?.[0]

      // Quem já tem entrada registrada sobe pra cima da lista, com o
      // check-in mais recente primeiro — assim dá pra ver rapidinho quem
      // acabou de chegar sem precisar rolar a tela toda.
      if (credA?.entrada && !credB?.entrada) return -1
      if (!credA?.entrada && credB?.entrada) return 1
      if (credA?.entrada && credB?.entrada) {
        return new Date(credB.entrada) - new Date(credA.entrada)
      }

      return (a.colaboradores?.nome || '').localeCompare(b.colaboradores?.nome || '')
    })

  if (carregando) return <p className="text-grafite-400">Carregando...</p>

  return (
    <div>
      <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
        <Link to={`/${orgSlug}/admin`} className="text-sm text-grafite-400">← Voltar para gestão</Link>
        <Link
          to={`/${orgSlug}/admin/facial/${eventoId}`}
          className="px-4 py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm"
        >
          Entrar no modo facial deste evento
        </Link>
      </div>

      <h2 className="text-2xl mb-1">{evento?.nome}</h2>
      <p className="text-grafite-400 text-sm font-tabular mb-6">
        {new Date(evento?.data + 'T00:00:00').toLocaleDateString('pt-BR')}
      </p>

      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar nome, empresa ou função..."
        className="w-full mb-6 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
      />

      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[720px]">
          <thead>
            <tr className="text-left text-grafite-400 border-b border-grafite-800">
              <th className="py-2 pr-3">Nome</th>
              <th className="py-2 pr-3">Empresa</th>
              <th className="py-2 pr-3">Função</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 pr-3">Horário</th>
              <th className="py-2 pr-3">Pulseira</th>
              <th className="py-2 pr-3">Ação</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((insc) => {
              const cred = insc.credenciamento?.[0]
              const status = cred?.status || 'pendente'

              let textoBotao = 'Entrada'
              if (status === 'em_operacao') textoBotao = 'Saída'
              if (status === 'finalizado') textoBotao = 'Finalizado'

              return (
                <tr key={insc.id} className="border-b border-grafite-900">
                  <td className="py-2 pr-3 font-semibold">
                    {insc.colaboradores?.nome}
                    {insc.tipo === 'dobra' && <span className="ml-1 text-xs text-ambar-500">(dobra)</span>}
                  </td>
                  <td className="py-2 pr-3 text-grafite-300">{insc.empresas?.nome}</td>
                  <td className="py-2 pr-3 text-grafite-300">{insc.funcoes?.nome}</td>
                  <td className="py-2 pr-3">{STATUS_LABEL[status]}</td>
                  <td className="py-2 pr-3 font-tabular text-grafite-300">
                    {formatarHora(cred?.entrada)}
                    {cred?.saida && <> — {formatarHora(cred.saida)}</>}
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      defaultValue={cred?.pulseira || ''}
                      onBlur={(e) => salvarPulseira(insc, e.target.value)}
                      className="w-16 px-2 py-1 rounded bg-grafite-800 border border-grafite-700 font-tabular"
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex gap-2">
                      <button
                        disabled={status === 'finalizado'}
                        onClick={() => registrarEntradaSaida(insc)}
                        className="px-3 py-1.5 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-xs disabled:opacity-40"
                      >
                        {textoBotao}
                      </button>
                      <button
                        onClick={() => abrirEdicaoManual(insc)}
                        className="px-3 py-1.5 rounded-cracha bg-grafite-800 text-grafite-300 font-semibold text-xs"
                      >
                        Editar
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {editando && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={salvarEdicaoManual}
            className="w-full max-w-sm bg-grafite-900 border border-grafite-800 rounded-cracha p-6"
          >
            <h3 className="text-xl mb-1">Editar credenciamento</h3>
            <p className="text-sm text-grafite-400 mb-4">{editando.colaboradores?.nome}</p>

            <label className="block text-sm font-semibold text-grafite-200 mb-1">Entrada</label>
            <input
              type="datetime-local"
              value={formEdicao.entrada}
              onChange={(e) => setFormEdicao({ ...formEdicao, entrada: e.target.value })}
              className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100 font-tabular"
            />

            <label className="block text-sm font-semibold text-grafite-200 mb-1">Saída</label>
            <input
              type="datetime-local"
              value={formEdicao.saida}
              onChange={(e) => setFormEdicao({ ...formEdicao, saida: e.target.value })}
              className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100 font-tabular"
            />

            <label className="block text-sm font-semibold text-grafite-200 mb-1">Status</label>
            <select
              value={formEdicao.status}
              onChange={(e) => setFormEdicao({ ...formEdicao, status: e.target.value })}
              className="w-full mb-6 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
            >
              <option value="pendente">Pendente</option>
              <option value="em_operacao">Em operação</option>
              <option value="finalizado">Finalizado</option>
            </select>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setEditando(null)}
                className="flex-1 py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoEdicao}
                className="flex-1 py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
              >
                {salvandoEdicao ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}