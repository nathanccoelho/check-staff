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

  // Confirma o código de 6 dígitos enviado por e-mail. 'tipo' é
  // 'signup' (confirmação de cadastro) ou 'recovery' (esqueci senha).
  // Em caso de sucesso, já estabelece a sessão (equivalente a logar).
  async function verificarCodigo(email, codigo, tipo) {
    return supabase.auth.verifyOtp({ email, token: codigo, type: tipo })
  }

  // Dispara o e-mail de recuperação de senha (com código)
  async function enviarCodigoRecuperacao(email) {
    return supabase.auth.resetPasswordForEmail(email)
  }

  // Define uma nova senha — só funciona com uma sessão ativa
  // (por isso o fluxo de recuperação primeiro chama verificarCodigo)
  async function atualizarSenha(novaSenha) {
    return supabase.auth.updateUser({ password: novaSenha })
  }

  // Inicia a troca de e-mail — o Supabase manda um código de
  // confirmação para o e-mail NOVO antes de trocar de verdade.
  async function atualizarEmail(novoEmail) {
    return supabase.auth.updateUser({ email: novoEmail })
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
    verificarCodigo,
    enviarCodigoRecuperacao,
    atualizarSenha,
    atualizarEmail,
    sair,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>')
  return ctx
}