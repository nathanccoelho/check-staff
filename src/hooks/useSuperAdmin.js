import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

export function useSuperAdmin() {
  const { usuario, carregando: carregandoAuth } = useAuth()
  const [souSuperAdmin, setSouSuperAdmin] = useState(false)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    if (carregandoAuth) return

    if (!usuario) {
      setSouSuperAdmin(false)
      setCarregando(false)
      return
    }

    supabase
      .from('super_admins')
      .select('auth_user_id')
      .eq('auth_user_id', usuario.id)
      .maybeSingle()
      .then(({ data }) => {
        setSouSuperAdmin(!!data)
        setCarregando(false)
      })
  }, [usuario, carregandoAuth])

  return { souSuperAdmin, carregando: carregando || carregandoAuth }
}
