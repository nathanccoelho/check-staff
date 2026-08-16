import { useEffect, useRef, useState } from 'react'
import * as faceapi from 'face-api.js'
import { useFaceModels } from '../hooks/useFaceModels'

const POSES = [
  { chave: 'frente', label: 'Olhe para frente' },
  { chave: 'direita', label: 'Vire levemente para a direita' },
  { chave: 'esquerda', label: 'Vire levemente para a esquerda' },
]

// Heurística de pose: compara a posição horizontal do nariz em relação
// ao centro da caixa do rosto. Isso obriga a pessoa a de fato virar o
// rosto entre as 3 capturas (evita cadastro com foto parada / spoofing).
function detectarPose(deteccao) {
  const box = deteccao.detection.box
  const nariz = deteccao.landmarks.getNose()
  const pontaNariz = nariz[Math.floor(nariz.length / 2)]

  const centroX = box.x + box.width / 2
  const desvio = (pontaNariz.x - centroX) / box.width // negativo = virou p/ direita da câmera

  if (desvio < -0.06) return 'direita'
  if (desvio > 0.06) return 'esquerda'
  return 'frente'
}

/**
 * onConcluir(descriptor, fotoFrenteBase64) é chamado quando as 3 poses
 * forem capturadas com sucesso. O descriptor salvo é sempre o da pose
 * frontal (mesma regra do ClockinApp: a foto de perfil vem da frontal).
 */
export default function CapturaFacial3Poses({ onConcluir, onCancelar }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const capturasRef = useRef({})
  const { prontos, erro: erroModelos, carregar } = useFaceModels()

  const [passoAtual, setPassoAtual] = useState(0)
  const [mensagem, setMensagem] = useState('Carregando reconhecimento facial...')
  const [processando, setProcessando] = useState(false)

  useEffect(() => {
    carregar()
  }, [carregar])

  useEffect(() => {
    if (!prontos) return
    abrirCamera()
    return () => pararCamera()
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
    } catch (e) {
      setMensagem('Não foi possível acessar a câmera: ' + e.message)
    }
  }

  function pararCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  async function capturarPoseAtual() {
    if (processando || !videoRef.current) return
    setProcessando(true)

    const poseEsperada = POSES[passoAtual]

    try {
      const deteccao = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))
        .withFaceLandmarks()
        .withFaceDescriptor()

      if (!deteccao) {
        setMensagem('Nenhum rosto detectado. Melhore a iluminação e tente de novo.')
        return
      }

      const poseDetectada = detectarPose(deteccao)

      if (poseDetectada !== poseEsperada.chave) {
        setMensagem(`Pose incorreta — ${poseEsperada.label.toLowerCase()}.`)
        return
      }

      capturasRef.current[poseEsperada.chave] = {
        descriptor: Array.from(deteccao.descriptor),
        foto: poseEsperada.chave === 'frente' ? capturarFrame() : null,
      }

      const proximoPasso = passoAtual + 1

      if (proximoPasso >= POSES.length) {
        pararCamera()
        onConcluir(capturasRef.current.frente.descriptor, capturasRef.current.frente.foto)
        return
      }

      setPassoAtual(proximoPasso)
      setMensagem(POSES[proximoPasso].label)
    } finally {
      setProcessando(false)
    }
  }

  function capturarFrame() {
    const video = videoRef.current
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.translate(canvas.width, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.85)
  }

  if (erroModelos) {
    return <p className="text-vermelho-500">Erro ao carregar reconhecimento facial: {erroModelos.message}</p>
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-full max-w-xs rounded-cracha overflow-hidden bg-grafite-900 border border-grafite-700">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="w-full block"
          style={{ transform: 'scaleX(-1)' }}
        />
        <div className="absolute inset-0 pointer-events-none border-4 border-ambar-500/60 m-8 rounded-full" />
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

      <p className="text-center font-semibold text-grafite-100">{mensagem}</p>

      <div className="flex gap-3 w-full max-w-xs">
        <button
          onClick={onCancelar}
          className="flex-1 py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold"
        >
          Cancelar
        </button>
        <button
          onClick={capturarPoseAtual}
          disabled={!prontos || processando}
          className="flex-1 py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
        >
          {processando ? 'Analisando...' : 'Capturar'}
        </button>
      </div>
    </div>
  )
}
