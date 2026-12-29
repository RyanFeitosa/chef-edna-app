import { useEffect, useRef, useState } from 'react'
import { adoptFolder, fmtBytes, folderSupported, listSnapshots, measureUsage, pickFolder, snapshotJson, storageMode, type PickResult, type Snapshot, type Usage } from '@/lib/storage'
import { toast } from '@/lib/toast'
import { Cloud, Download, FolderOpen, RefreshCw, Upload } from 'lucide-react'
import { Field, Input, Modal } from '@/components/ui'
import { cloud, cloudConfig, cloudFromBuild, saveCloudConfig } from '@/lib/cloud'
import type { SyncStatus } from '@/lib/sync'
import { migrate, useDB, type DB } from '@/lib/store'
import { fmtDate, saveFile, TODAY } from '@/lib/utils'

const LAST = 'chef-edna-ultimo-backup'
const getLast = () => { try { return localStorage.getItem(LAST) ?? '' } catch { return '' } }

/** Cópia de segurança: os dados ficam só no navegador deste aparelho */
type Sync = { status: SyncStatus; lastSync: string; syncNow: () => Promise<void> }
const fmtAt = (iso: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')

export default function Backup({ onClose, sync }: { onClose: () => void; sync: Sync }) {
  const { db, set, clearAll } = useDB()
  const [armClear, setArmClear] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<DB | null>(null)
  const [msg, setMsgRaw] = useState('')
  const setMsg = (m: string) => { setMsgRaw(m); if (m) toast(m, /^(Não|A URL|A chave|O Supabase|Conectou, mas)/.test(m) ? 'erro' : /^Testando/.test(m) ? 'info' : 'ok') }
  const [last, setLast] = useState(getLast)
  const [snaps, setSnaps] = useState<Snapshot[]>([])
  useEffect(() => { void listSnapshots().then(setSnaps).catch(() => null) }, [])
  const snapGet = async (k: string, then: 'baixar' | 'restaurar') => {
    const json = await snapshotJson(k)
    if (!json) return setMsg('Não consegui abrir essa cópia.')
    if (then === 'restaurar') return read(new File([json], 'copia.json', { type: 'application/json' }))
    await saveFile(`chef-edna-antes-de-atualizar-${k.slice(5, 15)}.json`, new Blob([json], { type: 'application/json' }))
  }

  const download = async () => {
    const name = `chef-edna-backup-${TODAY}.json`
    const blob = new Blob([JSON.stringify(db)], { type: 'application/json' })
    const f = new File([blob], name, { type: 'application/json' })
    // No celular, compartilhar costuma ser o jeito mais fácil de guardar o arquivo (Drive, WhatsApp, e-mail)
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
    if (matchMedia('(pointer: coarse)').matches && nav.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f], title: name }) } catch { return }
    } else if (!(await saveFile(name, blob))) return
    try { localStorage.setItem(LAST, TODAY) } catch { /* sem registro */ }
    setLast(TODAY)
    setMsg('Backup gerado. Guarde o arquivo num lugar seguro: ele tem os dados bancários.')
  }
  const read = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as DB
      if (!Array.isArray(d.events) || !Array.isArray(d.docs) || !d.settings) throw new Error('formato')
      setPending(migrate(d))
      setMsg('')
    } catch {
      setMsg('Não consegui ler esse arquivo. Escolha um backup .json gerado por este app.')
    }
  }

  return (
    <Modal title="Seus dados e backup" onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Fechar</button>}>
      <div className="space-y-4 text-sm">
        {cloud() ? (
          <div className="rounded-2xl bg-[#e9f6ee] p-4 space-y-2">
            <p className="flex items-center gap-2 font-medium"><Cloud size={16} className="text-[#3aa66a]" /> Banco online ligado</p>
            <p>Tudo o que você lança aqui vai para o banco online e aparece no celular e no computador. Sem internet, fica salvo no aparelho e sobe quando a conexão voltar.</p>
            <p className="text-ink-soft">{sync.status === 'ok' ? `Sincronizado${sync.lastSync ? ` em ${fmtAt(sync.lastSync)}` : ''}.` : sync.status === 'syncing' ? 'Sincronizando…' : sync.status === 'offline' ? 'Sem internet agora. As mudanças estão guardadas neste aparelho.' : 'Não consegui falar com o banco online. Confira a internet e tente de novo.'}</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-outline btn-sm" onClick={sync.syncNow}><RefreshCw size={15} /> Sincronizar agora</button>
              {!cloudFromBuild() && <button className="btn btn-ghost btn-sm" onClick={() => { saveCloudConfig(null); location.reload() }}>Desligar neste aparelho</button>}
            </div>
          </div>
        ) : <>
        <div className="rounded-2xl bg-wine-50 p-4 space-y-2">
          <p><b>Onde os dados ficam hoje:</b> {storageMode() === 'pasta' ? <>tudo é salvo automaticamente na <b>pasta que você escolheu</b>, abaixo.</> : <>tudo é salvo automaticamente no navegador <b>deste aparelho</b>.</>} Fechar o app ou desligar o celular não apaga nada.</p>
          <p><b>O que ainda não acontece:</b> o celular e o computador não se enxergam. O que você lança num aparelho não aparece no outro, e limpar os dados do navegador apaga tudo.</p>
          <p>Por isso, baixe um backup de vez em quando. Para levar os dados de um aparelho para o outro, baixe aqui e restaure lá.</p>
        </div>
        <Connect />
        </>}
        <StoragePanel />
        <p className="text-ink-soft">{last ? `Último backup neste aparelho: ${fmtDate(last)}.` : 'Nenhum backup feito neste aparelho ainda.'}</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={download}><Download size={16} /> Baixar backup</button>
          <button className="btn btn-outline" onClick={() => file.current?.click()}><Upload size={16} /> Restaurar backup</button>
          <input ref={file} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = '' }} />
        </div>
        {snaps.length > 0 && (
          <div className="rounded-2xl border border-line p-4 space-y-2">
            <p><b>Cópias automáticas ao atualizar o app:</b> cada vez que o app muda de versão ele guarda os dados como estavam. Se algo parecer sumido, restaure uma delas.</p>
            <ul className="divide-y divide-line">
              {snaps.map((x) => (
                <li key={x.key} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="flex-1 min-w-40">{fmtAt(x.at)}<span className="block text-xs text-ink-soft">{x.note ?? (x.from ? `antes da versão ${x.to} (estava na ${x.from})` : `antes da versão ${x.to}`)}</span></span>
                  <button className="btn btn-ghost btn-sm" onClick={() => snapGet(x.key, 'baixar')}><Download size={15} /> Baixar</button>
                  <button className="btn btn-outline btn-sm" onClick={() => snapGet(x.key, 'restaurar')}>Restaurar</button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {pending && (
          <div className="rounded-2xl border border-wine p-4 space-y-3" role="alert">
            <p>O backup tem <b>{pending.events.length} eventos</b>, <b>{pending.docs.length} documentos</b> e <b>{pending.cash.length} lançamentos</b>. Restaurar <b>substitui tudo</b> o que está neste aparelho agora.</p>
            <div className="flex gap-2">
              <button className="btn bg-wine text-white" onClick={() => { set(() => pending, true); setPending(null); setMsg('Backup restaurado.') }}>Substituir pelos dados do backup</button>
              <button className="btn btn-ghost" onClick={() => setPending(null)}>Cancelar</button>
            </div>
          </div>
        )}
        {msg && <p role="status" className="text-ink-soft">{msg}</p>}
        <div className="rounded-2xl border border-line p-4 space-y-2">
          <p><b>Começar do zero:</b> apaga os eventos, documentos, lançamentos, estoque e equipe de exemplo. Ficam os dados da empresa, as contas bancárias e as opções salvas (pratos, bebidas, cartas). Baixe um backup antes.</p>
          {armClear
            ? <div className="flex flex-wrap gap-2"><button className="btn bg-wine text-white btn-sm" onClick={() => { clearAll(); setArmClear(false); setMsg('Pronto: o app está vazio para os dados reais.') }}>Apagar tudo e começar do zero</button><button className="btn btn-ghost btn-sm" onClick={() => setArmClear(false)}>Cancelar</button></div>
            : <button className="btn btn-outline btn-sm" onClick={() => setArmClear(true)}>Começar do zero</button>}
        </div>
      </div>
    </Modal>
  )
}

/** Liga o banco online colando o endereço e a chave pública do Supabase (passo a passo em supabase/LEIA-ME.md) */
export function Connect({ startOpen = false }: { startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const [f, setF] = useState(cloudConfig() ?? { url: '', key: '' })
  const [msg, setMsgRaw] = useState('')
  const setMsg = (m: string) => { setMsgRaw(m); if (m) toast(m, /^(Não|A URL|A chave|O Supabase|Conectou, mas)/.test(m) ? 'erro' : /^Testando/.test(m) ? 'info' : 'ok') }
  const [busy, setBusy] = useState(false)
  // Aceita a URL com /rest/v1, sem https ou só o código do projeto; limpa espaços e aspas da chave
  const norm = () => {
    let u = f.url.trim().replace(/\s+/g, '').replace(/^["']|["']$/g, '')
    if (/^[a-z0-9]{10,}$/i.test(u)) u = `https://${u}.supabase.co`
    if (!/^https?:\/\//.test(u)) u = `https://${u}`
    const m = u.match(/^https?:\/\/[^/]+/)
    return { url: m ? m[0].replace(/^http:/, 'https:') : u, key: f.key.replace(/\s+/g, '').replace(/^["']|["']$/g, '') }
  }
  const connect = async () => {
    const c = norm()
    if (!/^https:\/\/[\w.-]+\.[a-z]{2,}$/i.test(c.url)) return setMsg('A URL deve ser parecida com https://xxxx.supabase.co.')
    if (c.key.length < 20) return setMsg('A chave parece incompleta. Copie de novo a chave anon ou publishable.')
    setBusy(true)
    setMsg('Testando a conexão…')
    try {
      const r = await fetch(`${c.url}/rest/v1/catalog?select=id&limit=1`, { headers: { apikey: c.key } })
      if (r.status === 401 || r.status === 403) { setBusy(false); return setMsg('O Supabase recusou a chave. Confira se copiou a chave anon ou publishable inteira.') }
      if (!r.ok) {
        const t = await r.text()
        if (/catalog|PGRST2/.test(t)) { setBusy(false); return setMsg('Conectou, mas as tabelas não existem. Rode o schema.sql no SQL Editor do Supabase e tente de novo.') }
      }
    } catch {
      setBusy(false)
      return setMsg('Não consegui falar com o Supabase deste lugar. A prévia do Claude bloqueia conexões externas: use o app do zip (localhost:8788) no computador. Confira também a URL.')
    }
    saveCloudConfig(c)
    location.hash = '#/login'
    location.reload()
  }
  if (!open) return <button className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}><Cloud size={15} /> Ligar banco online (Supabase)</button>
  return (
    <div className="rounded-2xl border border-line p-4 space-y-3">
      <p>Cole os dados do seu projeto no Supabase (em <b>Project Settings &gt; API</b>). Depois o app pede o login do Supabase.</p>
      <Field label="Project URL"><Input placeholder="https://xxxx.supabase.co" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></Field>
      <Field label="Chave anon / publishable"><Input value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></Field>
      <div className="flex gap-2">
        <button className="btn btn-primary btn-sm" disabled={busy || !f.url.trim() || !f.key.trim()} onClick={connect}>{busy ? 'Testando…' : 'Ligar e entrar'}</button>
        {!startOpen && <button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancelar</button>}
      </div>
      {msg && <p role="status" className="text-sm text-ink-soft">{msg}</p>}
    </div>
  )
}

/** Onde os dados ficam (pasta do computador ou navegador) e quanto espaço ocupam */
function StoragePanel() {
  const { db } = useDB()
  const [u, setU] = useState<Usage | null>(null)
  const [pick, setPick] = useState<PickResult | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { measureUsage().then(setU) }, [])
  const mode = storageMode()
  const choose = async () => {
    const p = await pickFolder()
    if (!p) return
    if (p.hasData) setPick(p)
    else await go(p, false)
  }
  const go = async (p: PickResult, useFolder: boolean) => {
    setBusy(true)
    try { await adoptFolder(p, useFolder, db); toast('Pasta ligada. Recarregando…'); setTimeout(() => location.reload(), 600) }
    catch { setBusy(false); toast('Não consegui gravar nessa pasta. Escolha outra.', 'erro') }
  }
  const total = u ? u.jsonBytes + u.photoBytes : 0
  return (
    <div className="rounded-2xl border border-line p-4 space-y-2">
      <p className="flex items-center gap-2 font-medium"><FolderOpen size={16} className="text-wine" /> {mode === 'pasta' ? `Dados na pasta "${u?.folder ?? ''}" do computador` : mode === 'navegador' ? 'Dados no armazenamento do navegador (IndexedDB)' : 'Dados no armazenamento simples do navegador (limite de ~5 MB)'}</p>
      {u && (
        <p className="text-ink-soft">
          Usado: <b>{fmtBytes(total)}</b> ({fmtBytes(u.jsonBytes)} de dados + {u.photoCount} {u.photoCount === 1 ? 'foto' : 'fotos'} com {fmtBytes(u.photoBytes)}).
          {mode !== 'pasta' && u.quota ? ` O navegador reserva cerca de ${fmtBytes(u.quota)} para este app${u.persisted ? ' (guardado com proteção contra limpeza automática)' : ''}.` : ''}
          {mode === 'pasta' ? ' Limite: o espaço livre do disco. As fotos ficam na subpasta fotos, e uma cópia diária dos dados na subpasta backups.' : ''}
        </p>
      )}
      {mode !== 'pasta' && (folderSupported()
        ? <>
            <p className="text-ink-soft">No computador (Chrome ou Edge) você pode guardar tudo numa pasta sua, sem o limite do navegador. Ao reabrir, basta um clique para liberar a pasta.</p>
            {pick
              ? <div className="rounded-xl bg-wine-50 p-3 space-y-2" role="alert">
                  <p>A pasta <b>{pick.handle.name}</b> já tem dados do app. O que fazer?</p>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => go(pick, true)}>Usar os dados da pasta</button>
                    <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => go(pick, false)}>Copiar os deste aparelho para a pasta (substitui os da pasta)</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setPick(null)}>Cancelar</button>
                  </div>
                </div>
              : <button className="btn btn-outline btn-sm" onClick={choose}><FolderOpen size={15} /> Escolher pasta de dados</button>}
          </>
        : <p className="text-ink-soft">Este navegador não deixa escolher uma pasta (comum no celular). Os dados ficam guardados no navegador, e as fotos novas são reduzidas para ocupar menos.</p>)}
    </div>
  )
}
