import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

function slugify(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export default function SuperAdmin() {
  const { sair } = useAuth()
  const navigate = useNavigate()
  const [organizacoes, setOrganizacoes] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [nome, setNome] = useState('')
  const [slug, setSlug] = useState('')
  const [slugEditadoManualmente, setSlugEditadoManualmente] = useState(false)
  const [mensagem, setMensagem] = useState(null)

  useEffect(() => { carregar() }, [])

  async function carregar() {
    const { data } = await supabase.from('organizacoes').select('*').order('criado_em', { ascending: false })
    setOrganizacoes(data || [])
    setCarregando(false)
  }

  function handleNomeChange(valor) {
    setNome(valor)
    if (!slugEditadoManualmente) setSlug(slugify(valor))
  }

  async function criarOrganizacao(e) {
    e.preventDefault()
    setMensagem(null)

    const { error } = await supabase.from('organizacoes').insert({ nome: nome.trim(), slug })

    if (error) {
      setMensagem({ tipo: 'erro', texto: error.message })
      return
    }

    setMensagem({ tipo: 'ok', texto: 'Organização criada! Link: /' + slug })
    setNome('')
    setSlug('')
    setSlugEditadoManualmente(false)
    carregar()
  }

  async function handleSair() {
    await sair()
    navigate('/super-admin/login')
  }

  return (
    <div className="min-h-screen bg-grafite-950 text-grafite-100">
      <header className="border-b border-grafite-800 bg-grafite-900">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
          <h1 className="text-2xl text-ambar-500">CheckStaff · Organizações</h1>
          <button onClick={handleSair} className="text-sm text-grafite-400 hover:text-vermelho-500">Sair</button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        <form onSubmit={criarOrganizacao} className="bg-grafite-900 border border-grafite-800 rounded-cracha p-6 mb-8">
          <h2 className="text-lg mb-4">Nova organização</h2>

          <label className="block text-sm font-semibold mb-1">Nome</label>
          <input
            value={nome}
            onChange={(e) => handleNomeChange(e.target.value)}
            required
            className="w-full mb-4 px-4 py-3 rounded-cracha bg-grafite-800 border border-grafite-700"
            placeholder="Ex: Varanda Estaiada"
          />

          <label className="block text-sm font-semibold mb-1">Link (slug)</label>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-grafite-500 text-sm font-tabular">checkstaff.app/</span>
            <input
              value={slug}
              onChange={(e) => { setSlug(slugify(e.target.value)); setSlugEditadoManualmente(true) }}
              required
              className="flex-1 px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 font-tabular text-sm"
            />
          </div>
          <p className="text-xs text-grafite-500 mb-4">É o link que você vai compartilhar com essa organização.</p>

          {mensagem && (
            <p className={`text-sm mb-4 ${mensagem.tipo === 'ok' ? 'text-teal-400' : 'text-vermelho-500'}`}>{mensagem.texto}</p>
          )}

          <button type="submit" className="w-full py-3 rounded-cracha bg-ambar-500 text-grafite-950 font-bold">
            Criar organização
          </button>
        </form>

        <h2 className="text-lg mb-4">Organizações existentes</h2>

        {carregando && <p className="text-grafite-400">Carregando...</p>}

        <div className="space-y-2">
          {organizacoes.map((org) => (
            <div key={org.id} className="flex items-center justify-between bg-grafite-900 border border-grafite-800 rounded-cracha p-4">
              <div>
                <p className="font-semibold">{org.nome}</p>
                <p className="text-sm text-grafite-400 font-tabular">/{org.slug}</p>
              </div>
              <a
                href={`/${org.slug}`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-cracha bg-grafite-800 text-grafite-200 text-sm font-semibold"
              >
                Abrir →
              </a>
            </div>
          ))}
        </div>

        <p className="text-xs text-grafite-500 mt-8">
          Para promover o primeiro admin de uma organização, rode no SQL Editor do Supabase:{' '}
          <span className="font-tabular">update colaboradores set role = 'admin' where cpf = '...' and organizacao_id = '...';</span>
        </p>
      </main>
    </div>
  )
}
