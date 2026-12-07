# <img src="./public/images/logo-spotstudy.svg" width="32" height="32" alt="SpotStudy" align="absmiddle" /> SpotStudy — Espaços de Estudo e Coworking

> **Trabalho Acadêmico — Laboratório de Programação**  
> **Curso:** Ciência da Computação  
> **Metodologia:** Spec-Driven Development (SDD) & Engenharia de Software Assistida por IA com Code Review Humano

---

## Sobre o Projeto

O **SpotStudy** é uma plataforma web colaborativa de monitoramento de lotação em tempo real e reserva rápida de assentos/bancadas voltada para estudantes universitários e profissionais remotos.

Em vez de perder tempo deslocando-se até uma biblioteca, cafeteria parceira ou coworking apenas para encontrar o local lotado, barulhento ou sem tomadas disponíveis, o usuário consulta o **Semáforo Visual em Tempo Real**, aplica filtros por infraestrutura, garante seu assento por blocos de **2 a 4 horas** e contribui com a comunidade enviando relatos rápidos (**Crowdsourcing**) sobre o nível real de ruído e ocupação.

---

## Funcionalidades Core do MVP

1. **Painel de Lotação em Tempo Real (Semáforo Visual):**
   - Listagem visual de Bibliotecas, Cafeterias Parceiras e Coworkings com indicador automático calculado a partir das reservas ativas e dos relatos recentes da comunidade:
     - <img src="./public/images/badge-verde.svg" width="12" height="12" alt="Verde" /> **Vagas sobrando:** Ocupação `< 60%`
     - <img src="./public/images/badge-amarelo.svg" width="12" height="12" alt="Amarelo" /> **Lotando:** Ocupação entre `60%` e `89%`
     - <img src="./public/images/badge-vermelho.svg" width="12" height="12" alt="Vermelho" /> **Lotado:** Ocupação `>= 90%`
2. **Filtros Inteligentes por Necessidade de Estudo/Trabalho:**
   - Filtragem combinada por disponibilidade de tomadas (`temTomadas`), Wi-Fi de alta velocidade (`wifiRapido`), nível de silêncio (`SILENCIOSO`, `MODERADO`, `MOVIMENTADO`) e exigência de consumo mínimo (`consumoMinimo`).
3. **Reserva Rápida de Assento/Bancada (2 a 4 horas):**
   - Reserva individual de assento ou posição em bancada coletiva por blocos estritos de **2, 3 ou 4 horas**.
   - Fluxo ágil de **"Garantir meu lugar"**, **Check-in** ao chegar e **Check-out** ao sair (liberando a vaga instantaneamente no semáforo).
4. **Atualização Colaborativa (Crowdsourcing):**
   - Ao realizar check-out (de forma opcional) ou enviar um relato avulso, o estudante avalia o nível de barulho real e a percepção de lotação naquele instante, mantendo o painel vivo sem depender de sensores físicos caros.
5. **Autenticação com Login/Senha e Controle de Acesso (`USUARIO` & `ADMIN`) — *[Parte 2]*:**
   - Hashing criptográfico nativo (`crypto.scrypt` + `timingSafeEqual`), sessão via token `HMAC-SHA256`, *rate limiting* contra força bruta (`429`), mascaramento de e-mails para terceiros, contas pré-populadas no Seed e gestão administrativa exclusiva (`POST`, `PATCH`, `DELETE /api/espacos` e painel visual de `GET /api/auth/usuarios`).
6. **Expiração Automática, Mapa Visual de Assentos, Atomicidade ACID e Modo Escuro:**
   - Reconciliação automática de reservas vencidas, proteção transacional contra *overbooking* concorrente (`FOR UPDATE` + índice único parcial), seletor visual interativo de posições livres/ocupadas, card *"Recomendação Agora"*, ordenação inteligente, favoritos, *Auto-Sync* (`30s`), ícones SVG e ilustrações personalizadas, acessibilidade em modais (`Esc`/ARIA) e **Modo Escuro / Claro**.

---

## Stack Tecnológica

| Categoria | Tecnologia | Especificação |
| :--- | :--- | :--- |
| **Backend Runtime** | Node.js | Versão LTS (`22.x` a `24.x`) |
| **Framework API** | Express.js | API RESTful estruturada em camadas (`routes`, `controllers`, `services`) |
| **Ambiente Dev** | Nodemon | Reload automático em desenvolvimento local |
| **Banco de Dados** | PostgreSQL | Versão `16-alpine` provisionado via **Docker Compose** com volume nomeado |
| **ORM & Migrations** | Prisma ORM | `prisma` e `@prisma/client` com relacionamentos `1:N` |
| **Frontend** | HTML5 + Tailwind CSS + JS | Interface responsiva consumindo a API via **Fetch API** nativa |
| **Gestão & Versionamento** | Git + GitHub Projects | Quadro Kanban + **Semantic Commits** (`feat:`, `fix:`, `docs:`, `chore:`) |

