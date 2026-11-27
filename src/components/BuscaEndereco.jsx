import { useState, useRef } from 'react'

/**
 * Campo de endereço "estilo app de entrega": busca por CEP (preenche rua,
 * bairro, cidade, UF automaticamente via ViaCEP — gratuito, sem chave) +
 * campo de número separado, OU busca livre por nome/endereço via
 * OpenStreetMap Nominatim (também gratuito, sem chave) — essa segunda
 * forma é a que reconhece estabelecimentos (tipo "Varanda Estaiada") e
 * preenche o nome do local sozinha, além de já vir com número quando o
 * OSM tiver essa informação.
 *
 * onEndereco(enderecoCompleto, lat, lng)
 * onNomeSugerido(nome) — chamado só quando o resultado escolhido é um
 * estabelecimento/POI nomeado (não uma rua genérica).
 */
export default function BuscaEndereco({ valor, onChange, onEscolher, onNomeSugerido, placeholder }) {
  const [modo, setModo] = useState('busca') // 'busca' | 'cep'
  const [sugestoes, setSugestoes] = useState([])
  const [buscando, setBuscando] = useState(false)
  const [usandoLocalizacao, setUsandoLocalizacao] = useState(false)
  const [erro, setErro] = useState('')
  const debounceRef = useRef(null)

  // Estado do modo CEP
  const [cep, setCep] = useState('')
  const [numero, setNumero] = useState('')
  const [enderecoBase, setEnderecoBase] = useState(null) // { logradouro, bairro, cidade, uf }
  const [buscandoCep, setBuscandoCep] = useState(false)

  function handleDigitar(texto) {
    onChange(texto)
    setErro('')

    clearTimeout(debounceRef.current)
    if (texto.trim().length < 4) {
      setSugestoes([])
      return
    }

    debounceRef.current = setTimeout(async () => {
      setBuscando(true)
      try {
        const resp = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&namedetails=1&limit=5&q=${encodeURIComponent(texto)}`
        )
        const dados = await resp.json()
        setSugestoes(dados)
      } catch {
        setSugestoes([])
      }
      setBuscando(false)
    }, 500)
  }

  function ehEstabelecimentoNomeado(s) {
    // Nominatim traz "name" quando o resultado é um lugar com nome próprio
    // (estabelecimento, POI) — endereços genéricos de rua não têm "name".
    return s.namedetails?.name || (s.name && s.name !== s.display_name?.split(',')[0]?.trim())
  }

  function escolherSugestao(s) {
    onChange(s.display_name)
    onEscolher(s.display_name, parseFloat(s.lat), parseFloat(s.lon))

    const nomeEstabelecimento = s.namedetails?.name || s.name
    if (nomeEstabelecimento && onNomeSugerido) {
      onNomeSugerido(nomeEstabelecimento)
    }

    setSugestoes([])
  }

  function usarLocalizacaoAtual() {
    if (!navigator.geolocation) {
      setErro('Seu navegador não suporta geolocalização.')
      return
    }

    setUsandoLocalizacao(true)
    setErro('')

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        try {
          const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&namedetails=1`
          )
          const dados = await resp.json()
          const endereco = dados.display_name || `${latitude}, ${longitude}`
          onChange(endereco)
          onEscolher(endereco, latitude, longitude)

          const nomeEstabelecimento = dados.namedetails?.name || dados.name
          if (nomeEstabelecimento && onNomeSugerido) onNomeSugerido(nomeEstabelecimento)
        } catch {
          setErro('Achou sua localização, mas não conseguiu converter em endereço.')
        }
        setUsandoLocalizacao(false)
      },
      (e) => {
        setErro(e.code === 1 ? 'Permissão de localização negada.' : 'Não foi possível obter sua localização.')
        setUsandoLocalizacao(false)
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  async function buscarCep() {
    const cepLimpo = cep.replace(/\D/g, '')
    if (cepLimpo.length !== 8) {
      setErro('CEP precisa ter 8 dígitos.')
      return
    }

    setBuscandoCep(true)
    setErro('')

    try {
      const resp = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`)
      const dados = await resp.json()

      if (dados.erro) {
        setErro('CEP não encontrado.')
        setEnderecoBase(null)
        setBuscandoCep(false)
        return
      }

      setEnderecoBase({
        logradouro: dados.logradouro,
        bairro: dados.bairro,
        cidade: dados.localidade,
        uf: dados.uf,
      })
    } catch {
      setErro('Erro ao buscar CEP. Confira sua conexão.')
    }

    setBuscandoCep(false)
  }

  function montarEnderecoCep(numeroAtual) {
    if (!enderecoBase) return
    const partes = [
      [enderecoBase.logradouro, numeroAtual].filter(Boolean).join(', '),
      enderecoBase.bairro,
      `${enderecoBase.cidade} - ${enderecoBase.uf}`,
      `CEP ${cep}`,
    ].filter(Boolean)
    onChange(partes.join(', '))
    onEscolher(partes.join(', '), null, null)
  }

  return (
    <div className="relative flex-1">
      <div className="flex gap-2 mb-2 text-xs">
        <button
          type="button"
          onClick={() => setModo('busca')}
          className={`px-2 py-1 rounded ${modo === 'busca' ? 'bg-ambar-500 text-grafite-950 font-bold' : 'bg-grafite-800 text-grafite-400'}`}
        >
          Buscar nome/endereço
        </button>
        <button
          type="button"
          onClick={() => setModo('cep')}
          className={`px-2 py-1 rounded ${modo === 'cep' ? 'bg-ambar-500 text-grafite-950 font-bold' : 'bg-grafite-800 text-grafite-400'}`}
        >
          Buscar por CEP
        </button>
      </div>

      {modo === 'busca' ? (
        <div className="flex gap-2">
          <input
            value={valor}
            onChange={(e) => handleDigitar(e.target.value)}
            placeholder={placeholder || 'Nome do lugar, rua e número...'}
            className="flex-1 px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 text-sm"
          />
          <button
            type="button"
            onClick={usarLocalizacaoAtual}
            disabled={usandoLocalizacao}
            title="Usar minha localização atual"
            className="px-3 py-2 rounded-cracha bg-grafite-700 text-grafite-200 text-sm shrink-0 disabled:opacity-50"
          >
            {usandoLocalizacao ? '...' : '📍'}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              value={cep}
              onChange={(e) => setCep(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="00000000"
              className="w-28 px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 text-sm font-tabular"
            />
            <button
              type="button"
              onClick={buscarCep}
              disabled={buscandoCep}
              className="px-3 py-2 rounded-cracha bg-grafite-700 text-grafite-200 text-sm disabled:opacity-50"
            >
              {buscandoCep ? 'Buscando...' : 'Buscar CEP'}
            </button>
          </div>

          {enderecoBase && (
            <div className="bg-grafite-800/50 rounded-cracha p-2 text-xs text-grafite-300 space-y-2">
              <p>{enderecoBase.logradouro}, {enderecoBase.bairro} — {enderecoBase.cidade}/{enderecoBase.uf}</p>
              <input
                value={numero}
                onChange={(e) => { setNumero(e.target.value); montarEnderecoCep(e.target.value) }}
                placeholder="Número"
                className="w-full px-3 py-2 rounded-cracha bg-grafite-800 border border-grafite-700 text-sm"
              />
            </div>
          )}
        </div>
      )}

      {erro && <p className="text-vermelho-500 text-xs mt-1">{erro}</p>}
      {buscando && <p className="text-grafite-500 text-xs mt-1">Buscando...</p>}

      {sugestoes.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full bg-grafite-800 border border-grafite-700 rounded-cracha overflow-hidden shadow-lg">
          {sugestoes.map((s) => (
            <li key={s.place_id}>
              <button
                type="button"
                onClick={() => escolherSugestao(s)}
                className="w-full text-left px-3 py-2 text-xs hover:bg-grafite-700 text-grafite-200"
              >
                {ehEstabelecimentoNomeado(s) && <span className="text-ambar-500 font-semibold">{s.namedetails?.name || s.name} — </span>}
                {s.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}