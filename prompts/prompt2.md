# Prompt 2 — Autenticação e Acessibilidade Base

Vamos criar a autenticação do sistema **Hub Familiar** usando o Neon Auth configurado no projeto.

## Tela de Login

- Campo de email
- Campo de senha
- Botão "Entrar"
- Link "Não tem conta? Cadastre-se"

## Tela de Cadastro

- Campo de nome completo (da família ou responsável)
- Campo de email
- Campo de senha (mínimo 9 caracteres)
- Campo de confirmar senha
- Botão "Criar conta"
- Link "Já tem conta? Faça login"

## Regras importantes

- Configurar as URLs públicas do Neon Auth e Neon Data API via variáveis de ambiente no `.env` (`VITE_NEON_AUTH_URL` e `VITE_NEON_DATA_API_URL`), documentando em `.env.example` e mantendo `.env` no `.gitignore` (nunca hardcodar URLs ou chaves no código)
- No primeiro acesso após o cadastro/login, garantir via `upsert`/verificação a criação das pastas padrão na tabela `folders` (`Casa`, `Financeiro`, `Saúde` com cores distintas) e de um membro inicial em `family_members` caso ainda não existam
- Após o login bem sucedido, redirecionar para a aba principal (**Agenda**)
- Se o login falhar, exibir mensagem de erro clara e amigável
- Manter a sessão ativa para que não seja necessário fazer login toda vez que abrir o sistema
- Disponibilizar botão/ação de sair (logout) para encerrar a sessão
- Se já estiver logado e tentar acessar a tela de login, redirecionar direto para a Agenda
- Criar o arquivo `vercel.json` na raiz do projeto com rewrite de SPA (`"source": "/((?!api/).*)"` → `"destination": "/index.html"`) para evitar erro 404 ao atualizar rotas na Vercel
- Tratar erros de origem não autorizada (`INVALID_ORIGIN` / status `403`) com mensagem clara orientando a cadastrar o domínio de produção nos **Trusted Domains** do Neon Auth

## Acessibilidade Global (Perfil Idoso)

- Incluir controle persistente (salvo em `localStorage`) para ativar/desativar:
  - **Fonte Ampliada** (aumenta o tamanho base da tipografia e botões)
  - **Alto Contraste** (melhora legibilidade de textos, bordas e botões)

## Stack

- React + Vite
- TypeScript
- Tailwind CSS
- Shadcn/UI
- Neon Auth

## Design

- Visual limpo, acolhedor, intuitivo e acessível (botões claros e leitura fácil)
- Logotipo com o texto **"Hub Familiar"** no topo das telas de autenticação
