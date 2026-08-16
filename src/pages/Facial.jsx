import { useEffect, useRef, useState, useCallback } from 'react'
import * as faceapi from 'face-api.js'
import { supabase } from '../lib/supabase'
import { useFaceModels } from '../hooks/useFaceModels'
import { useOrganizacao } from '../context/OrganizacaoContext'

const LIMITE_RECONHECIMENTO = 0.42
const MARGEM_SEGURANCA = 0.12

export default function Facial() {
  const { organizacao } = useOrganizacao()
  const { prontos, carregar } = useFaceModels()
  const [eventos, setEventos] = useState([])
  const [eventoAtual, setEventoAtual] = useState(null)
  const [baseFacial, setBaseFacial] = useState([])
  const [status, setStatus] = useState('Selecione um evento.')
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const loopAtivoRef = useRef(false)
  const ultimoRef = useRef({ inscricaoId: null, em: 0 })

  useEffect(() => {
    carregar()
    if (!organizacao) return
    supabase
      .from('eventos')
      .select('*')
      .eq('organizacao_id', organizacao.id)
      .order('data', { ascending: false })
      .then(({ data }) => setEventos(data || []))
  }, [carregar, organizacao])

  useEffect(() => {
    return () => pararCamera()
  }, [])

  async function carregarBaseFacial(eventoId) {
    const { data } = await supabase
      .from('inscricoes')
      .select(`
        id, colaboradores ( nome, face_descriptor ),
        credenciamento ( status )
      `)
      .eq('evento_id', eventoId)

    const base = (data || [])
      .filter((i) => i.colaboradores?.face_descriptor && i.credenciamento?.[0]?.status !== 'finalizado')
      .map((i) => ({
        inscricaoId: i.id,
        nome: i.colaboradores.nome,
        descriptorArray: new Float32Array(i.colaboradores.face_descriptor),
      }))

    setBaseFacial(base)
  }

  async function selecionarEvento(evento) {
    setEventoAtual(evento)
    setStatus('Carregando base facial...')
    await carregarBaseFacial(evento.id)
    await iniciarCamera()
    setStatus('Câmera ativa. Posicione o rosto.')
    loopAtivoRef.current = true
    loopReconhecimento()
  }

  async function iniciarCamera() {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false })
    streamRef.current = stream
    if (videoRef.current) videoRef.current.srcObject = stream
  }

  function pararCamera() {
    loopAtivoRef.current = false
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  function encontrarMelhorMatch(descriptorAtual) {
    let melhor = null, menorDist = 999
    let segundo = null, segundaDist = 999

    baseFacial.forEach((pessoa) => {
      const dist = faceapi.euclideanDistance(descriptorAtual, pessoa.descriptorArray)
      if (dist < menorDist) {
        segundaDist = menorDist; segundo = melhor
        menorDist = dist; melhor = pessoa
      } else if (dist < segundaDist) {
        segundaDist = dist; segundo = pessoa
      }
    })

    if (!melhor || menorDist > LIMITE_RECONHECIMENTO) return null
    if (segundo && segundaDist - menorDist < MARGEM_SEGURANCA) return null
    return melhor
  }

  const loopReconhecimento = useCallback(async () => {
    if (!loopAtivoRef.current || !videoRef.current) return

    try {
      const deteccao = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))
        .withFaceLandmarks()
        .withFaceDescriptor()

      if (deteccao) {
        const pessoa = encontrarMelhorMatch(deteccao.descriptor)
        if (pessoa) await registrar(pessoa)
        else setStatus('Não reconhecido.')
      }
    } catch (e) {
      console.error(e)
    }

    if (loopAtivoRef.current) setTimeout(loopReconhecimento, 700)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseFacial])

  async function registrar(pessoa) {
    const agora = Date.now()
    if (ultimoRef.current.inscricaoId === pessoa.inscricaoId && agora - ultimoRef.current.em < 8000) return
    ultimoRef.current = { inscricaoId: pessoa.inscricaoId, em: agora }

    const { data: credExistente } = await supabase
      .from('credenciamento')
      .select('*')
      .eq('inscricao_id', pessoa.inscricaoId)
      .maybeSingle()

    const nowIso = new Date().toISOString()

    if (!credExistente) {
      await supabase.from('credenciamento').insert({
        inscricao_id: pessoa.inscricaoId, entrada: nowIso, status: 'em_operacao', metodo: 'facial', registrado_por: 'Totem Facial',
      })
      setStatus(`${pessoa.nome} — entrada registrada.`)
    } else if (!credExistente.entrada) {
      await supabase.from('credenciamento').update({ entrada: nowIso, status: 'em_operacao', metodo: 'facial' }).eq('id', credExistente.id)
      setStatus(`${pessoa.nome} — entrada registrada.`)
    } else if (!credExistente.saida) {
      await supabase.from('credenciamento').update({ saida: nowIso, status: 'finalizado', metodo: 'facial' }).eq('id', credExistente.id)
      setStatus(`${pessoa.nome} — saída registrada.`)
    } else {
      setStatus(`${pessoa.nome} já está finalizado.`)
    }

    await carregarBaseFacial(eventoAtual.id)
  }

  if (!eventoAtual) {
    return (
      <div>
        <h2 className="text-2xl mb-6">Selecionar evento</h2>
        <div className="space-y-2">
          {eventos.map((ev) => (
            <button
              key={ev.id}
              onClick={() => selecionarEvento(ev)}
              className="w-full text-left px-4 py-3 rounded-cracha bg-grafite-900 border border-grafite-800 hover:border-ambar-500"
            >
              {ev.nome} — {new Date(ev.data + 'T00:00:00').toLocaleDateString('pt-BR')}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center">
      <h2 className="text-2xl mb-4">{eventoAtual.nome}</h2>

      <div className="w-full max-w-xs rounded-cracha overflow-hidden bg-grafite-900 border border-grafite-700 mb-4">
        <video ref={videoRef} autoPlay muted playsInline className="w-full block" style={{ transform: 'scaleX(-1)' }} />
      </div>

      <p className="text-center font-semibold mb-6">{status}</p>

      <button
        onClick={() => { pararCamera(); setEventoAtual(null) }}
        className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-300 font-semibold"
      >
        Trocar evento
      </button>
    </div>
  )
}
