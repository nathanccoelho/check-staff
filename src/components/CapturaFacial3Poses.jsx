import { useEffect, useRef, useState, useCallback } from 'react'
import * as faceapi from 'face-api.js'
import { useFaceModels } from '../hooks/useFaceModels'

const POSES = [
  { chave: 'frente', label: 'Olhe para frente' },
  { chave: 'direita', label: 'Vire levemente para a direita' },
  { chave: 'esquerda', label: 'Vire levemente para a esquerda' },
]

const INTERVALO_TENTATIVA_MS = 600

function detectarPose(deteccao) {
  const box = deteccao.detection.box
  const nariz = deteccao.landmarks.getNose()
  const pontaNariz = nariz[Math.floor(nariz.length / 2)]
  const centroX = box.x + box.width / 2
  const desvio = (pontaNariz.x - centroX) / box.width

  if (desvio < -0.06) return 'direita'
  if (desvio > 0.06) return 'esquerda'
  return 'frente'
}

function calcularAberturaOlho(pontosOlho) {
  const v1 = Math.abs(pontosOlho[1].y - pontosOlho[5].y)
  const v2 = Math.abs(pontosOlho[2].y - pontosOlho[4].y)
  const h = Math.abs(pontosOlho[0].x - pontosOlho[3].x)
  return (v1 + v2) / (2 * h)
}

function olhosAbertos(landmarks) {
  const esquerdo = calcularAberturaOlho(landmarks.getLeftEye())
  const direito = calcularAberturaOlho(landmarks.getRightEye())
  return esquerdo > 0.18 && direito > 0.18
}

function calcularBrilho(video) {
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const ctx = canvas.getContext('2d')
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data

  let soma = 0
  for (let i = 0; i < data.length; i += 4) {
    soma += (data[i] + data[i + 1] + data[i + 2]) / 3
  }
  return soma / (data.length / 4)
}

