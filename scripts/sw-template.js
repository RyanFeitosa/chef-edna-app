/* Service worker do Chef Edna (gerado por scripts/gerar-sw.mjs: os marcadores __X__ são trocados no build).
   Regras:
   - A página e o que ela precisa para abrir ficam guardados na instalação (ESSENCIAIS). Se algum falhar, a instalação falha
     e o navegador tenta de novo, em vez de deixar um app pela metade.
   - Fotos, PDF etc. (OPCIONAIS) são guardados em melhor esforço: uma falha não derruba a instalação.
   - Uma versão nova NÃO assume sozinha enquanto o app está aberto. O app mostra "Nova versão disponível" e, no clique,
     manda SKIP_WAITING. Assim os arquivos de nome antigo não somem no meio do uso.
   - Nunca guarda HTML no lugar de JS/CSS/imagem (servidores que respondem 200 com a página inicial para arquivo inexistente). */
const CACHE = '__CACHE__'
const FOTOS = 'chef-edna-fotos'
const MAX_FOTOS = 150
const ESSENCIAIS = __ESSENCIAIS__
const OPCIONAIS = __OPCIONAIS__
const OFFLINE = '/offline.html'
const SEM_FOTO = '/img/sem-foto.svg'
const HTML = /(^|\/)[^/]*\.html$|\/$/

const valida = (res, url) => {
  if (!res || res.status !== 200 || (res.type !== 'basic' && res.type !== 'default')) return false
  const tipo = res.headers.get('content-type') || ''
  return HTML.test(new URL(url, self.location.origin).pathname) || !/text\/html/i.test(tipo)
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE)
    await Promise.all(ESSENCIAIS.map(async (u) => {
      const res = await fetch(new Request(u, { cache: 'reload' }))
      if (!valida(res, u)) throw new Error('Arquivo essencial indisponível: ' + u)
      await c.put(u, res)
    }))
    // opcionais, de 6 em 6, sem derrubar a instalação se algum falhar
    for (let i = 0; i < OPCIONAIS.length; i += 6) {
      await Promise.allSettled(OPCIONAIS.slice(i, i + 6).map(async (u) => {
        const res = await fetch(new Request(u, { cache: 'reload' }))
        if (valida(res, u)) await c.put(u, res)
      }))
    }
  })())
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== FOTOS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs[0]
    if (c) { c.focus(); return c.navigate ? c.navigate(c.url.split('#')[0] + '#/admin/avisos') : undefined }
    return self.clients.openWindow('./#/admin/avisos')
  }))
})

async function local(req, url) {
  const c = await caches.open(CACHE)
  if (req.mode === 'navigate') {
    // a página guardada combina com os arquivos guardados da mesma versão (nada de atualizar só a página em segundo plano)
    const hit = await c.match('/')
    if (hit) return hit
    try { return await fetch(req) } catch { return (await c.match(OFFLINE)) || Response.error() }
  }
  const hit = await c.match(req, { ignoreSearch: true })
  if (hit) return hit
  try {
    const res = await fetch(req)
    if (valida(res, req.url)) c.put(req, res.clone()).catch(() => {})
    return res
  } catch {
    if (req.destination === 'image') return (await c.match(SEM_FOTO)) || Response.error()
    return Response.error()
  }
}

async function aparar(c) {
  const ks = await c.keys()
  for (const k of ks.slice(0, Math.max(0, ks.length - MAX_FOTOS))) await c.delete(k)
}

async function foto(req) {
  const c = await caches.open(FOTOS)
  const hit = await c.match(req)
  if (hit) return hit
  try {
    // com CORS dá para saber se a resposta é boa antes de guardar; sem CORS segue como antes, só sem guardar
    try {
      const res = await fetch(new Request(req.url, { mode: 'cors', credentials: 'omit' }))
      if (res.ok) { c.put(req, res.clone()).then(() => aparar(c)).catch(() => {}); return res }
    } catch { /* o servidor da foto não libera CORS */ }
    return await fetch(req)
  } catch {
    return (await (await caches.open(CACHE)).match(SEM_FOTO)) || Response.error()
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || req.headers.has('range')) return
  const url = new URL(req.url)
  if (url.origin === self.location.origin) {
    if (url.pathname === '/sw.js') return
    e.respondWith(local(req, url))
    return
  }
  if (req.destination === 'image') e.respondWith(foto(req))
})
