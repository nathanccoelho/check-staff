import { supabase } from './supabase'

export async function enviarCodigo(email, tipo) {
  return supabase.functions.invoke('enviar-codigo', { body: { email, tipo } })
}

export async function verificarCodigo(email, codigo, tipo) {
  return supabase.functions.invoke('verificar-codigo', { body: { email, codigo, tipo } })
}

export async function redefinirSenha(email, codigo, novaSenha) {
  return supabase.functions.invoke('redefinir-senha', { body: { email, codigo, novaSenha } })
}

export async function trocarEmail(novoEmail, codigo) {
  return supabase.functions.invoke('trocar-email', { body: { novoEmail, codigo } })
}

export async function retomarCadastro(email, novaSenha) {
  return supabase.functions.invoke('retomar-cadastro', { body: { email, novaSenha } })
}