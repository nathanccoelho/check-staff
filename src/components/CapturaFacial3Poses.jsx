import { useEffect, useRef, useState } from 'react'
import * as faceapi from 'face-api.js'
import { useFaceModels } from '../hooks/useFaceModels'

const POSES = ['frente', 'direita', 'esquerda']

function calcularBrilho(video) {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')
  ctx.drawImage(video, 0, 0, 64, 64)
  const data = ctx.getImageData(0, 0, 64, 64).data
  let soma = 0
  for (let i = 0; i < data.length; i += 4) soma += (data[i] + data[i + 1] + data[i + 2]) / 3
  return soma / (data.length / 4)
}

function calcularAbertura(pontos) {
  const v1 = Math.abs(pontos[1].y - pontos[5].y)
  const v2 = Math.abs(pontos[2].y - pontos[4].y)
  const h = Math.abs(pontos[0].x - pontos[3].x)
  return (v1 + v2) / (2 * h)
}

/**
 * Cadastro facial contínuo — mesmo comportamento e visual do ClockinApp:
 * oval com vinheta, a câmera fica lendo sozinha e avança de pose em pose
 * (frente → direita → esquerda) sem parar pra confirmar nada no meio.
 * Só no final mostra a foto capturada com "Confirmar" / "Refazer".
 *
 * onConcluir(descriptor, fotoFrenteBase64) só é chamado quando o usuário
 * confirma a foto na tela final.
 */
