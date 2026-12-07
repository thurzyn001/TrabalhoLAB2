# <img src="./public/images/logo-spotstudy.svg" width="32" height="32" alt="SpotStudy" align="absmiddle" /> SpotStudy — Espaços de Estudo e Coworking

> **Trabalho Acadêmico — Laboratório de Programação**  
> **Curso:** Ciência da Computação  
> **Metodologia:** Spec-Driven Development (SDD) & Engenharia de Software Assistida por IA com Code Review Humano

---

## Sobre o Projeto

O **SpotStudy** é uma plataforma web colaborativa de monitoramento de lotação em tempo real e reserva rápida de assentos/bancadas voltada para estudantes universitários e profissionais remotos.

Em vez de perder tempo deslocando-se até uma biblioteca, cafeteria parceira ou coworking apenas para encontrar o local lotado, barulhento ou sem tomadas disponíveis, o usuário consulta o **Status de Lotação em Tempo Real**, abre o **Menu Hambúrguer de Busca e Filtros**, garante seu assento por blocos de **2 a 4 horas** com privacidade estrita e interage com a comunidade através de perfis customizáveis, avisos colaborativos com likes/dislikes, amigos, seguidores, notificações e feed da rede.

---

## Funcionalidades Core do MVP

1. **Painel de Lotação em Tempo Real (Badges de Alta Opacidade):**
   - Listagem visual de Bibliotecas, Cafeterias Parceiras e Coworkings com indicador automático calculado a partir das reservas ativas e dos relatos recentes da comunidade, exibido em badges de alto contraste sobre as capas:
     - <img src="./public/images/badge-verde.svg" width="12" height="12" alt="Verde" /> **Vagas sobrando:** Ocupação `< 60%`
     - <img src="./public/images/badge-amarelo.svg" width="12" height="12" alt="Amarelo" /> **Lotando:** Ocupação entre `60%` e `89%`
     - <img src="./public/images/badge-vermelho.svg" width="12" height="12" alt="Vermelho" /> **Lotado:** Ocupação `>= 90%`
2. **Menu Hambúrguer Animado de Pesquisa & Filtros:**
   - Menu à esquerda da barra superior que desliza verticalmente com barra de pesquisa e filtros combinados (`temTomadas`, `wifiRapido`, `nivelSilencio`, `consumoMinimo`, `tipo`, status de lotação, ordenação, meus favoritos e espaços seguidos) + contador de filtros ativos.
3. **Reserva Rápida Privada de Assento/Bancada (2 a 4 horas):**
   - Reserva individual por blocos estritos de **2, 3 ou 4 horas**, com privacidade estrita (cada usuário vê apenas suas próprias reservas; `ADMIN` enxerga todas com e-mail sem censura e pode cancelar reservas alheias).
4. **Atualização Colaborativa (Crowdsourcing) com Likes e Dislikes:**
   - Relatos em tempo real no check-out ou avulsos com votação única (`LIKE` / `DISLIKE`), ordenação por mais úteis, autor clicável e moderação de avisos.
5. **Autenticação RBAC (`USUARIO` & `ADMIN`) e Moderação (Suspensões & Banimentos):**
   - Hashing nativo (`crypto.scrypt` + `timingSafeEqual`), token `HMAC-SHA256`, *rate limiting* (`429`), gestão administrativa de espaços e painel de contas com **suspensões temporárias** (expiração automática) e **banimentos permanentes** com histórico auditável.
6. **Perfis Customizáveis, Rede Social & Etapa 3 (Feed, Notificações, Badges e Comunicados):**
   - Perfis personalizáveis de pessoas e estabelecimentos com **placeholders**, **dicas de tamanho**, **ajuste interativo de posição X/Y e zoom** e **upload validado por magic bytes** (`JPG`/`PNG`/`WebP`); curtidas, seguidores, sistema bilateral de amigos, comunicados oficiais de estabelecimentos, **Central de Notificações (sino)**, **Feed da Rede**, **Badges automáticos**, presença opt-in *"Estudando agora"* e **Modo Escuro / Claro** com transição GPU.

---

## Stack Tecnológica

