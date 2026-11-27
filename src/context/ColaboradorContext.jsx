import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'
import { useOrganizacao } from './OrganizacaoContext'
import { useSuperAdmin } from '../hooks/useSuperAdmin'

const ColaboradorContext = createContext(null)

export function ColaboradorProvider({ children }) {
  const { usuario, carregando: carregandoAuth } = useAuth()
  const { organizacao, carregando: carregandoOrg } = useOrganizacao()
  const { souSuperAdmin, carregando: carregandoSuperAdmin } = useSuperAdmin()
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

    if (data) {
      // Se for super admin, garante que os dados aqui (principalmente a
      // facial) estão sincronizados com o perfil central dele — cobre o
      // caso de ter preenchido "Meu perfil" DEPOIS que esse colaborador já
      // tinha sido auto-criado nessa organização (senão ficaria com a
      // facial faltando pra sempre nessa org específica).
      if (souSuperAdmin) {
        const { data: perfil } = await supabase
          .from('super_admins')
          .select('*')
          .eq('auth_user_id', usuario.id)
          .maybeSingle()

        const precisaSincronizar =
          perfil?.face_descriptor &&
          (!data.face_descriptor || perfil.face_cadastrada_em !== data.face_cadastrada_em)

        if (precisaSincronizar) {
          const { data: atualizado } = await supabase
            .from('colaboradores')
            .update({
              face_descriptor: perfil.face_descriptor,
              face_cadastrada_em: perfil.face_cadastrada_em,
              foto_perfil: perfil.foto_perfil,
            })
            .eq('id', data.id)
            .select()
            .maybeSingle()

          setColaborador(atualizado ?? data)
          setCarregando(false)
          return
        }
      }

      setColaborador(data)
      setCarregando(false)
      return
    }

    // Sem colaborador nessa organização. Se for super admin e já tiver
    // preenchido o próprio perfil (nome + CPF, na tela "Meu perfil" do
    // painel super admin), cria automaticamente um colaborador aqui — assim
    // ele já "existe" em qualquer organização, sem precisar se cadastrar
    // manualmente em cada uma (inclusive pra poder se inscrever em eventos
    // igual qualquer colaborador).
    if (souSuperAdmin) {
      const { data: perfil } = await supabase
        .from('super_admins')
        .select('*')
        .eq('auth_user_id', usuario.id)
        .maybeSingle()

      if (perfil?.nome && perfil?.cpf) {
        const { data: criado, error: erroCriacao } = await supabase
          .from('colaboradores')
          .insert({
            organizacao_id: organizacao.id,
            auth_user_id: usuario.id,
            nome: perfil.nome,
            cpf: perfil.cpf,
            email: perfil.email || usuario.email,
            role: 'admin',
            face_descriptor: perfil.face_descriptor,
            face_cadastrada_em: perfil.face_cadastrada_em,
            foto_perfil: perfil.foto_perfil,
          })
          .select()
          .maybeSingle()

        if (erroCriacao) console.error('Erro ao auto-criar colaborador do super admin:', erroCriacao)
        setColaborador(criado ?? null)
        setCarregando(false)
        return
      }
    }

    // null é um resultado válido: pessoa logada mas sem cadastro nesta
    // organização (e, se for super admin, ainda não preencheu "Meu perfil").
    setColaborador(null)
    setCarregando(false)
  }, [usuario, organizacao, souSuperAdmin])

  useEffect(() => {
    if (carregandoAuth || carregandoOrg || carregandoSuperAdmin) return
    carregarColaborador()
  }, [carregandoAuth, carregandoOrg, carregandoSuperAdmin, carregarColaborador])

  const value = {
    colaborador,
    carregando: carregando || carregandoAuth || carregandoOrg || carregandoSuperAdmin,
    // Super admin é admin em QUALQUER organização, mesmo sem colaborador cadastrado lá —
    // igual ao Clockin: acesso total, direto, sem precisar se cadastrar em cada cliente.
    isAdmin: colaborador?.role === 'admin' || souSuperAdmin,
    isFacial: colaborador?.role === 'facial',
    temCadastroNestaOrg: !!colaborador || souSuperAdmin,
    souSuperAdmin,
    recarregar: carregarColaborador,
  }

  return <ColaboradorContext.Provider value={value}>{children}</ColaboradorContext.Provider>
}

export function useColaborador() {
  const ctx = useContext(ColaboradorContext)
  if (!ctx) throw new Error('useColaborador precisa estar dentro de <ColaboradorProvider>')
  return ctx
}