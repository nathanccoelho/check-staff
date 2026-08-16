import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useColaborador } from '../context/ColaboradorContext'

const STATUS_LABEL = {
  pendente: 'Pendente',
  em_operacao: 'Em operação',
  finalizado: 'Finalizado',
}

export default function Credenciamento() {
  const { orgSlug, eventoId } = useParams()
  const { colaborador } = useColaborador()
  const [evento, setEvento] = useState(null)
  const [inscritos, setInscritos] = useState([])
  const [busca, setBusca] = useState('')
  const [carregando, setCarregando] = useState(true)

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
      await supabase.from('credenciamento').insert({
        inscricao_id: inscricao.id,
        entrada: agora,
        status: 'em_operacao',
        metodo: 'manual',
        registrado_por: colaborador?.nome,
      })
    } else if (!cred.entrada) {
      await supabase.from('credenciamento').update({
        entrada: agora, status: 'em_operacao', metodo: 'manual', registrado_por: colaborador?.nome, atualizado_em: agora,
      }).eq('id', cred.id)
    } else if (!cred.saida) {
      await supabase.from('credenciamento').update({
        saida: agora, status: 'finalizado', metodo: 'manual', registrado_por: colaborador?.nome, atualizado_em: agora,
      }).eq('id', cred.id)
    }

    carregar()
  }

  async function salvarPulseira(inscricao, valor) {
    const cred = inscricao.credenciamento?.[0]
    if (!cred) return // precisa registrar entrada primeiro
    await supabase.from('credenciamento').update({ pulseira: valor }).eq('id', cred.id)
  }

  const filtrados = inscritos.filter((i) => {
    const termo = busca.toLowerCase()
    return (
      i.colaboradores?.nome?.toLowerCase().includes(termo) ||
      i.empresas?.nome?.toLowerCase().includes(termo) ||
      i.funcoes?.nome?.toLowerCase().includes(termo)
    )
  })

  if (carregando) return <p className="text-grafite-400">Carregando...</p>

  return (
    <div>
      <Link to={`/${orgSlug}/admin`} className="text-sm text-grafite-400 mb-4 inline-block">← Voltar para admin</Link>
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
                  <td className="py-2 pr-3">
                    <input
                      defaultValue={cred?.pulseira || ''}
                      onBlur={(e) => salvarPulseira(insc, e.target.value)}
                      className="w-16 px-2 py-1 rounded bg-grafite-800 border border-grafite-700 font-tabular"
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <button
                      disabled={status === 'finalizado'}
                      onClick={() => registrarEntradaSaida(insc)}
                      className="px-3 py-1.5 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-xs disabled:opacity-40"
                    >
                      {textoBotao}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