---

## Estrutura de Diretórios do Projeto

```text
TrabalhoLAB2/
├── .github/
│   └── workflows/
│       └── ci.yml           # Pipeline de CI (Node 22, Prisma Generate, Syntax Check e Testes E2E)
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
│   ├── js/                  # Ícones SVG (icons.js), ondas de contorno (card-wave.js) e Fetch API (app.js)
│   └── css/                 # Estilos customizados, animações e tema escuro
├── prisma/
│   ├── migrations/          # Migrations SQL versionadas (inclui índice único parcial de assentos)
│   ├── schema.prisma        # Modelagem relacional 1:N (Usuario, Espaco, Reserva, AvaliacaoCrowdsourcing)
│   └── seed.js              # População inicial idempotente do banco de dados
├── AGENTS.md                # Contrato obrigatório de engenharia para Agentes de IA
├── .env.example             # Modelo de variáveis de ambiente seguras
├── .gitignore               # Arquivos ignorados pelo Git
├── docker-compose.yml       # Orquestração do container PostgreSQL com volume nomeado
├── README.md                # Apresentação do projeto, pré-requisitos e guia de execução local
└── DOCUMENTACAO_IA.md       # Registro analítico obrigatório de prompts e Code Review humano
```

---

## Documentação de Especificação (Spec-Driven Development)

- **[Especificação Funcional (`docs/SPEC.md`)](./docs/SPEC.md):** Personas, regras de negócio do semáforo, casos de uso e critérios de aceitação.
- **[Arquitetura e Contratos da API (`docs/arquitetura.md`)](./docs/arquitetura.md):** Diagrama de camadas, MER do banco de dados e payloads JSON de todos os endpoints.
- **[Plano de Tarefas e Kanban (`docs/TASKS.md`)](./docs/TASKS.md):** Cronograma dividido em fases (Fase 0 a Fase 11) e cards (`TASK-01` a `TASK-37`) para o GitHub Projects.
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

## Contas Pré-Populadas no Seed (`prisma/seed.js`)

| Papel | Identificação | E-mail | Senha |
| :--- | :--- | :--- | :--- |
| **`ADMIN`** | Administrador Principal | `admin@spotstudy.local` | `Admin@123` |
| **`ADMIN`** | Gestor de Espaços | `gestor@spotstudy.local` | `Admin@123` |
| **`USUARIO`** | Estudante Demo 01 | `estudante01@spotstudy.local` | `Aluno@123` |
| **`USUARIO`** | Estudante Demo 02 | `estudante02@spotstudy.local` | `Aluno@123` |
| **`USUARIO`** | Profissional Remoto 01 | `remoto01@spotstudy.local` | `Aluno@123` |

---

## Resumo dos Endpoints da API REST

| Método | Rota | Descrição | Status HTTP Esperados |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Verifica status da API, conexão e `modoPersistencia` | `200`, `500` |
| `POST` | `/api/auth/login` | Autentica usuário (`USUARIO` ou `ADMIN`) e gera token | `200`, `400`, `401`, `429`, `500` |
| `POST` | `/api/auth/registro` | Registra nova conta de estudante (`papel: USUARIO`) | `201`, `400`, `409`, `429`, `500` |
| `GET` | `/api/auth/me` | Retorna o perfil autenticado pelo token Bearer | `200`, `401`, `500` |
| `GET` | `/api/auth/usuarios` | Lista usuários cadastrados (exclusivo `ADMIN`) | `200`, `401`, `403`, `500` |
| `GET` | `/api/espacos` | Lista espaços com Semáforo, filtros e ordenação | `200`, `400`, `500` |
| `GET` | `/api/espacos/:id` | Detalhes de um espaço, assentos ocupados e relatos | `200`, `400`, `404`, `500` |
| `POST` | `/api/espacos` | Cadastra novo espaço parceiro (exclusivo `ADMIN`) | `201`, `400`, `401`, `403`, `500` |
| `PATCH` | `/api/espacos/:id` | Atualiza dados/capacidade de um espaço (`ADMIN`) | `200`, `400`, `401`, `403`, `404`, `500` |
| `DELETE` | `/api/espacos/:id` | Remove espaço parceiro da plataforma (`ADMIN`) | `200`, `400`, `401`, `403`, `404`, `500` |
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
