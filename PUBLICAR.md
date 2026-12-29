# Como colocar o site da Chef Edna no ar

O app já funciona por completo. Para os clientes acessarem pela internet faltam poucos passos, quase todos de configuração. Nada é publicado sem o seu ok.

## O que já está pronto

- Site público com pedidos de pratos congelados e de eventos, que vão para o WhatsApp e também entram no app.
- Área administrativa: Painel, Avisos, Orçamentos e documentos, Agenda, Financeiro (com lucro por evento), Clientes, Estoque e Gestão RH.
- Banco online (Supabase): celular e computador com os mesmos dados. Os dados da empresa e as contas bancárias também ficam salvos lá, junto com o resto, e só os administradores conseguem ler.
- Funciona sem internet e pode ser instalado como aplicativo no celular.

## O que falta (checklist)

1. **Confirmar o login no Supabase.** Entre no app com o seu e-mail e senha. Em "Dados e backup" deve aparecer "Sincronizado".
2. **Apagar os dados de exemplo.** Em "Dados e backup", baixe um backup e toque em "Começar do zero". Ficam os dados da empresa, as contas e os pratos salvos.
3. **Preencher os dados reais.** Em "Dados da empresa": CPF e endereço no texto do contrato e as contas bancárias (dá para importar o arquivo `contas-bancarias.json`).
4. **Trocar as últimas fotos de banco de imagens.** Ainda são fotos genéricas: a foto grande do topo do site, as 2 fotos da seção de eventos e as fotos das categorias Massas, Panquecas e Sopas dos congelados. Basta mandar fotos da Chef.
5. **Gerar a versão final do site com o banco ligado.** O endereço e a chave **anon** (ou publishable) do Supabase precisam ir dentro do site, para os pedidos dos visitantes chegarem sozinhos. Essa chave é pública e pode ser enviada. Nunca envie a chave service_role/secret nem senhas.
6. **Publicar** (passo a passo abaixo).
7. **Domínio próprio** (opcional), por exemplo `chefednafrancysca.com.br`.

## Publicar no Netlify (gratuito)

1. Crie uma conta em https://app.netlify.com (pode entrar com o Google).
2. Abra https://app.netlify.com/drop e arraste a pasta `site` da versão final.
3. Em poucos segundos o site está no ar num endereço como `chef-edna.netlify.app`. Em **Site configuration > Change site name** dá para escolher o nome.
4. Para atualizar depois, arraste a pasta nova em **Deploys**.

O HTTPS (cadeado) é automático.

## Domínio próprio (opcional)

1. Registre o domínio em https://registro.br (cerca de R$ 40 por ano para `.com.br`).
2. No Netlify: **Domain management > Add a domain** e siga as instruções. Ele mostra os servidores DNS para colocar no registro.br.
3. Em até algumas horas o domínio passa a abrir o site, já com HTTPS.

## Ajuste no Supabase depois de publicar

Em **Authentication > URL Configuration**, coloque o endereço do site em **Site URL** (por exemplo `https://chef-edna.netlify.app`).

## Instalar no celular

- **Android (Chrome):** abra o site, toque nos três pontinhos e em **Instalar app**.
- **iPhone (Safari):** abra o site, toque em **Compartilhar** e em **Adicionar à Tela de Início**.

A área administrativa fica em `seu-site/#/login`.
