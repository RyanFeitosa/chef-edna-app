# Melhorias da v21 (auditoria PWA, dados e uso no celular)

Gerar o site: `npm install` e depois `npm run build:site` (o mesmo que `npx vite build -c vite.local.config.ts && node scripts/gerar-sw.mjs`). A pasta `dist` vai para o Netlify (mesmo endereço de sempre, para não perder dados).

## O que mudou

### Aplicativo e modo offline
- `scripts/gerar-sw.mjs` + `scripts/sw-template.js`: novo service worker.
  - Guarda a página e o que ela precisa para abrir (essenciais). Fotos e PDF entram em melhor esforço.
  - Nunca guarda HTML no lugar de JS/CSS/imagem.
  - Versão nova não troca no meio do uso: o app mostra "Há uma versão nova do app" e atualiza ao tocar em **Atualizar**.
  - O nome do cache vem do conteúdo (mesmo site, mesmo `sw.js`), página `offline.html` e cache de fotos limitado a 150.
- `src/lib/pwa.ts` e `src/components/StatusBar.tsx`: barra de avisos (sem internet, versão nova, janela desatualizada, armazenamento com problema) e a pergunta por versão nova ao abrir, ao voltar para o app e a cada hora.
- `public/manifest*.webmanifest`: sem trava de orientação; "App fácil" ganhou `id` próprio; atalhos (Painel, Pedir evento).
- `index.html`: tela de abertura enquanto o código carrega, `<noscript>`, metas do iPhone.
- `public/_headers`: o Netlify sempre confere `sw.js`, `index.html` e manifestos; arquivos com hash ficam guardados por um ano.

### Dados (o formato dos dados locais NÃO mudou)
- `src/lib/storage.ts`:
  - Falha ao LER os dados não abre o app vazio: aparece a tela de recuperação (`main.tsx`), com baixar o arquivo bruto e restaurar as cópias automáticas.
  - IndexedDB que não abre é tentado de novo; se continuar falhando, a barra avisa e nada é enviado ao banco online.
  - O espelho no navegador é gravado ANTES da pasta; se a pasta falhar, o app sabe que ela ficou atrasada.
  - Duas janelas abertas ao mesmo tempo: a janela desatualizada para de salvar e pede para recarregar, em vez de apagar o trabalho da outra.
  - Fotos sem uso há mais de 24 h (e que nenhuma cópia usa) são limpas; foto sumida gera aviso.
  - Sem `crypto.subtle` (página não segura) o app continua salvando.
- `src/lib/sync.ts`: a cópia de conflito agora vai para o IndexedDB (aparece em Dados e backup, "Cópias automáticas") em vez do localStorage; se não der para guardá-la, os dados não são trocados. O eco do próprio envio não sobrescreve mais o que foi digitado durante o envio. Pedidos do site só saem do banco online depois de gravados no aparelho.
- `src/lib/cloud.ts`, `src/lib/outbox.ts`, `landing/Order.tsx`, `landing/Landing.tsx`: o erro do Supabase agora é visto. Pedidos e avaliações que não chegam ficam numa fila e são reenviados ao voltar a internet. O site não diz mais "Pedido enviado!" quando o app da Chef não recebeu; o WhatsApp continua sendo o canal principal.
- `src/lib/library.ts`, `src/lib/site.ts`: o cardápio público e os dados do site (WhatsApp, avisos) ficam guardados para quando não houver internet.
- `src/lib/version.ts`: 21. Na primeira abertura a v21 faz sozinha uma cópia dos dados (já era assim a cada versão).

### Celular e computador
- `src/index.css`: botões e chips com no mínimo 44 px de altura em telas de toque (sem mudar o computador); margens para o recorte (notch) e a barra de gestos; modo "janela" do app instalado.
- Cabeçalhos do site, dos pedidos e do App fácil, rodapé dos modais e avisos respeitam a área segura.

## Não feito (decisões suas)
- Sincronizar sem as fotos dentro do JSON do banco online (muda o formato no Supabase).
- `servidor.ps1` (abrir no computador): ainda devolve a página inicial com 200 para arquivo inexistente. O novo service worker não guarda isso, então não causa mais problema.

## Como testar
**Offline no computador (Chrome/Edge):** abra o site, espere uns segundos, recarregue uma vez. F12 > Application > Service Workers deve mostrar "activated" e Cache Storage um cache `chef-edna-...`. Marque Offline (aba Network ou Service Workers) e recarregue: o app abre e aparece "Sem internet". Desmarque: aparece "A internet voltou".

**Versão nova:** publique de novo; com o app aberto, em até alguns segundos (ou ao voltar para a aba) aparece "Há uma versão nova do app" > Atualizar.

**No celular:** abra o endereço do Netlify (https) no Chrome ou Safari, instale ("Adicionar à tela inicial"), abra uma vez com internet, ponha em modo avião e abra o ícone. Faça um pedido de teste em modo avião: aparece o aviso de fila; ao desligar o modo avião a mensagem de envio chega ao app da Chef.

**Duas janelas:** abra o app em duas abas, altere algo numa: a outra mostra "O app foi alterado em outra janela".
