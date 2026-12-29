# Ligar o app ao banco online (Supabase)

Com o banco online:

- o celular e o computador mostram os mesmos dados;
- os pedidos feitos no site chegam sozinhos na área administrativa;
- os pratos novos que a Chef cadastra aparecem no site para os clientes.

Leva uns 15 minutos. O plano gratuito do Supabase é suficiente para começar.

## 1. Criar o projeto

1. Entre em https://supabase.com e crie uma conta (pode usar o Google).
2. Clique em **New project**.
   - Nome: `chef-edna`
   - Senha do banco: crie uma forte e guarde.
   - Região: **South America (São Paulo)**.
3. Espere o projeto ficar pronto (1 a 2 minutos).

## 2. Criar as tabelas

1. No menu da esquerda, abra **SQL Editor** e clique em **New query**.
2. Abra o arquivo `schema.sql` (está nesta pasta), copie **tudo** e cole no editor.
3. Clique em **Run**. Deve aparecer "Success. No rows returned".

## 3. Criar o seu login de administrador

1. No menu, abra **Authentication > Users** e clique em **Add user > Create new user**.
2. Coloque o e-mail e a senha que você vai usar para entrar no app. Marque **Auto Confirm User**.
3. Volte ao **SQL Editor** e rode esta linha, trocando pelo seu e-mail:

```sql
insert into public.admins (user_id) select id from auth.users where email = 'seu-email@exemplo.com' on conflict do nothing;
```

Para dar acesso a outra pessoa (por exemplo, a Chef), repita o passo 3 com o e-mail dela.

4. Em **Authentication > Sign In / Providers**, desligue **Allow new users to sign up**. Assim ninguém cria conta sozinho.

## 4. Pegar o endereço e a chave

Em **Project Settings > API** (ou **Data API**), copie:

- **Project URL**, que tem a forma `https://xxxx.supabase.co`;
- a chave **anon** ou **publishable**, que é pública e pode ficar no site.

Nunca use a chave **service_role** ou **secret** no app.

## 5. Ligar no app

**Para testar já, sem publicar nada:**

1. Abra o app, entre com o login de demonstração e toque em **Dados e backup**.
2. Toque em **Ligar banco online (Supabase)** e cole a URL e a chave.
3. Entre com o e-mail e a senha do passo 3.

O primeiro aparelho que entrar envia os dados dele para o banco. Por isso, ligue primeiro no aparelho que tem os dados certos. Os outros aparelhos recebem esses dados quando entrarem, e o que eles tinham fica guardado como cópia.

**Para o site dos clientes** (pedidos e pratos novos), o endereço e a chave precisam ir no build:

1. Copie `.env.example` para `.env` e preencha.
2. Rode `npx vite build -c vite.local.config.ts` e publique a pasta `dist`.

Isso só acontece quando você decidir publicar o site.

## Como funciona

- Cada mudança vai para o banco 1,5 segundo depois da última edição.
- Sem internet, tudo fica salvo no aparelho e sobe quando a conexão voltar.
- Se dois aparelhos mudarem ao mesmo tempo, vale a última gravação.
- Os pedidos do site vão para a tabela `orders`. Quando a área administrativa abre, eles passam para os dados do app e saem dessa tabela.
- Os visitantes do site só conseguem **enviar** pedidos e **ler** o cardápio. Nunca veem os dados do ERP.
- O backup em **Dados e backup** continua funcionando. Vale baixar um de vez em quando.
