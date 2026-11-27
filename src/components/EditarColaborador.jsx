import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { cpfValido, formatarCPF } from '../lib/cpf'
import CapturaFacial3Poses from './CapturaFacial3Poses'

/**
 * Tela de edição de dados + recadastro facial de um colaborador, usada
 * tanto pelo painel Admin (dentro da própria organização) quanto pelo
 * painel Super Admin (em qualquer organização, incluindo o próprio
 * cadastro do super admin quando ele tiver um).
 */
export default function EditarColaborador({ colaborador, onVoltar, onSalvo }) {
  const [nome, setNome] = useState(colaborador.nome)
  const [cpf, setCpf] = useState(formatarCPF(colaborador.cpf))
  const [email, setEmail] = useState(colaborador.email || '')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [recadastrandoFacial, setRecadastrandoFacial] = useState(false)

  async function salvarDados(e) {
    e.preventDefault()
    setErro('')

    const cpfNormalizado = cpf.replace(/\D/g, '')
    if (!cpfValido(cpfNormalizado)) {
      setErro('CPF inválido.')
      return
    }

    setSalvando(true)
    const { error } = await supabase
      .from('colaboradores')
      .update({ nome: nome.trim(), cpf: cpfNormalizado, email: email.trim() || null })
      .eq('id', colaborador.id)
    setSalvando(false)

    if (error) {
      setErro(
        error.code === '23505'
          ? 'Esse CPF já está cadastrado nesta organização.'
          : 'Erro ao salvar: ' + error.message
      )
      return
    }

    onSalvo()
  }

  async function salvarFacial(descriptor, foto) {
    setErro('')
    const { error } = await supabase
      .from('colaboradores')
      .update({
        face_descriptor: descriptor,
        face_cadastrada_em: new Date().toISOString(),
        foto_perfil: foto,
      })
      .eq('id', colaborador.id)

    if (error) {
      setErro('Erro ao salvar facial: ' + error.message)
      setRecadastrandoFacial(false)
      return
    }

    onSalvo()
  }

  if (recadastrandoFacial) {
    return (
      <div>
        <p className="text-grafite-400 text-sm mb-4">
          Recadastrando facial de <strong className="text-grafite-200">{colaborador.nome}</strong>.
          Passe o celular ou o computador pra pessoa posicionar o rosto.
        </p>
        <CapturaFacial3Poses onConcluir={salvarFacial} onCancelar={() => setRecadastrandoFacial(false)} />
        {erro && <p className="text-vermelho-500 text-sm mt-4">{erro}</p>}
      </div>
    )
  }

  return (
    <div className="max-w-sm">
      <button onClick={onVoltar} className="text-sm text-grafite-400 mb-4">
        ← Voltar
      </button>

      <form onSubmit={salvarDados} className="space-y-4">
        <div>
          <label className="block text-sm text-grafite-400 mb-1">Nome completo</label>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="w-full bg-grafite-900 border border-grafite-700 rounded-cracha px-4 py-2"
          />
        </div>

        <div>
          <label className="block text-sm text-grafite-400 mb-1">CPF</label>
          <input
            value={cpf}
            onChange={(e) => setCpf(formatarCPF(e.target.value))}
            className="w-full bg-grafite-900 border border-grafite-700 rounded-cracha px-4 py-2 font-tabular"
          />
        </div>

        <div>
          <label className="block text-sm text-grafite-400 mb-1">E-mail</label>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-grafite-900 border border-grafite-700 rounded-cracha px-4 py-2"
          />
        </div>

        {erro && <p className="text-vermelho-500 text-sm">{erro}</p>}

        <button
          type="submit"
          disabled={salvando}
          className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold disabled:opacity-50"
        >
          {salvando ? 'Salvando...' : 'Salvar dados'}
        </button>

        <button
          type="button"
          onClick={() => setRecadastrandoFacial(true)}
          className="w-full py-3 rounded-cracha bg-grafite-800 text-grafite-200 font-semibold"
        >
          Recadastrar facial
        </button>
      </form>
    </div>
  )
}