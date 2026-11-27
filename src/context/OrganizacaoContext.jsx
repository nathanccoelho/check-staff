import { createContext, useContext, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const OrganizacaoContext = createContext(null)

export function OrganizacaoProvider({ children }) {
  const { orgSlug } = useParams()
  const [organizacao, setOrganizacao] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [naoEncontrada, setNaoEncontrada] = useState(false)

  useEffect(() => {
    let ativo = true

    async function carregar() {
      setCarregando(true)
      setNaoEncontrada(false)

      const { data, error } = await supabase
        .from('organizacoes')
        .select('*')
        .eq('slug', orgSlug)
        .maybeSingle()

      if (!ativo) return

      if (error || !data || !data.ativa) {
        setNaoEncontrada(true)
        setOrganizacao(null)
      } else {
        setOrganizacao(data)
      }
      setCarregando(false)
    }

    if (orgSlug) carregar()

    return () => { ativo = false }
  }, [orgSlug])

  return (
    <OrganizacaoContext.Provider value={{ organizacao, carregando, naoEncontrada }}>
      {children}
    </OrganizacaoContext.Provider>
  )
}

export function useOrganizacao() {
  const ctx = useContext(OrganizacaoContext)
  if (!ctx) throw new Error('useOrganizacao precisa estar dentro de <OrganizacaoProvider>')
  return ctx
}