| Categoria | Tecnologia | Especificação |
| :--- | :--- | :--- |
| **Backend Runtime** | Node.js | Versão LTS (`22.x` a `24.x`) |
| **Framework API** | Express.js | API RESTful estruturada em camadas (`routes`, `controllers`, `services`) |
| **Ambiente Dev** | Nodemon | Reload automático em desenvolvimento local |
| **Banco de Dados** | PostgreSQL | Versão `16-alpine` provisionado via **Docker Compose** com volume nomeado |
| **ORM & Migrations** | Prisma ORM | `prisma` e `@prisma/client` com relacionamentos `1:N` |
| **Deploy & Storage Cloud** | Vercel + Vercel Blob | Functions serverless (`api/index.js`), CDN (`public/`), `@vercel/blob` e PostgreSQL na nuvem |
| **Frontend** | HTML5 + Tailwind CSS + JS | Interface responsiva consumindo a API via **Fetch API** nativa |
| **Gestão & Versionamento** | Git + GitHub Projects | Quadro Kanban + **Semantic Commits** (`feat:`, `fix:`, `docs:`, `chore:`) |

---

## Estrutura de Diretórios do Projeto

```text
TrabalhoLAB2/
├── .github/
│   └── workflows/
│       └── ci.yml           # Pipeline de CI (Node 22, Prisma Generate, Syntax Check e Testes E2E)
├── api/
│   └── index.js             # Entrypoint serverless da API Express na Vercel
├── scripts/
│   └── vercel-build.js      # Build Vercel: prisma generate + migrate deploy + seed não-destrutivo
├── docs/
│   ├── kanban-prints/       # Prints da evolução do quadro de tarefas no GitHub Projects
│   ├── arquitetura.md       # Especificação técnica, MER do banco de dados e contratos da API
│   ├── SPEC.md              # Regras de negócio, casos de uso e critérios de aceitação
│   └── TASKS.md             # Plano de execução incremental em fases e cards do Kanban
├── src/
│   ├── controllers/         # Controladores HTTP com tratamento try/catch e status semânticos
│   ├── middlewares/         # Autenticação JWT/RBAC, headers de segurança e rate limiting
│   ├── routes/              # Definição das rotas RESTful da aplicação
│   ├── services/            # Regras de negócio, cálculo do semáforo, transações ACID e validações
│   ├── lib/                 # Singleton Prisma (reconexão automática), fallback em memória e criptografia
│   ├── tests/               # Suíte automatizada de domínio/API E2E e verificador de sintaxe
│   ├── app.js               # Configuração do Express, CORS, headers defensivos e middlewares
│   └── server.js            # Inicialização do servidor HTTP com graceful shutdown
├── public/                  # Frontend Web (HTML5, CSS3/Tailwind, Modo Escuro e Fetch API)
│   ├── images/              # Logotipo vetorial, badges SVG e capas ilustradas dos espaços
│   ├── js/                  # Ícones SVG (icons.js), ondas (card-wave.js), core (app.js) e social/perfis (social-ui.js)
│   ├── uploads/             # Uploads locais validados de avatares e banners (ignorado no Git)
│   └── css/                 # Estilos customizados, animações e tema escuro
├── prisma/
│   ├── migrations/          # Migrations SQL versionadas (inclui índice único parcial de assentos)
│   ├── schema.prisma        # Modelagem relacional 1:N (Usuario, Espaco, Reserva, AvaliacaoCrowdsourcing)
│   └── seed.js              # População inicial idempotente do banco de dados
├── AGENTS.md                # Contrato obrigatório de engenharia para Agentes de IA
├── .env.example             # Modelo de variáveis de ambiente seguras
├── .gitignore               # Arquivos ignorados pelo Git
├── docker-compose.yml       # Orquestração do container PostgreSQL com volume nomeado
├── vercel.json              # Configuração de rotas serverless (/api/*), CDN (public/) e build Vercel
├── README.md                # Apresentação do projeto, pré-requisitos e guia de execução local
└── DOCUMENTACAO_IA.md       # Registro analítico obrigatório de prompts e Code Review humano
```

---

## Documentação de Especificação (Spec-Driven Development)

