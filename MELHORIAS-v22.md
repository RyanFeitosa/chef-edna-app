# Versão 22: temas, ERP, documentos e site

Gerar o site: `npm install` e `npm run build:site`. A pasta `dist` vai para o Netlify (`netlify-pronto` já está com ela).
Os dados locais, o banco online e o funcionamento offline não mudaram.

## Temas (Configurações > Aparência, ou o botão de tema no topo)
- **Claro** (#FAFAFA / #FFFFFF, bordas #E5E7EB), **Escuro** (#09090B, #121215, #18181B) e **Vidro** (escuro com painéis translúcidos, desfoque e reflexo), mais o **Automático** (segue o sistema).
- O botão do topo gira Claro > Escuro > Vidro. Quem já tinha Claro, Escuro ou Automático salvo continua com a escolha.
- Vidro é o escuro com `data-skin="glass"`: todas as regras do escuro valem, e o vidro só acrescenta as camadas. Com "reduzir transparência" no sistema, o vidro fica opaco.

## Combinações de cor (só no ERP, no login e no App fácil)
Vermelho escuro (padrão), **Verde militar**, **Azul escuro** e **Amarelo pastel** (menu e fundo em creme, botões em ouro queimado), cada uma com destaque, fundo claro, realce e cinza escuro próprios, nos temas claro, escuro e vidro. As combinações antigas continuam disponíveis. O site público e os documentos mantêm as cores da marca.

## ERP / CRM
- Transições de 150 ms, sem animação de entrada; botões sem "pulinho".
- Hierarquia de ações: primária (cheia), secundária (contorno), discreta (fantasma) e destrutiva (vermelha: `btn-danger` e `btn-danger-ghost`). Em Documentos, "Excluir" ficou separado e vermelho; "Salvar" é o botão principal.
- Tabelas: cabeçalho fixo, linha realçada ao passar o mouse, números alinhados. Selos de situação com borda fina. Campos e rótulos com mais respiro.
- Menu lateral, botões e cabeçalhos usam as variáveis da combinação de cor.

## Documentos
- **Baixar PDF** agora salva o arquivo direto (várias páginas A4, fontes da marca, links clicáveis). Se algo falhar, abre a impressão como antes. Em todos os lugares que diziam "PDF": Documentos, Relatórios, Lista de staff, Ordem de cozinha, editor e App fácil.
- **Imprimir** ficou como botão à parte (Documentos, editor e App fácil).
- Barra de visualização com **zoom** (50% a 200%) e "Folha A4"; o mesmo zoom no editor de documentos.
- O documento é sempre papel branco, nos 3 temas e no modo escuro do sistema. Na impressão: sem cores do app, sem vidro, sem página em branco no final.
- As bibliotecas do PDF (`jspdf`, `html-to-image`) só são baixadas na primeira vez que se gera um PDF; o app abre igual de rápido.

## Site
- Entrada escalonada na capa, botões com resposta ao toque, cartões que sobem de leve e brilham seguindo o cursor (só `transform`, `translate` e `opacity`). Respeita "reduzir movimento".
- Nova seção **Por dentro do app**: maquete com dados de exemplo (Painel com gráfico clicável, Agenda que expande, Orçamento com convidados e pacote). Nada é salvo.

## Não feito / a saber
- O PDF é uma imagem nítida de cada página (não tem texto selecionável). Os links continuam clicáveis.
- Testado em Chrome (headless). Não testado em Safari/iPhone nem no Firefox.
- No Vidro, telas muito carregadas em celulares fracos podem pesar um pouco por causa do desfoque; o Escuro é a opção leve.
