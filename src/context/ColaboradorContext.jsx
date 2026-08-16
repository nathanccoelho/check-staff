import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { useOrganizacao } from './OrganizacaoContext'

const ColaboradorContext = createContext(null)

export function ColaboradorProvider({ children }) {
  const { usuario, carregando: carregandoAuth } = useAuth()
  const { organizacao, carregando: carregandoOrg } = useOrganizacao()
  const [colaborador, setColaborador] = useState(null)
  const [carregando, setCarregando] = useState(true)

  const carregarColaborador = useCallback(async () => {
    if (!usuario || !organizacao) {
      setColaborador(null)
      setCarregando(false)
      return
    }

    setCarregando(true)

    const { data, error } = await supabase
      .from('colaboradores')
      .select('*')
      .eq('auth_user_id', usuario.id)
      .eq('organizacao_id', organizacao.id)
      .maybeSingle()

    if (error) console.error('Erro ao carregar colaborador:', error)

    // null é um resultado válido: pessoa logada mas sem cadastro nesta organização
    setColaborador(data ?? null)
    setCarregando(false)
  }, [usuario, organizacao])

  useEffect(() => {
    if (carregandoAuth || carregandoOrg) return
    carregarColaborador()
  }, [carregandoAuth, carregandoOrg, carregarColaborador])

  const value = {
    colaborador,
    carregando: carregando || carregandoAuth || carregandoOrg,
    isAdmin: colaborador?.role === 'admin',
    isFacial: colaborador?.role === 'facial',
    temCadastroNestaOrg: !!colaborador,
    recarregar: carregarColaborador,
  }

  return <ColaboradorContext.Provider value={value}>{children}</ColaboradorContext.Provider>
}

export function useColaborador() {
  const ctx = useContext(ColaboradorContext)
  if (!ctx) throw new Error('useColaborador precisa estar dentro de <ColaboradorProvider>')
  return ctx
}
