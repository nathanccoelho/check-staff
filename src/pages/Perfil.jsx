import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useColaborador } from '../context/ColaboradorContext'
import { supabase } from '../lib/supabase'

export default function Perfil() {
  const { usuario, atualizarEmail, verificarCodigo } = useAuth()
  const { colaborador, recarregar } = useColaborador()

  const [etapa, setEtapa] = useState('exibir') // 'exibir' | 'novoEmail' | 'codigo' | 'concluido'
  const [novoEmail, setNovoEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function handleEnviarNovoEmail(e) {
    e.preventDefault()
    setErro('')

    if (novoEmail.trim().toLowerCase() === usuario?.email?.toLowerCase()) {
      setErro('Esse já é o seu e-mail atual.')
      return
    }

    setEnviando(true)
    const { error } = await atualizarEmail(novoEmail.trim())
    setEnviando(false)

    if (error) {
      setErro('Erro ao iniciar troca de e-mail: ' + error.message)
      return
    }

    setEtapa('codigo')
  }

  async function handleConfirmarCodigo(e) {
    e.preventDefault()
    setErro('')
    setEnviando(true)

    const { error } = await verificarCodigo(novoEmail.trim(), codigo.trim(), 'email_change')

    if (error) {
      setEnviando(false)
      setErro('Código incorreto ou expirado. Confira o e-mail novo e tente de novo.')
      return
    }

    // Mantém a tabela colaboradores sincronizada com o e-mail do Auth
    const { error: erroColab } = await supabase
      .from('colaboradores')
      .update({ email: novoEmail.trim() })
      .eq('id', colaborador.id)

    setEnviando(false)

    if (erroColab) {
      setErro('E-mail trocado no login, mas houve erro ao atualizar seu perfil: ' + erroColab.message)
      return
    }

    await recarregar()
    setEtapa('concluido')
  }

  return (
    <div className="max-w-sm">
      <h2 className="text-2xl mb-6">Meu perfil</h2>

      <div className="bg-grafite-900 border border-grafite-800 rounded-cracha p-6 space-y-4">
        <div>
          <p className="text-xs text-grafite-400 uppercase tracking-wide mb-1">Nome</p>
          <p className="text-grafite-100">{colaborador?.nome}</p>
        </div>

        <div>
          <p className="text-xs text-grafite-400 uppercase tracking-wide mb-1">CPF</p>
          <p className="text-grafite-100 font-tabular">{colaborador?.cpf}</p>
        </div>

        <div>
          <p className="text-xs text-grafite-400 uppercase tracking-wide mb-1">E-mail</p>

          {etapa === 'exibir' && (
            <div className="flex items-center justify-between gap-2">
              <p className="text-grafite-100">{usuario?.email}</p>
              <button
                onClick={() => setEtapa('novoEmail')}
                className="text-sm text-ambar-500 font-semibold shrink-0"
              >
                Trocar
              </button>
            </div>
          )}

          {etapa === 'novoEmail' && (
            <form onSubmit={handleEnviarNovoEmail} className="mt-2">
              <input
                type="email"
                required
                value={novoEmail}
                onChange={(e) => setNovoEmail(e.target.value)}
                placeholder="novo@email.com"
                className="w-full mb-3 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100"
              />

              {erro && <p className="text-vermelho-500 text-sm mb-3">{erro}</p>}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setEtapa('exibir'); setErro('') }}
                  className="flex-1 py-2 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={enviando}
                  className="flex-1 py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm disabled:opacity-50"
                >
                  {enviando ? 'Enviando...' : 'Enviar código'}
                </button>
              </div>
            </form>
          )}

          {etapa === 'codigo' && (
            <form onSubmit={handleConfirmarCodigo} className="mt-2">
              <p className="text-grafite-300 text-sm mb-3">
                Mandamos um código de 6 dígitos para <span className="font-semibold">{novoEmail}</span>.
              </p>

              <input
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                className="w-full mb-3 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700 text-grafite-100 font-tabular text-center text-xl tracking-[0.3em]"
                placeholder="000000"
                maxLength={12}
                inputMode="numeric"
                required
              />

              {erro && <p className="text-vermelho-500 text-sm mb-3">{erro}</p>}

              <button
                type="submit"
                disabled={enviando}
                className="w-full py-2 rounded-cracha bg-ambar-500 text-grafite-950 font-bold text-sm disabled:opacity-50"
              >
                {enviando ? 'Confirmando...' : 'Confirmar novo e-mail'}
              </button>
            </form>
          )}

          {etapa === 'concluido' && (
            <div className="mt-2">
              <p className="text-teal-400 text-sm font-semibold">E-mail atualizado com sucesso!</p>
              <p className="text-grafite-100 mt-1">{usuario?.email}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}