- **[Especificação Funcional (`docs/SPEC.md`)](./docs/SPEC.md):** Personas, regras de negócio do semáforo, casos de uso e critérios de aceitação.
- **[Arquitetura e Contratos da API (`docs/arquitetura.md`)](./docs/arquitetura.md):** Diagrama de camadas, MER do banco de dados e payloads JSON de todos os endpoints.
- **[Plano de Tarefas e Kanban (`docs/TASKS.md`)](./docs/TASKS.md):** Cronograma dividido em fases (Fase 0 a Fase 13) e cards (`TASK-01` a `TASK-49`) para o GitHub Projects.
- **[Relatório Analítico de IA e Code Review (`DOCUMENTACAO_IA.md`)](./DOCUMENTACAO_IA.md):** Histórico de prompts, decisões arquiteturais e auditoria técnica realizada pela dupla.

---

## Pré-requisitos para Execução Local

Certifique-se de ter instalado em sua máquina:
- **Node.js** (versão LTS entre `22.x` e `24.x`) — verifique com `node -v`
- **NPM** (versão `10.x` ou superior) — verifique com `npm -v`
- **Docker** e **Docker Compose** (Docker Desktop ativo) — verifique com `docker compose version`
- **Git** — verifique com `git --version`

---

## Guia Passo a Passo de Execução Local

### 1. Clonar o repositório e instalar dependências
```bash
git clone <URL_DO_REPOSITORIO>
cd TrabalhoLAB2
npm install
```

### 2. Configurar as variáveis de ambiente
Crie o arquivo `.env` na raiz do projeto copiando o modelo `.env.example`:
```bash
cp .env.example .env
```
Exemplo de conteúdo do `.env`:
```env
PORT=3000
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=waze_espacos_db
DB_PORT=5432
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/waze_espacos_db?schema=public"
AUTH_SECRET="spotstudy_waze_dev_secret_2026"
AUTH_EXPIRACAO_HORAS=24
CORS_ORIGIN=""
AUTH_RATE_LIMIT_MAX=30
```

### 3. Subir o Banco de Dados PostgreSQL via Docker Compose (ou PostgreSQL 16 local)
```bash
docker compose up -d
```

### 4. Executar as Migrações do Prisma e Popular o Banco (Seed)
```bash
npm run db:setup
```

### 5. Verificar Sintaxe, Validar Testes Automatizados e Iniciar o Servidor
```bash
npm run check
npm test
npm run dev
```
Acesse a aplicação no navegador em: **`http://localhost:3000`**

---

## Deploy na Vercel (Produção)

1. Conecte o repositório na Vercel com **Node.js `24.x`** (compatível com `engines.node`).
2. Configure as variáveis de ambiente no projeto da Vercel:
   - `AUTH_SECRET`: segredo aleatório forte com pelo menos 32 caracteres.
   - `BLOB_READ_WRITE_TOKEN`: gerado automaticamente ao conectar uma **Vercel Blob Store** (acesso público) para uploads de avatares e banners.
   - `DATABASE_URL` (e opcionalmente `DATABASE_URL_POOLED`): geradas automaticamente ao conectar um banco PostgreSQL via **Vercel Marketplace** (ex.: Prisma Postgres ou Neon).
3. Durante o deploy, `npm run vercel-build` (`scripts/vercel-build.js`) gera o Prisma Client para Linux (`rhel-openssl-3.0.x`), executa `prisma migrate deploy` quando `DATABASE_URL` remota estiver configurada e popula o seed inicial de forma não destrutiva apenas se o banco estiver vazio.

---

## Contas Pré-Populadas no Seed (`prisma/seed.js`)

| Papel | Identificação | E-mail | Senha |
| :--- | :--- | :--- | :--- |
| **`ADMIN`** | Administrador Principal | `admin@spotstudy.local` | `Admin@123` |
| **`ADMIN`** | Gestor de Espaços | `gestor@spotstudy.local` | `Admin@123` |
| **`DONO` (`APROVADO`)** | Gestor Café & Código | `dono01@spotstudy.local` | `Dono@123` |
| **`DONO` (`PENDENTE`)** | Gestor Livraria Horizonte | `pendente.loja@spotstudy.local` | `Dono@123` |
| **`USUARIO`** | Estudante Demo 01 | `estudante01@spotstudy.local` | `Aluno@123` |
| **`USUARIO`** | Estudante Demo 02 | `estudante02@spotstudy.local` | `Aluno@123` |
| **`USUARIO`** | Profissional Remoto 01 | `remoto01@spotstudy.local` | `Aluno@123` |

---

## Resumo dos Endpoints da API REST

