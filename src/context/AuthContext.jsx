import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setCarregando(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  async function entrar(email, senha) {
    return supabase.auth.signInWithPassword({ email, password: senha })
  }

  async function cadastrarLogin(email, senha) {
    return supabase.auth.signUp({ email, password: senha })
  }

  async function sair() {
    await supabase.auth.signOut()
  }

  const value = {
    session,
    usuario: session?.user ?? null,
    carregando,
    entrar,
    cadastrarLogin,
    sair,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return ctx
}