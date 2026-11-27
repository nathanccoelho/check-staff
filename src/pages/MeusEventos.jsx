import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useColaborador } from '../context/ColaboradorContext'

const STATUS_LABEL = {
  pendente: 'Pendente',
  em_operacao: 'Em operação',
  finalizado: 'Finalizado',
}

export default function MeusEventos() {
  const { colaborador } = useColaborador()
  const [inscricoes, setInscricoes] = useState([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (colaborador) carregar()
    else setCarregando(false)
  }, [colaborador])

  async function carregar() {
    setCarregando(true)

    const { data, error } = await supabase
      .from('inscricoes')
      .select(`
        id, tipo,
        eventos ( nome, data, hora_inicio, hora_fim, local ),
        empresas ( nome ),
        funcoes ( nome ),
        credenciamento ( status, entrada, saida )
      `)
      .eq('colaborador_id', colaborador.id)
      .order('criado_em', { ascending: false })

    if (!error) setInscricoes(data || [])
    setCarregando(false)
  }

  if (carregando) return <p className="text-grafite-400">Carregando seus eventos...</p>

  return (
    <div>
      <h2 className="text-2xl mb-6">Meus eventos inscritos</h2>

      {inscricoes.length === 0 && (
        <p className="text-grafite-400">Você ainda não está inscrito em nenhum evento.</p>
      )}

      <div className="space-y-3">
        {inscricoes.map((insc) => {
          const cred = insc.credenciamento?.[0]
          const status = cred?.status || 'pendente'

          return (
            <div key={insc.id} className="bg-grafite-900 border border-grafite-800 rounded-cracha p-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="font-semibold text-grafite-100">
                  {insc.eventos?.nome}
                  {insc.tipo === 'dobra' && (
                    <span className="ml-2 text-xs bg-ambar-500 text-grafite-950 px-2 py-0.5 rounded-full font-bold">
                      DOBRA
                    </span>
                  )}
                </p>
                <span
                  className={`text-xs font-bold px-2 py-1 rounded-full ${
                    status === 'em_operacao'
                      ? 'bg-teal-500 text-grafite-950'
                      : status === 'finalizado'
                      ? 'bg-grafite-700 text-grafite-200'
                      : 'bg-grafite-800 text-grafite-300'
                  }`}
                >
                  {STATUS_LABEL[status]}
                </span>
              </div>

              <p className="text-sm text-grafite-400 font-tabular mt-1">
                {new Date(insc.eventos?.data + 'T00:00:00').toLocaleDateString('pt-BR')} ·{' '}
                {insc.eventos?.hora_inicio?.slice(0, 5)} às {insc.eventos?.hora_fim?.slice(0, 5)} · {insc.eventos?.local}
              </p>

              <p className="text-sm text-grafite-300 mt-2">
                {insc.empresas?.nome} · {insc.funcoes?.nome}
              </p>

              {(cred?.entrada || cred?.saida) && (
                <p className="text-xs text-grafite-400 font-tabular mt-2">
                  {cred.entrada && `Entrada: ${new Date(cred.entrada).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
                  {cred.saida && ` · Saída: ${new Date(cred.saida).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}