import { useCallback, useRef, useState } from 'react'
import * as faceapi from 'face-api.js'

const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models'

// Modelos ficam em memória do módulo — carregam uma vez só por sessão de página,
// mesmo se o hook for usado em telas diferentes (cadastro e totem facial).
let carregando = null

export function useFaceModels() {
  const [prontos, setProntos] = useState(faceapi.nets.tinyFaceDetector.isLoaded)
  const [erro, setErro] = useState(null)
  const tentativaRef = useRef(false)

  const carregar = useCallback(async () => {
    if (faceapi.nets.tinyFaceDetector.isLoaded) {
      setProntos(true)
      return
    }
    if (!carregando) {
      carregando = Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ])
    }
    try {
      await carregando
      setProntos(true)
    } catch (e) {
      setErro(e)
      carregando = null
    }
  }, [])

  return { prontos, erro, carregar }
}
