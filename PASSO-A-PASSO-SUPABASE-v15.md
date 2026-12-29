# Ligar o app ao Supabase (banco online) — Versão 15

Leva uns 15 minutos e só precisa ser feito uma vez. O plano gratuito é suficiente.
Com o banco online: celular e computador mostram os mesmos dados, os pedidos e avaliações do site chegam sozinhos no app e os pratos novos aparecem para os clientes.

## 1. Criar o projeto
1. Entre em https://supabase.com e crie a conta (pode usar o Google).
2. **New project** → nome `chef-edna`, região **South America (São Paulo)**, crie e guarde a senha do banco.
3. Espere 1 a 2 minutos até ficar pronto.

## 2. Criar as tabelas
1. Menu **SQL Editor → New query**.
2. Abra o arquivo `supabase/schema.sql` (vai junto no zip do código), copie tudo, cole e clique em **Run**. Deve aparecer "Success".
   - Se você já tinha rodado a versão anterior, pode rodar de novo: é seguro. (A v15 não muda o schema.)

## 3. Criar o seu login
1. **Authentication → Users → Add user → Create new user**: e-mail e senha que você vai usar no app, com **Auto Confirm User** marcado.
2. No **SQL Editor**, rode (troque pelo seu e-mail):
```sql
insert into public.admins (user_id) select id from auth.users where email = 'seu-email@exemplo.com' on conflict do nothing;
```
3. **Authentication → Sign In / Providers**: desligue **Allow new users to sign up**.

## 4. Copiar endereço e chave
**Project Settings → API**: copie a **Project URL** (`https://xxxx.supabase.co`) e a chave **anon / publishable**. Nunca use a `service_role`.

## 5. Ligar no app
1. Entre no app → **Configurações → Nuvem (Supabase)**.
2. Cole a **Project URL** e a **chave**, toque em **Ligar e entrar**. O app testa a conexão e avisa o que estiver errado (chave recusada, tabelas que faltam etc.).
3. Entre com o e-mail e a senha do passo 3.
4. Ligue primeiro no aparelho que tem os dados certos: ele envia os dados para o banco, e os outros aparelhos recebem depois.

## 6. Para o site dos clientes (Netlify)
No Netlify, em **Site configuration → Environment variables**, crie:
- `VITE_SUPABASE_URL` = a Project URL
- `VITE_SUPABASE_ANON_KEY` = a chave anon/publishable

e publique de novo (o site precisa ser gerado com essas variáveis; use o zip de código `chef-edna-v15-codigo.zip`, `npm ci` e `npm run build`). Sem isso, os pedidos do site não chegam ao app.

## Problemas comuns
- **"O Supabase recusou a chave"**: copie de novo a chave inteira (anon/publishable).
- **"Conectou, mas as tabelas não existem"**: rode o `schema.sql` (passo 2).
- **Entra mas não sincroniza**: confira se rodou o `insert into public.admins` com o e-mail certo (passo 3).