| Método | Rota | Descrição | Status HTTP Esperados |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Verifica status da API, conexão e `modoPersistencia` | `200`, `500` |
| `POST` | `/api/auth/login` | Autentica usuário (`USUARIO`, `DONO` ou `ADMIN`) e gera token | `200`, `400`, `401`, `403`, `429`, `500` |
| `POST` | `/api/auth/registro` | Registra conta pessoal (`USUARIO`) ou de loja/dono (`DONO` pendente) | `201`, `400`, `409`, `429`, `500` |
| `GET` | `/api/auth/me` | Retorna o perfil autenticado pelo token Bearer | `200`, `401`, `403`, `500` |
| `GET` | `/api/auth/usuarios` | Lista usuários cadastrados sem censura (exclusivo `ADMIN`) | `200`, `401`, `403`, `500` |
| `GET` | `/api/espacos` | Lista espaços com status em tempo real, filtros e ordenação | `200`, `400`, `500` |
| `GET` | `/api/espacos/:id` | Detalhes de um espaço, assentos ocupados e relatos | `200`, `400`, `404`, `500` |
| `POST` | `/api/espacos` | Cadastra novo espaço (`ADMIN` ou `DONO` verificado) | `201`, `400`, `401`, `403`, `500` |
| `PATCH` | `/api/espacos/:id` | Atualiza dados/capacidade de um espaço (`ADMIN` ou `DONO` do local) | `200`, `400`, `401`, `403`, `404`, `500` |
| `DELETE` | `/api/espacos/:id` | Remove espaço da plataforma (`ADMIN` ou `DONO` do local) | `200`, `400`, `401`, `403`, `404`, `500` |
| `GET` | `/api/admin/verificacoes` | Lista contas `DONO` pendentes/aprovadas/recusadas (`ADMIN`) | `200`, `401`, `403`, `500` |
| `POST` | `/api/admin/verificacoes/:id/aprovar` | Aprova conta `DONO` e publica seus locais pendentes (`ADMIN`) | `200`, `400`, `403`, `404`, `500` |
| `POST` | `/api/admin/verificacoes/:id/rejeitar` | Recusa verificação de conta `DONO` com motivo (`ADMIN`) | `200`, `400`, `403`, `404`, `500` |
| `GET` | `/api/admin/espacos` | Lista todos os estabelecimentos e status de moderação (`ADMIN`) | `200`, `401`, `403`, `500` |
| `POST` | `/api/admin/espacos/:id/suspender` | Suspende estabelecimento temporariamente (`ADMIN`) | `200`, `400`, `403`, `404`, `500` |
| `POST` | `/api/admin/espacos/:id/banir` | Bane estabelecimento e cancela reservas `ATIVA` (`ADMIN`) | `200`, `400`, `403`, `404`, `500` |
| `POST` | `/api/admin/espacos/:id/reativar` | Reativa estabelecimento suspenso ou banido (`ADMIN`) | `200`, `400`, `403`, `404`, `500` |
| `GET` | `/api/reservas` | Lista reservas com tempo restante e e-mail mascarado p/ terceiros | `200`, `400`, `401`, `500` |
| `POST` | `/api/reservas` | Cria reserva rápida de assento (bloco de 2 a 4h, exige login) | `201`, `400`, `401`, `404`, `409`, `500` |
| `PATCH` | `/api/reservas/:id/checkin` | Realiza Check-in na bancada/assento reservado | `200`, `400`, `401`, `403`, `404`, `500` |
| `PATCH` | `/api/reservas/:id/checkout` | Realiza Check-out (libera vaga + avaliação opcional) | `200`, `400`, `401`, `403`, `404`, `500` |
| `PATCH` | `/api/reservas/:id/cancelar` | Cancela uma reserva ativa e libera o assento | `200`, `400`, `401`, `403`, `404`, `500` |
| `GET` | `/api/espacos/:id/avaliacoes` | Lista relatos colaborativos recentes do espaço | `200`, `404`, `500` |
| `POST` | `/api/espacos/:id/avaliacoes` | Envia relato crowdsourcing (barulho e lotação) | `201`, `400`, `404`, `500` |

---

## Autores e Engenharia de Software
Desenvolvido para a disciplina de **Laboratório de Programação** — Ciência da Computação.  
Licenciado sob a [MIT License](./LICENSE).