function capturarFrame(video) {
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const ctx = canvas.getContext('2d')
  ctx.translate(canvas.width, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

/**
 * onConcluir(descriptor, fotoFrenteBase64) é chamado quando as 3 poses
 * forem capturadas e confirmadas. O descriptor salvo é sempre o da pose
 * frontal (mesma regra do ClockinApp: a foto de perfil vem da frontal).
 *
 * Captura automática: a câmera fica validando sozinha (rosto, olhos,
 * tamanho, centralização, iluminação, pose) e avança pra prévia assim
 * que tudo bate — sem precisar clicar em nenhum botão de captura.
 */
export default function CapturaFacial3Poses({ onConcluir, onCancelar }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const capturasRef = useRef({})
  const loopAtivoRef = useRef(false)
  const analisandoRef = useRef(false)
  const { prontos, erro: erroModelos, carregar } = useFaceModels()

  const [passoAtual, setPassoAtual] = useState(0)
  const [fase, setFase] = useState('camera') // 'camera' | 'preview'
  const [fotoPendente, setFotoPendente] = useState(null)
  const [descriptorPendente, setDescriptorPendente] = useState(null)
  const [mensagem, setMensagem] = useState('Carregando reconhecimento facial...')

  useEffect(() => {
    carregar()
  }, [carregar])

  useEffect(() => {
    if (!prontos) return
    abrirCamera()
    return () => {
      loopAtivoRef.current = false
      pararCamera()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prontos])

  async function abrirCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
      setMensagem(POSES[0].label)
      loopAtivoRef.current = true
      loopValidacao()
    } catch (e) {
      setMensagem('Não foi possível acessar a câmera: ' + e.message)
    }
  }

  function pararCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  const loopValidacao = useCallback(async () => {
    if (!loopAtivoRef.current || analisandoRef.current || !videoRef.current) return

    analisandoRef.current = true
    await tentarValidar()
    analisandoRef.current = false

    if (loopAtivoRef.current) {
      setTimeout(loopValidacao, INTERVALO_TENTATIVA_MS)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passoAtual])

  async function tentarValidar() {
    const video = videoRef.current
    const poseEsperada = POSES[passoAtual]

    const deteccao = await faceapi
      .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))
      .withFaceLandmarks()
      .withFaceDescriptor()

    if (!deteccao) {
      setMensagem('Posicione o rosto na câmera.')
      return
    }

    if (!olhosAbertos(deteccao.landmarks)) {
      setMensagem('Abra bem os olhos.')
      return
    }

    const box = deteccao.detection.box
    const larguraVideo = video.videoWidth
    const alturaVideo = video.videoHeight

    if (box.width < larguraVideo * 0.2) {
      setMensagem('Aproxime o rosto da câmera.')
      return
    }

    const centroX = box.x + box.width / 2
    const centroY = box.y + box.height / 2

    if (
      centroX < larguraVideo * 0.3 ||
      centroX > larguraVideo * 0.7 ||
      centroY < alturaVideo * 0.3 ||
      centroY > alturaVideo * 0.7
    ) {
      setMensagem('Centralize o rosto na tela.')
      return
    }

    if (calcularBrilho(video) < 60) {
      setMensagem('Ambiente escuro. Melhore a iluminação.')
      return
    }

    const poseDetectada = detectarPose(deteccao)

    if (poseDetectada !== poseEsperada.chave) {
      setMensagem(`${poseEsperada.label} — mantenha a posição.`)
      return
    }

    // Passou em todas as validações: captura automaticamente e mostra a prévia
    loopAtivoRef.current = false
    setDescriptorPendente(Array.from(deteccao.descriptor))
    setFotoPendente(capturarFrame(video))
    setFase('preview')
  }

  function repetirCaptura() {
    setFotoPendente(null)
    setDescriptorPendente(null)
    setFase('camera')
    setMensagem(POSES[passoAtual].label)
    loopAtivoRef.current = true
    loopValidacao()
  }

  function confirmarCaptura() {
    const poseAtual = POSES[passoAtual]

    capturasRef.current[poseAtual.chave] = {
      descriptor: descriptorPendente,
      foto: poseAtual.chave === 'frente' ? fotoPendente : null,
    }

    const proximoPasso = passoAtual + 1

    setFotoPendente(null)
    setDescriptorPendente(null)

    if (proximoPasso >= POSES.length) {
      pararCamera()
      onConcluir(capturasRef.current.frente.descriptor, capturasRef.current.frente.foto)
      return
    }

    setPassoAtual(proximoPasso)
    setFase('camera')
    setMensagem(POSES[proximoPasso].label)
    loopAtivoRef.current = true
    loopValidacao()
  }

  function cancelar() {
    loopAtivoRef.current = false
    pararCamera()
    onCancelar()
  }

  if (erroModelos) {
    return <p className="text-vermelho-500">Erro ao carregar reconhecimento facial: {erroModelos.message}</p>
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-full max-w-xs aspect-[3/4] rounded-cracha overflow-hidden bg-grafite-900 border border-grafite-700">
        {fase === 'camera' ? (
          <>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
              style={{ transform: 'scaleX(-1)' }}
            />
            <div className="absolute inset-0 pointer-events-none border-4 border-ambar-500/60 m-8 rounded-full" />
          </>
        ) : (
          <img src={fotoPendente} alt="Prévia da captura" className="w-full h-full object-cover" />
        )}
      </div>

      <div className="flex gap-2">
        {POSES.map((p, i) => (
          <div
            key={p.chave}
            className={`w-2.5 h-2.5 rounded-full ${
              i < passoAtual ? 'bg-teal-500' : i === passoAtual ? 'bg-ambar-500' : 'bg-grafite-700'
            }`}
          />
        ))}
      </div>

      {fase === 'camera' ? (
        <>
          <p className="text-center font-semibold text-grafite-100 min-h-[3em] flex items-center">{mensagem}</p>

          <button
            type="button"
            onClick={cancelar}
            className="w-full max-w-xs py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold"
          >
            Cancelar
          </button>
        </>
      ) : (
        <>
          <p className="text-center font-semibold text-teal-400 min-h-[3em] flex items-center">
            Confira a foto — está boa?
          </p>

          <div className="flex gap-3 w-full max-w-xs">
            <button
              type="button"
              onClick={repetirCaptura}
              className="flex-1 py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold"
            >
              Repetir
            </button>
            <button
              type="button"
              onClick={confirmarCaptura}
              className="flex-1 py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold"
            >
              Usar esta foto
            </button>
          </div>
        </>
      )}
    </div>
  )
}