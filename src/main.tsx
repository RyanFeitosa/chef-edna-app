import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { initStorage, reauthorizeFolder, forgetFolder, storageFolderName, listSnapshots, rawStored, restoreSnapshot, type Snapshot } from './lib/storage'

// Sem internet, fotos externas que ainda não estão no cache mostram uma imagem da marca
document.addEventListener('error', (e) => {
  const el = e.target as HTMLImageElement
  if (el.tagName === 'IMG' && !el.dataset.fallback) {
    el.dataset.fallback = '1'
    el.src = '/img/sem-foto.svg'
  }
}, true)

// Tabelas .rtable: cada célula ganha o nome da coluna, que aparece no celular (layout em cartões)
const label = () => document.querySelectorAll<HTMLTableElement>('table.rtable').forEach((t) => {
  const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent?.trim() ?? '')
  t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => {
    if (heads[i] && i > 0 && !td.hasAttribute('colspan')) td.setAttribute('data-l', heads[i])
  }))
})
// Agrupa as mudanças do mesmo quadro: antes rodava a cada alteração da página inteira
let labelQueued = false
new MutationObserver(() => {
  if (labelQueued) return
  labelQueued = true
  requestAnimationFrame(() => { labelQueued = false; label() })
}).observe(document.body, { childList: true, subtree: true })

const root = ReactDOM.createRoot(document.getElementById('root')!)
const start = () => root.render(<React.StrictMode><App /></React.StrictMode>)

/** Pasta de dados já escolhida, mas o navegador pede um clique para liberar de novo */
function Reconnect() {
  const [err, setErr] = React.useState('')
  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#f5f2f0', fontFamily: 'Jost, system-ui, sans-serif', color: '#231a1d' }}>
      <div style={{ maxWidth: 440, background: '#fff', borderRadius: 24, padding: 28, boxShadow: '0 8px 30px rgba(0,0,0,.08)' }}>
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, margin: 0 }}>Liberar a pasta de dados</h1>
        <p style={{ margin: '12px 0' }}>Seus dados estão na pasta <b>{storageFolderName()}</b>. Por segurança, o navegador pede um clique para abrir a pasta de novo.</p>
        <button style={{ background: '#8a1a24', color: '#fff', border: 0, borderRadius: 999, padding: '12px 22px', fontSize: 16, cursor: 'pointer' }} onClick={async () => { if (await reauthorizeFolder()) location.reload(); else setErr('Não foi liberado. Toque em "Permitir" na pergunta do navegador.') }}>Liberar a pasta</button>
        {err && <p style={{ color: '#a02020' }}>{err}</p>}
        <p style={{ fontSize: 13, color: '#6b5e62', marginTop: 20 }}>Prefere deixar de usar a pasta? <a href="#" onClick={async (e) => { e.preventDefault(); await forgetFolder(); location.reload() }}>Voltar ao armazenamento do navegador</a> (usa a última cópia dos dados guardada no navegador; as fotos continuam na pasta).</p>
      </div>
    </div>
  )
}

/** Os dados guardados existem mas não consegui ler. NÃO abre o app vazio (o primeiro salvamento apagaria o que está guardado): oferece recuperar. */
function Recover({ error }: { error: string }) {
  const [snaps, setSnaps] = React.useState<Snapshot[]>([])
  const [msg, setMsg] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  React.useEffect(() => { void listSnapshots().then(setSnaps).catch(() => null) }, [])
  const box = { background: '#fff', borderRadius: 24, padding: 28, boxShadow: '0 8px 30px rgba(0,0,0,.08)', maxWidth: 520, width: '100%' } as const
  const btn = (primary: boolean) => ({ background: primary ? '#8a1a24' : 'transparent', color: primary ? '#fff' : '#8a1a24', border: primary ? 0 : '1px solid #8a1a24', borderRadius: 999, padding: '0 20px', minHeight: 44, fontSize: 15, cursor: 'pointer' }) as const
  const download = async () => {
    const files = await rawStored()
    if (!files.length) return setMsg('Não há nada legível para baixar.')
    for (const f of files) {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([f.text], { type: 'application/json' }))
      a.download = f.name
      a.click()
    }
    setMsg('Arquivo baixado. Guarde-o: ele pode ser consertado depois.')
  }
  const restore = async (key: string) => {
    setBusy(true)
    try { await restoreSnapshot(key); location.reload() } catch (e) { setBusy(false); setMsg('Não consegui restaurar essa cópia: ' + String((e as Error)?.message ?? e)) }
  }
  const fresh = () => {
    if (window.confirm('Começar vazio vai SUBSTITUIR os dados guardados neste aparelho no primeiro salvamento. Baixe o arquivo antes, se ainda não baixou. Continuar?')) start()
  }
  const fmt = (s: string) => { try { return new Date(s).toLocaleString('pt-BR') } catch { return s } }
  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#f5f2f0', fontFamily: 'Jost, system-ui, sans-serif', color: '#231a1d' }}>
      <div style={box} role="alert">
        <h1 style={{ fontFamily: 'Fraunces, serif', fontSize: 24, margin: 0 }}>Não consegui ler os dados guardados</h1>
        <p style={{ margin: '12px 0' }}>Por segurança, o app não abriu vazio: isso poderia apagar o que está guardado. Seus dados continuam aqui; nada foi alterado.</p>
        <p style={{ fontSize: 13, color: '#6b5e62', overflowWrap: 'anywhere' }}>{error}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, margin: '16px 0' }}>
          <button style={btn(true)} onClick={() => location.reload()}>Tentar de novo</button>
          <button style={btn(false)} onClick={download}>Baixar o arquivo bruto</button>
        </div>
        {snaps.length > 0 && (
          <>
            <p style={{ margin: '8px 0 4px', fontWeight: 600 }}>Restaurar uma cópia automática</p>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {snaps.map((x) => (
                <li key={x.key} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderTop: '1px solid #e7e1dd' }}>
                  <span style={{ flex: 1, fontSize: 14 }}>{fmt(x.at)}{x.note ? <span style={{ display: 'block', fontSize: 12, color: '#6b5e62' }}>{x.note}</span> : null}</span>
                  <button style={btn(false)} disabled={busy} onClick={() => restore(x.key)}>Restaurar</button>
                </li>
              ))}
            </ul>
          </>
        )}
        {msg && <p style={{ color: '#6b5e62', fontSize: 14 }}>{msg}</p>}
        <p style={{ fontSize: 13, color: '#6b5e62', marginTop: 20 }}>Último recurso: <a href="#" onClick={(e) => { e.preventDefault(); fresh() }}>abrir vazio mesmo assim</a>.</p>
      </div>
    </div>
  )
}

initStorage().then((st) => { if (st === 'precisa-permissao') root.render(<Reconnect />); else start() }).catch((e) => { console.error(e); root.render(<Recover error={String(e?.message ?? e)} />) })