export default function CapturaFacial3Poses({ onConcluir, onCancelar, enviando }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const loopAtivoRef = useRef(false)
  const capturedRef = useRef(false)
  const poseAtualRef = useRef('frente')
  const descriptorFrontalRef = useRef(null)
  const fotoFrontalRef = useRef(null)
  const { prontos, erro: erroModelos, carregar } = useFaceModels()

  const [poseAtual, setPoseAtual] = useState('frente')
  const [faceStatus, setFaceStatus] = useState('idle') // 'idle' | 'capturado'
  const [facePreview, setFacePreview] = useState(null)
  const [faceMsg, setFaceMsg] = useState('Carregando reconhecimento facial...')
  const [faceMsgCor, setFaceMsgCor] = useState('#aaa')
  const [ovalCor, setOvalCor] = useState('#ffffff40')

  useEffect(() => {
    carregar()
  }, [carregar])

  useEffect(() => {
    if (erroModelos) {
      setFaceMsg('Erro ao carregar reconhecimento facial: ' + erroModelos.message)
      setFaceMsgCor('#ef4444')
    }
  }, [erroModelos])

  useEffect(() => {
    if (!prontos) return
    iniciarCamera()
    return () => {
      loopAtivoRef.current = false
      pararCamera()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prontos])

  async function iniciarCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 } },
        audio: false,
      })
      streamRef.current = stream

      // Pequena espera + aguardar onloadedmetadata: em celulares o primeiro
      // frame demora um instante a mais, e tentar detectar antes disso
      // sempre falha silenciosamente.
      await new Promise((r) => setTimeout(r, 150))
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await new Promise((r) => {
          videoRef.current.onloadedmetadata = r
        })
      }

      setFaceMsg('Posicione seu rosto dentro do oval')
      setFaceMsgCor('white')
      loopAtivoRef.current = true
      loopFacial()
    } catch (e) {
      setFaceMsg('Erro ao abrir câmera: ' + e.message)
      setFaceMsgCor('#ef4444')
    }
  }

  function pararCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  async function loopFacial() {
    if (!loopAtivoRef.current) return
    await analisarFrame()
    if (loopAtivoRef.current) setTimeout(loopFacial, 600)
  }

  async function analisarFrame() {
    if (capturedRef.current) return
    const video = videoRef.current
    if (!video || video.readyState < 2) return

    const det = await faceapi
      .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
      .withFaceLandmarks()
      .withFaceDescriptor()

    if (!det) {
      setOvalCor('#ffffff40')
      setFaceMsg('Posicione seu rosto dentro do oval')
      setFaceMsgCor('#aaa')
      return
    }

    const todos = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
    if (todos.length > 1) {
      setOvalCor('#ef4444')
      setFaceMsg('Mais de um rosto na câmera — fique sozinho')
      setFaceMsgCor('#ef4444')
      return
    }

    const { box } = det.detection
    const vw = video.videoWidth
    const vh = video.videoHeight
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const pose = poseAtualRef.current
    const larguraMinima = pose === 'frente' ? 0.28 : 0.18

    if (box.width < vw * larguraMinima) {
      setOvalCor('#facc15')
      setFaceMsg('Aproxime mais o rosto')
      setFaceMsgCor('#facc15')
      return
    }

    if (cx < vw * 0.2 || cx > vw * 0.8 || cy < vh * 0.15 || cy > vh * 0.85) {
      setOvalCor('#facc15')
      setFaceMsg('Centralize o rosto no oval')
      setFaceMsgCor('#facc15')
      return
    }

    if (calcularBrilho(video) < 60) {
      setOvalCor('#facc15')
      setFaceMsg('Ambiente escuro — melhore a iluminação')
      setFaceMsgCor('#facc15')
      return
    }

    const nariz = det.landmarks.getNose()
    const nxRelativo = (nariz[3].x - box.x) / box.width

    // ── Passo 1: olhando de frente ──
    if (pose === 'frente') {
      const olhoE = det.landmarks.getLeftEye()
      const olhoD = det.landmarks.getRightEye()

      if (calcularAbertura(olhoE) < 0.18 || calcularAbertura(olhoD) < 0.18) {
        setOvalCor('#facc15')
        setFaceMsg('Abra bem os olhos')
        setFaceMsgCor('#facc15')
        return
      }

      if (nxRelativo < 0.33 || nxRelativo > 0.67) {
        setOvalCor('#facc15')
        setFaceMsg('Olhe diretamente para a câmera')
        setFaceMsgCor('#facc15')
        return
      }

      setOvalCor('#22c55e')
      setFaceMsg('Perfeito! Mantendo posição...')
      setFaceMsgCor('#22c55e')
      await new Promise((r) => setTimeout(r, 1000))
      if (capturedRef.current || poseAtualRef.current !== 'frente') return

      // Guarda o descritor e a foto de frente — é essa foto que vira a foto
      // de perfil, e é esse descritor usado depois pra reconhecimento.
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      ctx.translate(canvas.width, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(video, 0, 0)
      fotoFrontalRef.current = canvas.toDataURL('image/jpeg', 0.9)
      descriptorFrontalRef.current = Array.from(det.descriptor)

      poseAtualRef.current = 'direita'
      setPoseAtual('direita')
      setFaceMsg('Agora vire o rosto para a direita')
      setFaceMsgCor('white')
      setOvalCor('#ffffff40')
      return
    }

    // ── Passo 2: vira pra direita ──
    if (pose === 'direita') {
      if (nxRelativo > 0.45) {
        setOvalCor('#facc15')
        setFaceMsg('Vire mais o rosto para a direita')
        setFaceMsgCor('#facc15')
        return
      }

      setOvalCor('#22c55e')
      setFaceMsg('Ótimo! Agora para o outro lado...')
      setFaceMsgCor('#22c55e')
      await new Promise((r) => setTimeout(r, 700))
      if (capturedRef.current || poseAtualRef.current !== 'direita') return

      poseAtualRef.current = 'esquerda'
      setPoseAtual('esquerda')
      setFaceMsg('Agora vire o rosto para a esquerda')
      setFaceMsgCor('white')
      setOvalCor('#ffffff40')
      return
    }

    // ── Passo 3: vira pra esquerda ──
    if (pose === 'esquerda') {
      if (nxRelativo < 0.55) {
        setOvalCor('#facc15')
        setFaceMsg('Vire mais o rosto para a esquerda')
        setFaceMsgCor('#facc15')
        return
      }

      setOvalCor('#22c55e')
      setFaceMsg('Confirmado! Finalizando...')
      setFaceMsgCor('#22c55e')
      await new Promise((r) => setTimeout(r, 700))
      if (capturedRef.current) return

      capturedRef.current = true
      loopAtivoRef.current = false
      pararCamera()

      setFacePreview(fotoFrontalRef.current)
      poseAtualRef.current = 'concluido'
      setPoseAtual('concluido')
      setFaceStatus('capturado')
      setFaceMsg('Facial capturada com sucesso!')
      setFaceMsgCor('#22c55e')
    }
  }

  function confirmar() {
    onConcluir(descriptorFrontalRef.current, fotoFrontalRef.current)
  }

  function refazer() {
    setFaceStatus('idle')
    setFacePreview(null)
    capturedRef.current = false
    fotoFrontalRef.current = null
    descriptorFrontalRef.current = null
    poseAtualRef.current = 'frente'
    setPoseAtual('frente')
    setOvalCor('#ffffff40')
    setFaceMsg('Posicione seu rosto dentro do oval')
    setFaceMsgCor('#aaa')
    iniciarCamera()
  }

  function cancelar() {
    loopAtivoRef.current = false
    pararCamera()
    onCancelar()
  }

  return (
    <div className="flex flex-col items-center gap-4 w-full">
      <div className="w-full max-w-xs">
        {faceStatus !== 'capturado' && (
          <div className="flex justify-center gap-2 mb-4">
            {POSES.map((p, i) => (
              <div
                key={p}
                className={`h-1.5 rounded-full transition-colors ${
                  poseAtual === p
                    ? 'bg-teal-500 w-8'
                    : POSES.indexOf(poseAtual) > i
                    ? 'bg-teal-700 w-6'
                    : 'bg-grafite-700 w-6'
                }`}
              />
            ))}
          </div>
        )}

        <div
          className="relative rounded-cracha overflow-hidden bg-grafite-950 border border-grafite-700"
          style={{ height: '320px' }}
        >
          {facePreview ? (
            <img src={facePreview} className="w-full h-full object-cover" alt="Foto capturada" />
          ) : (
            <>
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
                style={{
                  background:
                    'radial-gradient(ellipse 58% 72% at 50% 42%, transparent 55%, rgba(0,0,0,0.82) 100%)',
                }}
              />
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 300 320" preserveAspectRatio="none">
                <ellipse
                  cx="150"
                  cy="148"
                  rx="95"
                  ry="118"
                  fill="none"
                  stroke={ovalCor}
                  strokeWidth="2.5"
                  style={{
                    transition: 'stroke 0.4s',
                    filter: ovalCor === '#22c55e' ? 'drop-shadow(0 0 10px #22c55e)' : 'none',
                  }}
                />
              </svg>
            </>
          )}

          <div className="absolute bottom-3 left-0 right-0 text-center px-4">
            <p
              className="text-sm font-semibold"
              style={{ color: faceMsgCor, textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}
            >
              {faceMsg}
            </p>
          </div>
        </div>

        {faceStatus === 'capturado' ? (
          <div className="space-y-3 mt-4">
            <button
              type="button"
              onClick={confirmar}
              disabled={enviando}
              className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
            >
              {enviando ? 'Salvando...' : 'Confirmar e continuar'}
            </button>
            <button
              type="button"
              onClick={refazer}
              disabled={enviando}
              className="w-full py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold disabled:opacity-50"
            >
              Refazer foto
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={cancelar}
            className="w-full py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold mt-4"
          >
            Cancelar
          </button>
        )}
      </div>
    </div>
  )
}