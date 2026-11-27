/**
 * Formata progressivamente enquanto a pessoa digita: 000.000.000-00
 */
export function formatarCPF(valor) {
  const digitos = String(valor || '').replace(/\D/g, '').slice(0, 11)

  if (digitos.length > 9) return digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4')
  if (digitos.length > 6) return digitos.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3')
  if (digitos.length > 3) return digitos.replace(/(\d{3})(\d{1,3})/, '$1.$2')
  return digitos
}

/**
 * Valida CPF de verdade (dígitos verificadores), não só a quantidade
 * de números. Rejeita também sequências óbvias tipo "00000000000".
 */
export function cpfValido(cpfBruto) {
  const cpf = String(cpfBruto || '').replace(/\D/g, '')

  if (cpf.length !== 11) return false
  if (/^(\d)\1{10}$/.test(cpf)) return false

  let soma = 0
  for (let i = 0; i < 9; i++) soma += parseInt(cpf[i], 10) * (10 - i)
  let resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  if (resto !== parseInt(cpf[9], 10)) return false

  soma = 0
  for (let i = 0; i < 10; i++) soma += parseInt(cpf[i], 10) * (11 - i)
  resto = (soma * 10) % 11
  if (resto === 10 || resto === 11) resto = 0
  if (resto !== parseInt(cpf[10], 10)) return false

  return true
}