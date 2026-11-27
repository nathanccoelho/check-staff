import { useEffect, useRef, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import * as faceapi from 'face-api.js'
import { supabase } from '../lib/supabase'
import { useFaceModels } from '../hooks/useFaceModels'
import { useOrganizacao } from '../context/OrganizacaoContext'

const LIMITE_RECONHECIMENTO = 0.42
const MARGEM_SEGURANCA = 0.12
const COOLDOWN_MS = 8000
const TEMPO_CONFIRMACAO_MS = 3000

/**
 * Totem de reconhecimento facial de um evento — fica com a câmera sempre
 * ligada, com o mesmo visual oval do cadastro facial. Quando reconhece
 * alguém, mostra uma tela de confirmação (foto, nome, ação e horário) por
 * alguns segundos, e volta sozinho a escanear pro próximo.
 *
 * IMPORTANTE sobre o loop de reconhecimento: ele roda de forma recursiva via
 * setTimeout, então qualquer coisa que ele precise ler (a base facial atual,
 * o evento atual, se está mostrando confirmação) tem que vir de uma REF,
 * nunca direto de uma variável de state fechada no momento em que o loop
 * começou — senão ele fica preso lendo dados antigos pra sempre.
 *
 * IMPORTANTE #2: abrir a câmera pode falhar de várias formas (permissão
 * negada, sem HTTPS, outro app usando a câmera...) — sem try/catch em volta
 * disso, qualquer uma dessas falhas trava tudo silenciosamente, com a tela
 * presa em "Carregando..." pra sempre, sem nenhuma mensagem de erro visível.
 */
export default function Facial() {
  const { orgSlug, eventoId: eventoIdFixo } = useParams()
  const { organizacao } = useOrganizacao()
  const { prontos, erro: erroModelos, carregar } = useFaceModels()
  const [eventos, setEventos] = useState([])
  const [eventoAtual, setEventoAtual] = useState(null)
  const [status, setStatus] = useState('Selecione um evento.')
  const [ovalCor, setOvalCor] = useState('#ffffff40')
  const [confirmacao, setConfirmacao] = useState(null) // { nome, foto, acao, horario }

  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const loopAtivoRef = useRef(false)
  const mostrandoConfirmacaoRef = useRef(false)
  const baseFacialRef = useRef([])
  const eventoAtualRef = useRef(null)
  const ultimoRef = useRef({ colaboradorId: null, em: 0 })

  useEffect(() => {
    carregar()
    if (!organizacao) return
    supabase
      .from('eventos')
      .select('*')
      .eq('organizacao_id', organizacao.id)
      .order('data', { ascending: false })
      .then(({ data }) => {
        setEventos(data || [])
        if (eventoIdFixo) {
          const alvo = (data || []).find((ev) => ev.id === eventoIdFixo)
          if (alvo) selecionarEvento(alvo)
        }
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregar, organizacao, eventoIdFixo])

  useEffect(() => {
    return () => pararCamera()
  }, [])

  useEffect(() => {
    if (erroModelos) setStatus('Erro ao carregar reconhecimento facial: ' + erroModelos.message)
  }, [erroModelos])

  async function carregarBaseFacial(eventoId) {
    const { data, error } = await supabase
      .from('inscricoes')
      .select(`
        id, tipo, colaborador_id,
        colaboradores ( nome, face_descriptor, foto_perfil ),
        credenciamento ( status )
      `)
      .eq('evento_id', eventoId)

    if (error) {
      setStatus('Erro ao carregar base facial: ' + error.message)
      return
    }

    const base = (data || [])
      .filter((i) => i.colaboradores?.face_descriptor && i.credenciamento?.[0]?.status !== 'finalizado')
      .map((i) => ({
        colaboradorId: i.colaborador_id,
        nome: i.colaboradores.nome,
        fotoPerfil: i.colaboradores.foto_perfil,
        descriptorArray: new Float32Array(i.colaboradores.face_descriptor),
      }))

    // Deduplica por pessoa — se ela tem 2 inscrições ativas (normal + dobra),
    // só precisa de UMA entrada na base pra reconhecimento facial (o
    // descritor é o mesmo). Isso evita o bug de "achar" duas pessoas
    // idênticas e recusar por segurança quando na verdade é a mesma pessoa.
    const porPessoa = new Map()
    base.forEach((p) => porPessoa.set(p.colaboradorId, p))

    baseFacialRef.current = Array.from(porPessoa.values())
    return baseFacialRef.current.length
  }

  async function selecionarEvento(evento) {
    setEventoAtual(evento)
    eventoAtualRef.current = evento
    setStatus('Carregando base facial...')

    try {
      const quantos = await carregarBaseFacial(evento.id)

      setStatus('Abrindo câmera...')
      await iniciarCamera()

      setStatus(
        quantos > 0
          ? 'Posicione o rosto no oval.'
          : 'Câmera ativa, mas ninguém com facial cadastrada está inscrito nesse evento ainda.'
      )
      loopAtivoRef.current = true
      loopReconhecimento()
    } catch (e) {
      setStatus('Erro ao iniciar: ' + e.message)
    }
  }

  async function iniciarCamera() {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 } },
      audio: false,
    })
    streamRef.current = stream
    if (videoRef.current) {
      videoRef.current.srcObject = stream
      await new Promise((r) => { videoRef.current.onloadedmetadata = r })
    }
  }

  function pararCamera() {
    loopAtivoRef.current = false
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  function encontrarMelhorMatch(descriptorAtual) {
    let melhor = null, menorDist = 999
    let segundo = null, segundaDist = 999

    baseFacialRef.current.forEach((pessoa) => {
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

  async function loopReconhecimento() {
    if (!loopAtivoRef.current || !videoRef.current) return

    // Enquanto a tela de confirmação estiver na tela, não analisa frame
    // nenhum — só fica esperando ela sumir sozinha.
    if (mostrandoConfirmacaoRef.current) {
      setTimeout(loopReconhecimento, 300)
      return
    }

    if (videoRef.current.readyState < 2 || !videoRef.current.videoWidth) {
      setTimeout(loopReconhecimento, 300)
      return
    }

    try {
      const deteccao = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 }))
        .withFaceLandmarks()
        .withFaceDescriptor()

      if (deteccao) {
        setOvalCor('#facc15')
        setStatus('Rosto detectado, verificando...')

        // Pequena pausa de propósito — dá a sensação de "reconhecendo" em vez
        // de decidir instantaneamente, e evita feedback nervoso/piscando.
        await new Promise((r) => setTimeout(r, 400))
        if (!loopAtivoRef.current || mostrandoConfirmacaoRef.current) return

        const pessoa = encontrarMelhorMatch(deteccao.descriptor)

        if (pessoa) {
          setOvalCor('#22c55e')
          setStatus(`✅ ${pessoa.nome} reconhecido! Mantenha a posição...`)

          // Confirmação com espera: só registra de verdade depois de manter
          // o rosto reconhecido por mais alguns segundos. Sem isso, um
          // reconhecimento rápido demais registrava entrada e, no ciclo
          // seguinte (ainda com a pessoa na frente), já registrava a saída
          // em sequência — rápido demais pra ser intencional.
          let mantevePosicao = true
          for (let i = 2; i >= 1; i--) {
            await new Promise((r) => setTimeout(r, 1000))
            if (!loopAtivoRef.current) return

            const novaDeteccao = await faceapi
              .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 }))
              .withFaceLandmarks()
              .withFaceDescriptor()

            const aindaEhAPessoa =
              novaDeteccao && encontrarMelhorMatch(novaDeteccao.descriptor)?.colaboradorId === pessoa.colaboradorId

            if (!aindaEhAPessoa) { mantevePosicao = false; break }
            if (i > 1) setStatus(`✅ ${pessoa.nome} — mantenha a posição, ${i - 1}s...`)
          }

          if (mantevePosicao) {
            await registrar(pessoa)
          } else {
            setOvalCor('#facc15')
            setStatus('Perdeu o rosto — tenta de novo.')
            setTimeout(() => { if (!mostrandoConfirmacaoRef.current) setOvalCor('#ffffff40') }, 1000)
          }
        } else if (baseFacialRef.current.length > 0) {
          setOvalCor('#ef4444')
          setStatus('Não reconhecido.')
          setTimeout(() => {
            if (!mostrandoConfirmacaoRef.current) setOvalCor('#ffffff40')
          }, 1200)
        }
      } else {
        setOvalCor('#ffffff40')
        if (baseFacialRef.current.length > 0) setStatus('Posicione o rosto no oval.')
      }
    } catch (e) {
      setStatus('Erro na detecção: ' + e.message)
    }

    if (loopAtivoRef.current) setTimeout(loopReconhecimento, 700)
  }

  function mostrarConfirmacao(pessoa, acao) {
    mostrandoConfirmacaoRef.current = true
    setConfirmacao({
      nome: pessoa.nome,
      foto: pessoa.fotoPerfil,
      acao,
      horario: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    })

    setTimeout(() => {
      mostrandoConfirmacaoRef.current = false
      setConfirmacao(null)
      setOvalCor('#ffffff40')
      setStatus('Posicione o rosto no oval.')
    }, TEMPO_CONFIRMACAO_MS)
  }

  async function registrar(pessoa) {
    const agora = Date.now()
    if (ultimoRef.current.colaboradorId === pessoa.colaboradorId && agora - ultimoRef.current.em < COOLDOWN_MS) return
    ultimoRef.current = { colaboradorId: pessoa.colaboradorId, em: agora }

    // Busca na hora (não usa cache) todas as inscrições ativas dessa pessoa
    // nesse evento, pra decidir certo entre "registrar entrada" e
    // "registrar saída" — inclusive quando ela tem uma dobra aprovada.
    const { data: inscricoes } = await supabase
      .from('inscricoes')
      .select('id, tipo, criado_em, credenciamento ( id, entrada, saida, status )')
      .eq('evento_id', eventoAtualRef.current.id)
      .eq('colaborador_id', pessoa.colaboradorId)
      .order('tipo', { ascending: true }) // 'dobra' vem depois de 'normal' alfabeticamente
      .order('criado_em', { ascending: true })

    const lista = inscricoes || []
    const nowIso = new Date().toISOString()

    // 1) Tem alguma inscrição já com entrada e sem saída? Registra a saída.
    const emAndamento = lista.find((i) => {
      const cred = i.credenciamento?.[0]
      return cred?.entrada && !cred.saida
    })

    if (emAndamento) {
      const { error } = await supabase.from('credenciamento').upsert({
        inscricao_id: emAndamento.id, saida: nowIso, status: 'finalizado', metodo: 'facial',
      }, { onConflict: 'inscricao_id' })

      if (error) {
        setOvalCor('#ef4444')
        setStatus('Erro ao registrar saída: ' + error.message)
        return
      }

      mostrarConfirmacao(pessoa, emAndamento.tipo === 'dobra' ? 'Saída registrada (dobra)' : 'Saída registrada')
      await carregarBaseFacial(eventoAtualRef.current.id)
      return
    }

    // 2) Senão, pega a próxima inscrição pendente (normal antes da dobra)
    // que ainda não teve entrada registrada.
    const pendente = lista.find((i) => !i.credenciamento?.[0]?.entrada)

    if (pendente) {
      const { error } = await supabase.from('credenciamento').upsert({
        inscricao_id: pendente.id, entrada: nowIso, status: 'em_operacao', metodo: 'facial', registrado_por: 'Totem Facial',
      }, { onConflict: 'inscricao_id' })

      if (error) {
        setOvalCor('#ef4444')
        setStatus('Erro ao registrar entrada: ' + error.message)
        return
      }

      mostrarConfirmacao(pessoa, pendente.tipo === 'dobra' ? 'Entrada registrada (dobra)' : 'Entrada registrada')
      await carregarBaseFacial(eventoAtualRef.current.id)
      return
    }

    // 3) Nada pendente — já finalizou tudo que tinha pra fazer nesse evento.
    mostrarConfirmacao(pessoa, 'Tudo já finalizado')
    await carregarBaseFacial(eventoAtualRef.current.id)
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

      <div className="relative w-full max-w-xs rounded-cracha overflow-hidden bg-grafite-950 border border-grafite-700 mb-4" style={{ height: '380px' }}>
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-cover"
          style={{ transform: 'scaleX(-1)' }}
        />
        <div
          className="absolute inset-0"
          style={{ background: 'radial-gradient(ellipse 58% 72% at 50% 42%, transparent 55%, rgba(0,0,0,0.82) 100%)' }}
        />
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 300 380" preserveAspectRatio="none">
          <ellipse
            cx="150" cy="175" rx="95" ry="118"
            fill="none" stroke={ovalCor} strokeWidth="2.5"
            style={{
              transition: 'stroke 0.3s',
              filter: ovalCor === '#22c55e' ? 'drop-shadow(0 0 10px #22c55e)' : 'none',
            }}
          />
        </svg>

        {!confirmacao && (
          <div className="absolute bottom-3 left-0 right-0 text-center px-4">
            <p className="text-sm font-semibold text-grafite-100" style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}>
              {status}
            </p>
          </div>
        )}

        {confirmacao && (
          <div className="absolute inset-0 bg-grafite-950 flex flex-col items-center justify-center gap-2 text-center px-4">
            <div className="w-16 h-16 rounded-full overflow-hidden bg-grafite-800 mb-2 flex items-center justify-center">
              {confirmacao.foto ? (
                <img src={confirmacao.foto} className="w-full h-full object-cover" alt="" />
              ) : (
                <span className="text-xl font-bold text-grafite-500">{confirmacao.nome?.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <p className="font-bold text-lg">{confirmacao.nome}</p>
            <p className="text-teal-400 font-semibold">{confirmacao.acao}</p>
            <p className="text-grafite-400 text-sm font-tabular">{confirmacao.horario}</p>
          </div>
        )}
      </div>

      {eventoIdFixo ? (
        <Link
          to={`/${orgSlug}/admin/credenciamento/${eventoIdFixo}`}
          className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-300 font-semibold"
        >
          ← Voltar pro credenciamento
        </Link>
      ) : (
        <button
          onClick={() => { pararCamera(); setEventoAtual(null) }}
          className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-300 font-semibold"
        >
          Trocar evento
        </button>
      )}
    </div>
  )
}