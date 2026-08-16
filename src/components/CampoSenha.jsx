import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

/**
 * Campo de senha com botão de mostrar/ocultar (olhinho).
 * Aceita as mesmas props de um <input>, exceto "type".
 */
export default function CampoSenha({ className = '', ...props }) {
  const [visivel, setVisivel] = useState(false)

  return (
    <div className="relative">
      <input
        type={visivel ? 'text' : 'password'}
        className={`w-full pr-11 ${className}`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisivel((v) => !v)}
        tabIndex={-1}
        aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
        className="absolute right-3 top-[35%] -translate-y-1/2 flex items-center justify-center text-grafite-400 hover:text-grafite-100"
      >
        {visivel ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  )
}