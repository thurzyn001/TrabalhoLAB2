# <img src="./public/images/logo-spotstudy.svg" width="28" height="28" alt="SpotStudy" align="absmiddle" /> Documentação Analítica de Uso de IA e Code Review (`DOCUMENTACAO_IA.md`)

**Projeto:** SpotStudy — Espaços de Estudo e Coworking  
**Disciplina:** Laboratório de Programação — Ciência da Computação  
**Metodologia:** Spec-Driven Development (SDD) + Human-in-the-Loop + Rigorous Code Review  

---

## 1. Metodologia de Engenharia Assistida por IA

Neste projeto, a Inteligência Artificial não é utilizada para geração ad-hoc ("vibe coding"), mas sim sob a disciplina de **Spec-Driven Development (Desenvolvimento Orientado a Especificação)** com **Bloqueio de Fase (Human-in-the-Loop)**:

1. **Especificação Antes do Código (Fase 0):** Nenhum arquivo executável (`.js`, `.html`, `.css`, `docker-compose.yml`, `schema.prisma`) é permitido antes da aprovação formal dos documentos de especificação (`SPEC.md`, `arquitetura.md`, `TASKS.md`).
2. **Entregas Incrementais Verificáveis:** O código é gerado fase por fase (Infraestrutura -> Backend Espaços -> Backend Reservas -> Frontend -> Testes), permitindo inspeção granular.
3. **Code Review Rigoroso pela Dupla:** Cada artefato gerado pela IA passa por uma checklist de revisão humana avaliando:
   - Fidelidade às regras de negócio (`SPEC.md`);
   - Isolamento de responsabilidades na arquitetura em camadas (`routes`, `controllers`, `services`);
   - Presença obrigatória de blocos `try/catch` e códigos HTTP semânticos (`200`, `201`, `400`, `404`, `500`);
   - Segurança de credenciais via `.env` e persistência via volumes Docker.

---

## 2. Registro Analítico de Prompts e Interações por Fase

### Interação #01 — FASE 0: Especificação, Arquitetura e Planejamento

#### Contexto e Objetivo do Prompt
Definir o papel da IA como Arquiteto de Sistemas especialista em Spec-Driven Development, impor o bloqueio estrito de geração de código na Fase 0 e produzir toda a documentação base do **MVP Nº 20 ("Waze" de Espaços de Estudo e Coworking)**.

#### Síntese do Prompt Enviado
- **Role:** Engenheiro de Software Sênior / Arquiteto SDD.
- **Restrição Crítica (Regra de Ouro):** Proibição total de gerar código de aplicação na Fase 0; foco exclusivo nos arquivos Markdown de especificação e parada obrigatória para validação humana.
- **Escopo de Negócio:** Semáforo de lotação em tempo real (`VERDE` `< 60%`, `AMARELO` `60%–89%`, `VERMELHO` `>= 90%`), filtros inteligentes (`temTomadas`, `wifiRapido`, `nivelSilencio`, `consumoMinimo`), reserva rápida de assento/bancada (blocos de 2 a 4 horas com check-in/check-out) e crowdsourcing em tempo real.
- **Restrições de Stack:** Node.js LTS (22.x–24.x), Express, Nodemon, PostgreSQL (15–16) em Docker Compose com volume nomeado, Prisma ORM com relacionamentos `1:N` e Frontend com Fetch API.

#### Artefatos Gerados pela IA na Fase 0
1. [`docs/SPEC.md`](./docs/SPEC.md) — Especificação funcional, personas, regras de negócio (`RN01` a `RN04`), casos de uso (`UC01` a `UC05`) e critérios de aceitação (`CA01` a `CA05`).
2. [`docs/arquitetura.md`](./docs/arquitetura.md) — Diagrama de camadas, MER relacional (`Espaco`, `Reserva`, `AvaliacaoCrowdsourcing`) e contratos JSON detalhados de todos os endpoints REST.
3. [`docs/TASKS.md`](./docs/TASKS.md) — Decomposição do projeto em 5 fases incrementais e 21 cards estruturados para o GitHub Projects com padrão de *Semantic Commits*.
4. [`README.md`](./README.md) — Documentação principal do repositório e guia de execução passo a passo.
5. [`DOCUMENTACAO_IA.md`](./DOCUMENTACAO_IA.md) — Este documento de governança e auditoria de IA.

#### Análise Crítica e Code Review da Especificação (Fase 0)
Durante a revisão dos documentos gerados na Fase 0, destacam-se as seguintes decisões arquiteturais validadas:
- **Fórmula Híbrida do Semáforo (`RN01`):** A IA estruturou o cálculo do semáforo combinando dados determinísticos (assentos ocupados por reservas `ATIVA` ou `EM_ANDAMENTO` dividido por `capacidadeTotal`) com dados colaborativos (média ponderada dos relatos de crowdsourcing das últimas 2 horas), garantindo que a ocupação nunca seja inferior às reservas físicas ativas, mas reflita picos presenciais reportados por estudantes sem reserva.
- **Transação Atômica no Check-out (`PATCH /api/reservas/:id/checkout`):** Foi especificado no `arquitetura.md` que o check-out acompanhado de avaliação colaborativa deve utilizar `prisma.$transaction`, evitando inconsistência caso a liberação do assento funcione e a gravação do relato falhe (ou vice-versa).
- **Prevenção de Overbooking e Conflito de Assento (`RN03`):** Além de validar a duração estrita de `2`, `3` ou `4` horas, a especificação exige checar tanto o limite global (`assentosOcupados < capacidadeTotal`) quanto a colisão de identificador de assento (`identificadorAssento`) no mesmo espaço.

---

### Interação #02 — FASE 1: Infraestrutura Docker, Setup Node.js e Modelagem Prisma ORM

#### Contexto e Objetivo do Prompt
Após aprovação humana da Fase 0 (`"Aprovado, avance para a fase 1"`), o objetivo desta fase foi provisionar toda a infraestrutura de dados, configuração de pacotes Node.js LTS (22.x–24.x), containerização do PostgreSQL 16 via Docker Compose com volume nomeado e modelagem relacional `1:N` no Prisma ORM com script de Seed idempotente.

#### Artefatos Gerados pela IA na Fase 1
1. [`.gitignore`](./.gitignore) — Proteção contra versionamento de `.env`, `node_modules/` e logs.
2. [`.env.example`](./.env.example) — Modelo documentado de variáveis de ambiente para o PostgreSQL, Prisma e Express.
3. [`package.json`](./package.json) — Configuração de dependências (`express`, `@prisma/client`, `dotenv`, `cors`), `devDependencies` (`nodemon`, `prisma` v6), restrição de engine Node (`>=22.0.0 <25.0.0`) e comando `prisma.seed`.
4. [`docker-compose.yml`](./docker-compose.yml) — Serviço `postgres:16-alpine` com variáveis interpoladas do `.env`, volume nomeado `pgdata_waze_estudo` e `healthcheck` via `pg_isready`.
5. [`prisma/schema.prisma`](./prisma/schema.prisma) — Modelagem das tabelas `espacos`, `reservas` e `avaliacoes_crowdsourcing`, Enums tipados e relacionamentos `1:N` com `onDelete: Cascade`.
6. [`src/lib/prisma.js`](./src/lib/prisma.js) — Singleton do `PrismaClient` prevenindo exaustão de conexões durante o hot-reload do `nodemon`.
7. [`prisma/seed.js`](./prisma/seed.js) — População inicial com 5 espaços distribuídos estrategicamente nas 3 cores do semáforo:
   - <img src="./public/images/badge-verde.svg" width="12" height="12" alt="Verde" /> **Verde (`< 60%`):** Biblioteca Central Acadêmica (`30%`), Bistrô & Leitura do Parque (`25%`) e Sala de Estudos Bloco B (`17%`);
   - <img src="./public/images/badge-amarelo.svg" width="12" height="12" alt="Amarelo" /> **Amarelo (`60%–89%`):** Café & Código Estação (`70%`);
   - <img src="./public/images/badge-vermelho.svg" width="12" height="12" alt="Vermelho" /> **Vermelho (`>= 90%`):** Hub Criativo Coworking (`90%`).

#### Análise Crítica e Code Review da Fase 1
- **Escolha da Versão do Prisma (`^6.5.0`):** Auditamos a compatibilidade do `schema.prisma` garantindo o uso da série `6.x` estável com `url = env("DATABASE_URL")` e configuração declarativa de seed no `package.json`.
- **Índices Compostos de Performance:** No `prisma/schema.prisma`, foram incluídos os índices `@@index([espacoId, status])` em `Reserva` e `@@index([espacoId, criadoEm])` em `AvaliacaoCrowdsourcing`, otimizando as consultas de agregação que calcularão o semáforo em tempo real na Fase 2.
- **Idempotência do Seed:** O arquivo `prisma/seed.js` executa `deleteMany()` na ordem inversa das chaves estrangeiras (`avaliacaoCrowdsourcing` -> `reserva` -> `espaco`) antes de inserir os registros, permitindo reexecutar `npx prisma db seed` quantas vezes for necessário durante os testes sem erros de duplicação.

---

### Interação #03 — FASE 2: Backend Core — Espaços, Semáforo em Tempo Real, Filtros e Crowdsourcing

#### Contexto e Objetivo do Prompt
Após aprovação da Fase 1 (`"vamos pra parte 2"`), o objetivo foi implementar o núcleo do servidor Express em camadas (`src/routes`, `src/controllers`, `src/services`), contendo o algoritmo do Semáforo Visual em Tempo Real (`RN01`), os Filtros Inteligentes (`RN02`) e os endpoints de atualização colaborativa via Crowdsourcing (`RN04`).

#### Artefatos Gerados pela IA na Fase 2
1. [`src/services/espaco.service.js`](./src/services/espaco.service.js) — Camada de domínio com cálculo do semáforo (`VERDE < 60%`, `AMARELO 60%–89%`, `VERMELHO >= 90%`), calibração por relatos das últimas 2 horas, filtros combinados (`temTomadas`, `wifiRapido`, `nivelSilencio`, `consumoMinimo`, `tipo`, `busca`, `corSemaforo`) e criação de relatos colaborativos.
2. [`src/controllers/espaco.controller.js`](./src/controllers/espaco.controller.js) — Controladores HTTP com blocos `try/catch` em 100% dos métodos e função `tratarErroController` que mapeia erros de domínio (`400`, `404`) e falhas internas (`500`).
3. [`src/routes/espaco.routes.js`](./src/routes/espaco.routes.js) — Mapeamento RESTful para `/api/espacos` e `/api/espacos/:id/avaliacoes`.
4. [`src/app.js`](./src/app.js) — Configuração de middlewares Express (`cors`, `express.json`, `express.static`), endpoint `/api/health` com verificação ativa do PostgreSQL (`SELECT 1`) e middleware de proteção contra JSON malformado (`400 Bad Request`).
5. [`src/server.js`](./src/server.js) — Ponto de entrada HTTP com encerramento gracioso (`SIGINT`/`SIGTERM`) desconectando o Prisma Client.

#### Análise Crítica e Code Review da Fase 2
- **Validação Estrita de Query Params Booleano e Enum:** Durante o Code Review do `espaco.service.js`, garantimos que a função `parseFiltroBooleano` trate entradas inválidas (ex: `?temTomadas=talvez`) lançando erro HTTP `400 Bad Request` explícito em vez de converter silenciosamente para `false`.
- **Consistência entre Nível de Silêncio Padrão e Tempo Real:** O filtro `?nivelSilencio=SILENCIOSO` verifica tanto o `nivelSilencioPadrao` quanto o `nivelSilencioAtual` reportado pelos últimos usuários via crowdsourcing, tornando a busca dinâmica.
- **Proteção contra Payload JSON Inválido:** Adicionamos no `src/app.js` um middleware específico para capturar `SyntaxError` do `express.json()`, retornando `400 Bad Request` semântico em vez de vazar stack trace `500`.

---

### Interação #04 — FASE 3: Backend Reservas — Reserva Rápida (2 a 4h), Check-in e Check-out Colaborativo

#### Contexto e Objetivo do Prompt
Após aprovação da Fase 2 (`"aprovado, avance para fase 3"`), o objetivo foi implementar o módulo completo de Reservas Rápidas de Assento/Bancada (`RN03`), garantindo blocos estritos de 2 a 4 horas, prevenção de overbooking (`CA03`), prevenção de conflito de assento e fluxo completo de Check-in, Check-out Colaborativo (`CA04` e `RN04`) e Cancelamento.

#### Artefatos Gerados pela IA na Fase 3
1. [`src/services/reserva.service.js`](./src/services/reserva.service.js) — Regras de negócio para criação de reserva (`duracaoHoras IN [2, 3, 4]`), bloqueio de lotação máxima (`100%`), validação de colisão de assento (`identificadorAssento`) e transições de estado (`ATIVA` $\rightarrow$ `EM_ANDAMENTO` $\rightarrow$ `CONCLUIDA` / `CANCELADA`).
2. [`src/controllers/reserva.controller.js`](./src/controllers/reserva.controller.js) — Controladores HTTP com `try/catch` em todos os métodos e códigos HTTP semânticos (`200`, `201`, `400`, `404`, `500`).
3. [`src/routes/reserva.routes.js`](./src/routes/reserva.routes.js) — Rotas RESTful `GET /api/reservas`, `POST /api/reservas`, `PATCH /api/reservas/:id/checkin`, `PATCH /api/reservas/:id/checkout` e `PATCH /api/reservas/:id/cancelar`.
4. [`src/app.js`](./src/app.js) — Integração do roteador `/api/reservas`.

#### Análise Crítica e Code Review da Fase 3
- **Atomicidade Transacional no Check-out (`prisma.$transaction`):** Quando o estudante realiza o check-out enviando sua avaliação colaborativa sobre barulho e lotação, o método `realizarCheckOut` executa `prisma.$transaction([updateReserva, createAvaliacao])`, garantindo que a liberação da vaga e o registro do relato ocorram de forma atômica.
- **Retorno Imediato do Semáforo Recalculado:** Todas as operações mutáveis (`criarReserva`, `realizarCheckIn`, `realizarCheckOut`, `cancelarReserva`) retornam `{ reserva, espacoAtualizado }`, permitindo que o Frontend atualize instantaneamente o badge do semáforo sem precisar de um round-trip HTTP extra.
- **Validação Case-Insensitive de Assento:** A checagem de conflito de assento normaliza o `identificadorAssento` (`trim().toLowerCase()`), impedindo que dois alunos reservem `"Bancada A - 01"` e `"bancada a - 01"` simultaneamente.

---

### Interação #05 — FASE 4: Frontend — Interface Web Responsiva e Integração via Fetch API

#### Contexto e Objetivo do Prompt
Após aprovação da Fase 3 (`"vamos pra fase 4"`), o objetivo foi desenvolver a camada de apresentação completa em `public/` consumindo a API Node.js via **Fetch API**, tratando explicitamente estados de carregamento (`loading`), feedback visual de ações (Toasts e badges dinâmicos) e erros de rede (`CA05`).

#### Artefatos Gerados pela IA na Fase 4
1. [`public/index.html`](./public/index.html) — Interface web semântica e responsiva (HTML5 + Tailwind CSS) estruturada com Header de status da API, Painel de Métricas e Legenda do Semáforo (`RN01`), Barra de Filtros Inteligentes (`RN02`), Grid de Espaços em Tempo Real, Painel de Check-in/Check-out e 5 Modais interativos (Reserva Rápida 2–4h, Check-out Colaborativo, Relato Crowdsourcing Avulso, Detalhes do Espaço e Cadastro de Novo Espaço).
2. [`public/css/styles.css`](./public/css/styles.css) — Animações de pulso do semáforo (`dot-semaforo-verde`, `dot-semaforo-amarelo`, `dot-semaforo-vermelho`), efeito shimmer para Skeleton Loading (`skeleton-shimmer`) e transições suaves de modais.
3. [`public/js/app.js`](./public/js/app.js) — Cliente HTTP centralizado (`requisitarApi`) baseado em `fetch()` com `try/catch`, gerenciamento explícito de `loading`, bloqueio de botões durante submissão (`definirBotaoCarregando`), sistema de notificações Toast e sanitização HTML contra XSS (`escaparHtml`).

#### Análise Crítica e Code Review da Fase 4
- **Prevenção de XSS (Cross-Site Scripting):** Na revisão do código de renderização dinâmica do DOM (`renderizarCardEspaco` e `renderizarCardReserva`), garantimos que todo conteúdo textual oriundo do banco/usuários (`nome`, `autor`, `comentario`, `identificadorAssento`) passe pela função `escaparHtml()` antes de ser injetado em template literals.
- **Prevenção de Duplo Clique e Race Conditions (`CA05`):** A função `definirBotaoCarregando()` desabilita o botão de submit (`disabled = true`) e exibe spinner enquanto a requisição `fetch()` está pendente, evitando reservas ou relatos duplicados.
- **Feedback Visual de Lotação 100% (`CA03`):** Quando `assentosDisponiveis <= 0`, o botão de reserva no card é automaticamente bloqueado com o rótulo `"Lotação Máxima Atingida (0 vagas)"`, alinhando a restrição visual da UI com a trava de segurança do Backend.

---

### Interação #06 — FASE 5: Testes Automatizados, Fechamento Analítico e Consolidação de Commits

#### Contexto e Objetivo do Prompt
Após aprovação da Fase 4 (`"aprovado vamos para fase, prepare os commits e como rodar"`), o objetivo final foi implementar a suíte automatizada de validação dos Critérios de Aceitação (`CA01`–`CA04`), finalizar o diário analítico de Engenharia de Software assistida por IA e consolidar o roteiro de commits semânticos e execução local.

#### Artefatos Gerados pela IA na Fase 5
1. [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) — Script automatizado (`npm test`) utilizando o módulo nativo `assert` do Node.js para verificar os limiares do semáforo (`<60%` Verde, `60–89%` Amarelo, `>=90%` Vermelho), transições de ocupação e calibração via Crowdsourcing.
2. [`package.json`](./package.json) — Adição do script `"test": "node src/tests/validacao-criterios.test.js"`.
3. [`docs/TASKS.md`](./docs/TASKS.md) e [`DOCUMENTACAO_IA.md`](./DOCUMENTACAO_IA.md) — Fechamento completo das 5 fases do workflow Spec-Driven Development.

#### Conclusão Analítica da Dupla sobre o Uso de IA (Spec-Driven Development)
A adoção rigorosa do **Spec-Driven Development (SDD)** com bloqueio de fase (*Human-in-the-Loop*) demonstrou na prática que:
1. Definir previamente os contratos de dados e regras de negócio em `docs/SPEC.md` e `docs/arquitetura.md` (Fase 0) eliminou ambiguidades entre o Backend Express/Prisma e o Frontend Fetch API.
2. O papel do engenheiro humano como **Code Reviewer rigoroso** garantiu que requisitos não-funcionais críticos — como tratamento de exceções `try/catch` em todos os controllers, transações atômicas (`prisma.$transaction`) no check-out colaborativo, proteção contra XSS no frontend e isolamento de variáveis sensíveis no `.env` — fossem cumpridos integralmente.

---

## 3. Matriz de Auditoria de Code Review Executada (Fases 1 a 5)

| Critério de Engenharia | O que o Revisor Humano Auditou | Status da Revisão |
| :--- | :--- | :--- |
| **1. Isolamento de Credenciais** | `docker-compose.yml` e Prisma leem credenciais exclusivamente do `.env` e `.env` consta no `.gitignore`. | Aprovado |
| **2. Persistência Docker** | Declaração do volume nomeado `pgdata_waze_estudo` mapeado para `/var/lib/postgresql/data`. | Aprovado |
| **3. Integridade Prisma `1:N`** | Chaves estrangeiras (`espacoId`) e `onDelete: Cascade` nos models `Reserva` e `AvaliacaoCrowdsourcing`. | Aprovado |
| **4. Tratamento de Erros HTTP** | Todos os métodos em `src/controllers/` possuem bloco `try/catch` e retornam status semânticos (`200`, `201`, `400`, `404`, `500`). | Aprovado |
| **5. Regras de Negócio no Backend** | Restrição de 2 a 4 horas e limiares do semáforo (`<60%`, `60-89%`, `>=90%`) validados na camada `src/services/`. | Aprovado |
| **6. UX e Estados da Fetch API** | Todas as chamadas `fetch()` no frontend ativam estado `loading`, desabilitam botões durante o envio e exibem erros da API ao usuário. | Aprovado |
| **7. Governança de Agentes (`AGENTS.md`)** | Regras de SDD, camadas, paridade Prisma/Fallback, prevenção XSS (`escaparHtml`), `.env`, anonimização e testes (`npm test`) formalizadas para a Parte 2. | Aprovado |
| **8. Autenticação & RBAC Nativo (`RN05`)** | Hashing `crypto.scrypt` + `timingSafeEqual`, tokens `HMAC-SHA256`, omissão total de `senhaHash`, bloqueio de auto-promoção a `ADMIN` e códigos `401`/`403`/`409`. | Aprovado |
| **9. Expiração, CRUD e Anonimização** | Reconciliação automática de reservas vencidas (`RN06`), integridade de capacidade no `PATCH /api/espacos/:id` (`CA08`) e ausência total de nomes/locais reais. | Aprovado |
| **10. Hardening ACID, Privacidade, A11y e CI** | Transação ACID interativa + lock `FOR UPDATE` + índice único parcial (`CA10`), *rate limiting* `429`, mascaramento de e-mail e RBAC `403` em reservas sem titular (`CA11`), validações numéricas (`CA12`), painel Admin de usuários, A11y/Dark Mode, `npm run check` e CI (`.github/workflows/ci.yml`). | Aprovado |

---

## 4. Histórico Consolidado das Fases

### Parte 1 — Construção do MVP (Concluída)
- **[Aprovada & Concluída] Fase 0:** Especificação Funcional (`SPEC.md`), Arquitetura (`arquitetura.md`) e Planejamento Kanban (`TASKS.md`).
- **[Aprovada & Concluída] Fase 1:** Infraestrutura Docker, Setup Node.js e Modelagem Prisma ORM (`schema.prisma` + `seed.js`).
- **[Aprovada & Concluída] Fase 2:** Backend Core — Espaços, Semáforo em Tempo Real, Filtros e Crowdsourcing.
- **[Aprovada & Concluída] Fase 3:** Backend Reservas — Reserva Rápida (2 a 4h), Check-in e Check-out Colaborativo.
- **[Aprovada & Concluída] Fase 4:** Frontend — Interface Web Responsiva e Integração via Fetch API.
- **[Aprovada & Concluída] Fase 5:** Testes Automatizados (`npm test`), Auditoria Final de Code Review e Guia de Commits Semânticos.

### Parte 2 — Evolução, Governança de Agentes e Melhorias do Sistema (Concluída)
- **[Aprovada & Concluída] Etapa 2.0 (Setup & Governança):** Provisionamento do banco PostgreSQL 16 + Migration Inicial (`20261024042125_init`) e criação do contrato de regras [`AGENTS.md`](./AGENTS.md) para guiar as melhorias da Parte 2.
- **[Aprovada & Concluída] Fase 6 (Especificação SDD & Anonimização):** Atualização de [`docs/SPEC.md`](./docs/SPEC.md), [`docs/arquitetura.md`](./docs/arquitetura.md) e [`docs/TASKS.md`](./docs/TASKS.md) e higienização integral de nomes/locais reais em todo o projeto.
- **[Aprovada & Concluída] Fases 7 a 10 (Implementação Completa & Testes E2E):** Migration `20261206180109_add_usuarios_auth_parte2`, Seed de Usuários/Admins, Autenticação RBAC nativa, Expiração Automática, CRUD de Espaços, Mapa Visual de Assentos, Recomendação Inteligente, Favoritos, Modo Escuro e **`22/22` testes aprovados** (PostgreSQL + Fallback em Memória).
- **[Aprovada & Concluída] Fase 11 (Hardening, Atomicidade ACID, A11y & CI — `TASK-33` a `TASK-37`):** Implementação das 10 melhorias identificadas na auditoria do repositório, migration `20261206233000_add_unique_active_seat_index`, painel administrativo de usuários, testes isolados com limpeza automática (**`28/28` testes aprovados** no PostgreSQL 16 e no Fallback em Memória) e pipeline de CI no GitHub Actions.

---

## 5. Registro Analítico da Parte 2 — Governança de Agentes (`AGENTS.md`) e Evolução

### Interação #07 — Provisionamento Local, Migration Inicial e Auditoria de Infraestrutura

#### Prompts Exatos Utilizados na Conversa
1. **Prompt de Setup e Execução Local:**
   > `"instale e configure o que for necessario pra rodar esse projeto aqui"`
2. **Prompt de Revisão Humana sobre Containerização (Human-in-the-Loop):**
   > `"nao tem q confihurar docker"`

#### Contexto e Objetivo
Preparar e validar o ambiente completo de execução local no Windows para iniciar o ciclo de evolução do projeto, garantindo persistência real em PostgreSQL 16, aplicação das migrations do Prisma ORM, execução do seed oficial e validação da suíte de testes E2E.

#### Ações Executadas e Artefatos Gerados pela IA
1. Configuração de `ExecutionPolicy` (`RemoteSigned` para `CurrentUser`) no PowerShell, criação do arquivo local `.env` (ignorado pelo Git) a partir de [`.env.example`](./.env.example), instalação das dependências (`npm install`) e geração do cliente tipado (`npx prisma generate`).
2. Instalação automatizada do **PostgreSQL 16** via `winget` na porta padrão `5432` com banco `waze_espacos_db`, aplicação da migration versionada [`prisma/migrations/20261024042125_init/migration.sql`](./prisma/migrations/20261024042125_init/migration.sql) e população inicial com [`prisma/seed.js`](./prisma/seed.js).
3. Execução integral da suíte automatizada (`npm test`) com **`12/12` testes aprovados** e inicialização do servidor Express/Nodemon em `http://localhost:3000`.

#### Análise Crítica e Code Review Humano
- **Questionamento sobre Docker vs. PostgreSQL Nativo:** Na revisão humana (`"nao tem q confihurar docker"`), avaliou-se o trade-off de infraestrutura local: como a máquina Windows não possuía WSL 2 instalado previamente (o que exigiria reinicialização do sistema operacional para subir o Docker Desktop), o provisionamento do PostgreSQL 16 nativo na mesma porta (`5432`) e com as mesmas variáveis do `.env` manteve **100% de transparência para o Prisma ORM**, sem alterar nenhuma linha do [`docker-compose.yml`](./docker-compose.yml) (que segue pronto para uso em containers).

---

### Interação #08 — Abertura da Parte 2: Criação das Regras de Engenharia em `AGENTS.md`

#### Prompt Exato Utilizado na Conversa
> `"a parte 2 do trabalho é melhorar ele, vamos começar criando o agents.md para as regras e na documentaçao ia, os prompsts q usei nesse conversa para gerar ele"`

#### Contexto e Objetivo
Iniciar formalmente a **Parte 2 do Trabalho Acadêmico** (focada em evoluir e aprimorar o MVP) aplicando **Engenharia de Contexto (*Context Engineering*)**: criar o arquivo [`AGENTS.md`](./AGENTS.md) na raiz do repositório para estabelecer regras rígidas de arquitetura, domínio, segurança, UX, testes e SDD que governarão todas as intervenções de Agentes de IA nas próximas melhorias, além de documentar os prompts reais desta sessão.

#### Artefatos Gerados / Atualizados pela IA
1. [`AGENTS.md`](./AGENTS.md) — Documento normativo para Agentes de IA contendo:
   - **Fluxo SDD & Human-in-the-Loop:** Obrigação de consultar/atualizar [`docs/SPEC.md`](./docs/SPEC.md), [`docs/arquitetura.md`](./docs/arquitetura.md) e [`docs/TASKS.md`](./docs/TASKS.md) antes de codificar mudanças de escopo, além de manter rastreabilidade em `DOCUMENTACAO_IA.md`.
   - **Isolamento Estrito em 4 Camadas:** `src/routes/` $\rightarrow$ `src/controllers/` (100% com `try/catch` e `tratarErroController`) $\rightarrow$ `src/services/` (`criarErroDominio` e `prisma.$transaction`) $\rightarrow$ `src/lib/prisma.js`.
   - **Regra de Paridade Prisma ↔ Fallback em Memória:** Exigência explícita de sincronizar `prisma/schema.prisma`, migrations, `prisma/seed.js` e `src/lib/memoria-fallback.js` a cada evolução do modelo de dados.
   - **Invariantes de Domínio (`RN01` a `RN04`):** Preservação dos limiares do semáforo (`<60%`, `60–89%`, `>=90%`), fórmula híbrida com crowdsourcing de 2h, blocos de 2 a 4 horas e prevenção *case-insensitive* de conflito de assento.
   - **Segurança e UX no Frontend:** Uso centralizado de `requisitarApi()`, prevenção obrigatória de XSS via `escaparHtml()`, bloqueio de botões com `definirBotaoCarregando()` e feedback via `exibirToast()`.
   - **Qualidade, Testes e Git:** Cobertura obrigatória em `npm test` (caminho feliz + erros `400`/`404`/`409`) e padrão *Conventional Commits* em português.
2. [`DOCUMENTACAO_IA.md`](./DOCUMENTACAO_IA.md) — Inclusão desta seção consolidando o histórico da Parte 2 e todos os prompts utilizados na conversa.

#### Análise Crítica e Code Review da Dupla (`AGENTS.md`)
Durante a inspeção do [`AGENTS.md`](./AGENTS.md) gerado, validamos três pontos essenciais para evitar regressões nas próximas etapas da Parte 2:
1. **Aderência Real ao Código Existente:** Em vez de diretrizes genéricas, o `AGENTS.md` referencia os utilitários reais já presentes no código (`tratarErroController`, `criarErroDominio`, `calcularStatusTempoReal`, `requisitarApi`, `definirBotaoCarregando` e `escaparHtml`), impedindo que a IA crie padrões duplicados ou conflitantes nas novas features.
2. **Proteção da Resiliência Híbrida do Banco:** Como o projeto possui um motor de contingência em memória (`src/lib/memoria-fallback.js`) acoplado ao singleton `src/lib/prisma.js`, documentar a obrigatoriedade de manter ambos sincronizados evita que novas queries Prisma quebrem os testes offline.
3. **Trava de Qualidade Automatizada:** Definir `npm test` como critério obrigatório de aceite no próprio `AGENTS.md` garante que nenhuma melhoria da Parte 2 degrade os 12 testes já homologados na Parte 1.

---

### Interação #09 — FASE 6 (Parte 2): Definição do Escopo e Especificação SDD das 5 Melhorias + Login/RBAC

#### Prompts Exatos Utilizados na Conversa
1. **Solicitação de Sugestão de Backlog da Parte 2:**
   > `"sim"` *(em resposta à oferta de levantamento de melhorias técnicas e funcionais alinhadas ao `SPEC.md`)*
2. **Definição do Escopo Completo pelo Desenvolvedor Humano:**
   > `"os 4 e tambem um sistema de login e senha com usuarios e admins, com uma seed pra eles"`

#### Contexto e Objetivo
Seguindo estritamente a **Regra #1 e Regra #2 do [`AGENTS.md`](./AGENTS.md)** (*Especificação Antes do Código* e *Human-in-the-Loop para mudanças em `prisma/schema.prisma`*), antes de alterar qualquer código de produção ou criar migrações no banco, a IA consolidou toda a especificação funcional, arquitetural e de tarefas das **5 frentes de melhoria da Parte 2**:
1. **Sistema de Login e Senha com Perfis `USUARIO` e `ADMIN` + Seed de Contas (`RN05`):** Hashing criptográfico nativo (`crypto.scrypt` + `timingSafeEqual`), tokens assinados `HMAC-SHA256` (`AUTH_SECRET`), proteção RBAC nas rotas de gestão de espaços (`401`/`403`) e seed pré-populado com contas de administradores e estudantes.
2. **Expiração Automática de Reservas Vencidas + Tempo Restante (`RN06`):** Reconciliação automática de reservas com `dataHoraFimPrevista <= agora` (`CONCLUIDA` ou `CANCELADA`) e indicador visual regressivo.
3. **Mapa / Seletor Visual de Assentos no Modal de Reserva (`RN07`):** Grade interativa destacando assentos livres (clicáveis) e ocupados (bloqueados).
4. **CRUD Completo de Espaços + Correção de Code Review em `corSemaforo` (`RN02` & `RN07`):** Inclusão de `PATCH /api/espacos/:id` (bloqueando redução de capacidade abaixo das reservas ativas) e `DELETE /api/espacos/:id`, além de validação estrita `400 Bad Request` para `?corSemaforo=` e `?ordenarPor=`.
5. **Recomendação "Melhor Destino Agora", Ordenação, Favoritos e Live Sync (`RN08`):** Card inteligente estilo Waze, favoritos em `localStorage` e sincronização automática opcional a cada `30s`.

#### Artefatos Atualizados na Fase 6 (Spec-First)
1. [`docs/SPEC.md`](./docs/SPEC.md) — Inclusão das regras `RN05` a `RN08`, casos de uso `UC06` a `UC08`, critérios de aceitação `CA06` a `CA09` e requisito de segurança `RNF06`.
2. [`docs/arquitetura.md`](./docs/arquitetura.md) — Evolução do diagrama de camadas (incluindo `auth.middleware.js`), MER relacional com a entidade `USUARIO` (`1:N`), tabela de credenciais do Seed e contratos JSON completos de `/api/auth` e `PATCH/DELETE /api/espacos/:id`.
3. [`docs/TASKS.md`](./docs/TASKS.md) — Planejamento das Fases `6` a `10` com os cards `TASK-22` a `TASK-32`.

#### Análise Crítica e Decisões Arquiteturais Auditadas (Fase 6)
- **Zero Dependências Externas para Criptografia (`AGENTS.md` Seção 3):** Optou-se por usar o módulo nativo `node:crypto` (`scryptSync`, `randomBytes`, `timingSafeEqual` e `createHmac('sha256', ...)`) do Node.js 22 LTS em vez de pacotes externos (`bcrypt`/`jsonwebtoken`), mantendo a árvore de dependências enxuta, determinística e livre de vulnerabilidades de terceiros.
- **Prevenção de Escalonamento de Privilégio:** Foi especificado explicitamente que `POST /api/auth/registro` ignora qualquer campo `papel` enviado pelo cliente, atribuindo sempre `USUARIO`; contas `ADMIN` nascem exclusivamente via `prisma/seed.js` ou governança interna.
- **Compatibilidade Retroativa com os Testes da Parte 1:** O relacionamento `Reserva.usuarioId` foi modelado como opcional (`Int?`, `onDelete: SetNull`), permitindo vincular reservas autenticadas na Parte 2 e proteger reservas de usuários logados contra alterações de terceiros (`403 Forbidden`), sem quebrar os 12 testes E2E já homologados na Parte 1.

---

### Interação #10 — Revisão de Privacidade e Anonimização Total do Repositório

#### Prompt Exato Utilizado na Conversa
> `"remova todos os nomes reais de pessoas e lugares, adicione essa regra tbm"`

#### Contexto e Objetivo
Durante o *Code Review* humano da especificação da Parte 2, identificou-se a necessidade de reforçar a privacidade e neutralidade do repositório removendo qualquer referência a nomes reais de pessoas, logradouros, cidades, empresas, instituições de ensino e diretórios de usuário locais em todo o projeto, além de tornar essa restrição uma regra permanente em [`AGENTS.md`](./AGENTS.md).

#### Artefatos Auditados e Higienizados
1. [`AGENTS.md`](./AGENTS.md) — Adição da **Regra 7.2 (Proibição Estrita de Nomes Reais de Pessoas, Lugares e Instituições)** exigindo identificadores genéricos/fictícios (`@spotstudy.local`, `Estudante Demo 01`, `Biblioteca Central Acadêmica`) e links relativos.
2. [`LICENSE`](./LICENSE), [`package.json`](./package.json), [`README.md`](./README.md), [`docs/SPEC.md`](./docs/SPEC.md), [`docs/arquitetura.md`](./docs/arquitetura.md), [`docs/TASKS.md`](./docs/TASKS.md) e [`DOCUMENTACAO_IA.md`](./DOCUMENTACAO_IA.md) — Substituição integral de nomes próprios, instituições, endereços reais e caminhos absolutos de sistema operacional.
3. [`prisma/schema.prisma`](./prisma/schema.prisma), [`prisma/seed.js`](./prisma/seed.js), [`src/lib/memoria-fallback.js`](./src/lib/memoria-fallback.js), [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js), [`public/index.html`](./public/index.html) e [`public/js/app.js`](./public/js/app.js) — Padronização com dados 100% fictícios e reexecução do seed/testes.

---

### Interação #11 — FASES 7 a 10 (Parte 2): Implementação Completa (Auth RBAC, Seed, Expiração, CRUD, UI e Testes E2E)

#### Prompt Exato Utilizado na Conversa
> `"sim"` *(aprovação humana da especificação SDD e das contas fictícias da Parte 2 para execução completa das Fases 7 a 10)*

#### Contexto e Objetivo
Com a especificação e a regra de anonimização homologadas pela dupla, implementar integralmente todas as melhorias da Parte 2 respeitando cada diretriz do [`AGENTS.md`](./AGENTS.md) e validar `100%` dos cenários automatizados tanto no PostgreSQL 16 quanto no motor de contingência em memória.

#### Artefatos Criados / Modificados nas Fases 7 a 10
1. **Camada Criptográfica, Schema, Migration, Seed e Fallback (Fase 7):**
   - [`.env.example`](./.env.example) — Adição de `AUTH_SECRET` e `AUTH_EXPIRACAO_HORAS`.
   - [`src/lib/seguranca.js`](./src/lib/seguranca.js) — Hashing `crypto.scryptSync` com *salt* aleatório de 16 bytes, verificação `crypto.timingSafeEqual` e geração/verificação de token `HMAC-SHA256` (`HS256`).
   - [`prisma/schema.prisma`](./prisma/schema.prisma) & [`prisma/migrations/20261206180109_add_usuarios_auth_parte2/migration.sql`](./prisma/migrations/20261206180109_add_usuarios_auth_parte2/migration.sql) — Inclusão do Enum `PapelUsuario` (`USUARIO`, `ADMIN`), model `Usuario` (`usuarios`) e chaves estrangeiras opcionais `usuarioId` (`onDelete: SetNull`).
   - [`prisma/seed.js`](./prisma/seed.js), [`src/lib/prisma.js`](./src/lib/prisma.js) e [`src/lib/memoria-fallback.js`](./src/lib/memoria-fallback.js) — Criação das 5 contas iniciais (`admin@spotstudy.local`, `gestor@spotstudy.local`, `estudante01@spotstudy.local`, `estudante02@spotstudy.local`, `remoto01@spotstudy.local`) e suporte paritário a `usuario`, `espaco.update`, `espaco.delete` e `reserva.updateMany`.
2. **Backend Autenticação, RBAC, Expiração e CRUD (Fases 7 e 8):**
   - [`src/services/auth.service.js`](./src/services/auth.service.js), [`src/middlewares/auth.middleware.js`](./src/middlewares/auth.middleware.js), [`src/controllers/auth.controller.js`](./src/controllers/auth.controller.js) e [`src/routes/auth.routes.js`](./src/routes/auth.routes.js) — Endpoints `/api/auth/login`, `/api/auth/registro`, `/api/auth/me` e `/api/auth/usuarios` com `try/catch` em 100% dos controllers.
   - [`src/services/espaco.service.js`](./src/services/espaco.service.js), [`src/controllers/espaco.controller.js`](./src/controllers/espaco.controller.js) e [`src/routes/espaco.routes.js`](./src/routes/espaco.routes.js) — Reconciliação transacional `reconciliarReservasExpiradas()`, `PATCH /api/espacos/:id` (com trava `CA08` contra capacidade menor que reservas ativas), `DELETE /api/espacos/:id` e validação estrita de `corSemaforo` e `ordenarPor`.
   - [`src/services/reserva.service.js`](./src/services/reserva.service.js), [`src/controllers/reserva.controller.js`](./src/controllers/reserva.controller.js), [`src/routes/reserva.routes.js`](./src/routes/reserva.routes.js) e [`src/app.js`](./src/app.js) — Cálculo de `tempoRestanteMinutos`, filtro `?apenasMinhas=true` e proteção de titularidade (`401`/`403`).
3. **Frontend Responsivo e Testes Automatizados (Fases 9 e 10):**
   - [`public/index.html`](./public/index.html) e [`public/js/app.js`](./public/js/app.js) — Modal de Login/Cadastro com atalhos Demo, visibilidade condicional `ADMIN` (Criar/Editar/Excluir espaço), Mapa Visual interativo de Assentos no modal de reserva, Banner *"Recomendação Agora"*, Ordenação, Favoritos e *Auto-Sync* (`30s`).
   - [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) — Ampliação de `12` para **`22` testes automatizados** (`CA01` a `CA09`), aprovados integralmente (`22/22`) no PostgreSQL 16 e no Fallback em Memória.

#### Pontos Auditados no Code Review Humano (Fases 7 a 10)
- **Segurança contra Vazamento de Hash e Escalonamento de Papel:** Confirmado via testes `API 09`, `API 11` e `API 15` que `sanitizarUsuarioPublico()` remove `senhaHash` em todas as rotas e que `POST /api/auth/registro` ignora `papel: "ADMIN"` enviado maliciosamente no corpo JSON.
- **Grafo de Importações Acíclico no Backend:** A função `reconciliarReservasExpiradas()` foi centralizada em `espaco.service.js` e reutilizada por `reserva.service.js`, evitando dependências circulares entre services e middlewares.
- **Idempotência Real no PostgreSQL:** Durante os testes do `prisma/seed.js`, detectou-se e corrigiu-se o avanço das sequências `SERIAL` após `deleteMany()` adicionando `setval(pg_get_serial_sequence(...), 1, false)`, garantindo IDs determinísticos em reexecuções sucessivas do seed.

---

### Interação #12 — Bugfix de Segurança no Check-out, Refinamento de Marca (`SpotStudy`) e Modo Escuro

#### Prompt Exato Utilizado na Conversa
> `"consegui fazer um checkout sem estar logado, corrija isto, alem de remover o acesso rapido a contas do seed. e deixe o tirula so como spotstudy, sem waze ou mvp numero 20 parte 2, e adicone um botao de modo escuro"`

#### Contexto e Objetivo
Correção imediata de uma brecha de autorização encontrada em teste manual pelo desenvolvedor humano (reservas do seed com `usuarioId: null` aceitavam check-out sem login), acompanhada de ajustes de segurança e acabamento visual da interface (`SpotStudy` limpo, remoção de atalhos de contas do seed no modal de login e alternador de Modo Escuro).

#### Artefatos Modificados
1. [`src/routes/reserva.routes.js`](./src/routes/reserva.routes.js) e [`src/services/reserva.service.js`](./src/services/reserva.service.js) — Aplicação do middleware obrigatório `exigirAutenticacao` nas rotas `PATCH /:id/checkin`, `checkout` e `cancelar`, bloqueando qualquer usuário não autenticado com `401 Unauthorized`.
2. [`public/index.html`](./public/index.html), [`public/css/styles.css`](./public/css/styles.css) e [`public/js/app.js`](./public/js/app.js) — Título padronizado apenas para **SpotStudy**, remoção do bloco de acesso rápido às contas do seed no modal de login, ocultação de botões de check-in/check-out/cancelar para visitantes deslogados e inclusão do botão **Modo Escuro / Claro** persistido em `localStorage`.
3. [`docs/SPEC.md`](./docs/SPEC.md) e [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) — Atualização da `RN05.3` e inclusão de asserções `401 Unauthorized` para check-in e check-out sem token.

---

### Interação #13 — Exigência de Login Obrigatório para Criação de Reservas (`POST /api/reservas`)

#### Prompt Exato Utilizado na Conversa
> `"quero q a reserva so possa ser feita se logado tbm, consegu fazer sem logar aqui"`

#### Artefatos Modificados
1. [`src/routes/reserva.routes.js`](./src/routes/reserva.routes.js) e [`src/services/reserva.service.js`](./src/services/reserva.service.js) — Inclusão do middleware `exigirAutenticacao` em `POST /api/reservas` e trava explícita `401 Unauthorized` no service quando não houver usuário autenticado.
2. [`public/js/app.js`](./public/js/app.js) e [`public/index.html`](./public/index.html) — Botões de reserva exibem `"Entrar para Garantir Lugar"` quando deslogado, direcionando ao modal de autenticação antes de permitir abrir o mapa de assentos, além de versionamento de cache (`?v=2`) nos assets estáticos.
3. [`docs/SPEC.md`](./docs/SPEC.md) e [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) — Atualização da `RN05.3` e asserção explícita `401 Unauthorized` para `POST /api/reservas` sem token (`22/22` testes aprovados).

---

### Interação #14 — Padronização da Marca `SpotStudy` na Documentação e Cabeçalhos

#### Prompt Exato Utilizado na Conversa
> `"acho q so faltou atualizar os docs, olhei agora ainda esta mvp n 20 e coisas assim, da uma olhada"`

#### Artefatos Atualizados
- Padronizados os títulos, cabeçalhos e descrições para **SpotStudy** (removendo menções antigas a `MVP Nº 20` e `Waze`) em [`README.md`](./README.md), [`AGENTS.md`](./AGENTS.md), [`docs/SPEC.md`](./docs/SPEC.md), [`docs/arquitetura.md`](./docs/arquitetura.md), [`docs/TASKS.md`](./docs/TASKS.md), [`DOCUMENTACAO_IA.md`](./DOCUMENTACAO_IA.md), [`package.json`](./package.json), [`prisma/schema.prisma`](./prisma/schema.prisma), [`prisma/seed.js`](./prisma/seed.js), [`src/app.js`](./src/app.js), [`src/server.js`](./src/server.js), [`public/css/styles.css`](./public/css/styles.css) e [`public/js/app.js`](./public/js/app.js), preservando os identificadores técnicos de banco/Docker (`waze_espacos_db` / `pgdata_waze_estudo`) para manter compatibilidade com o banco já provisionado.

---

### Interação #15 — Auditoria Completa do Repositório (Lista das 10 Melhorias)

#### Prompt Exato Utilizado na Conversa
> `"revise o código e os artefatos neste repositorio e crie uma lista de 10 melhorias"`

#### Contexto e Objetivo
Realizar uma revisão técnica profunda de ponta a ponta (banco de dados, transações, concorrência, segurança HTTP, privacidade/RBAC, validação de dados, resiliência do fallback, acessibilidade/UX do frontend, automação de testes/CI e consistência documental) gerando um plano priorizado de 10 melhorias concretas antes de alterar o código.

---

### Interação #16 — FASE 11 (Hardening): Implementação das 10 Melhorias, Testes Isolados e CI

#### Prompt Exato Utilizado na Conversa
> `"Implemente todas, atualizando ou criando a documentaçao e testes necessarios, execute os testes e crie o commit"`

#### Artefatos Criados / Modificados na Fase 11
1. **Especificação SDD (`Spec-First`):**
   - [`docs/SPEC.md`](./docs/SPEC.md), [`docs/arquitetura.md`](./docs/arquitetura.md), [`docs/TASKS.md`](./docs/TASKS.md), [`README.md`](./README.md) e [`docs/kanban-prints/README.md`](./docs/kanban-prints/README.md) — Inclusão dos critérios `CA10`–`CA12`, requisitos `RNF02`–`RNF06`, cards `TASK-33`–`TASK-37`, índice parcial único e novos códigos `429`/`409`.
2. **Transações ACID Reais, Lock de Concorrência, Índice Único e Reconexão Automática:**
   - [`prisma/migrations/20261206233000_add_unique_active_seat_index/migration.sql`](./prisma/migrations/20261206233000_add_unique_active_seat_index/migration.sql) — Índice parcial único `idx_reservas_assento_ativo_unico` impedindo dois registros ativos (`ATIVA`/`EM_ANDAMENTO`) para o mesmo assento normalizado no mesmo espaço.
   - [`src/lib/prisma.js`](./src/lib/prisma.js) e [`src/lib/memoria-fallback.js`](./src/lib/memoria-fallback.js) — `$transaction(async (tx) => ...)` ACID real no PostgreSQL, transações serializadas com fila/mutex e rollback por `structuredClone` no motor em memória, detecção `P2002` de unicidade de assento e reconexão automática ao PostgreSQL a cada 5s.
   - [`src/services/reserva.service.js`](./src/services/reserva.service.js) — Lock pessimista `SELECT id FROM espacos WHERE id = ... FOR UPDATE` dentro de `$transaction` na criação de reservas (`CA10`) e check-out colaborativo atômico com callback transacional.
3. **Hardening de Segurança, Privacidade e Validação Estrita:**
   - [`src/middlewares/seguranca.middleware.js`](./src/middlewares/seguranca.middleware.js) — Headers defensivos (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) e *rate limiter* nativo em memória (`429 Too Many Requests`) nas rotas de login e cadastro.
   - [`src/lib/seguranca.js`](./src/lib/seguranca.js), [`src/app.js`](./src/app.js), [`src/routes/auth.routes.js`](./src/routes/auth.routes.js), [`src/controllers/espaco.controller.js`](./src/controllers/espaco.controller.js), [`src/routes/espaco.routes.js`](./src/routes/espaco.routes.js), [`src/services/auth.service.js`](./src/services/auth.service.js), [`src/services/espaco.service.js`](./src/services/espaco.service.js) e [`.env.example`](./.env.example) — Fail-fast para `AUTH_SECRET` (`>= 32` chars) em produção, omissão de `detalhes` em erros `500` em produção, limite de payload `100kb`, CORS configurável via `CORS_ORIGIN`, `modoPersistencia` transparente em `/api/health`, validação rigorosa de `valorConsumoMinimo`/`capacidadeTotal`/tamanhos de strings, mascaramento de e-mails para terceiros e restrição `403` para reservas sem titular (`usuarioId: null`).
4. **Frontend (Painel Admin de Usuários, A11y, Confirmação Estilizada e Contraste Dark Mode):**
   - [`public/index.html`](./public/index.html), [`public/css/styles.css`](./public/css/styles.css) e [`public/js/app.js`](./public/js/app.js) — Modal `Usuários` (`GET /api/auth/usuarios`) visível para `ADMIN`, modal estilizado de confirmação substituindo `window.confirm()`, acessibilidade (`role="dialog"`, `aria-modal`, `aria-live="polite"`, fechamento por `Esc`/backdrop e foco), alternador de visibilidade de senha, badge de modo de persistência (`PostgreSQL` vs `Fallback Memória`), renomeação `#banner-recomendacao` e contraste WCAG AA no modo escuro.
5. **Scripts, Verificador de Sintaxe, Testes Isolados e CI:**
   - [`package.json`](./package.json), [`src/tests/check-syntax.js`](./src/tests/check-syntax.js), [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) e [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) — Correção de `db:setup` (`prisma migrate deploy && prisma db seed`), criação de `npm run check`, limpeza automática dos dados temporários de teste no bloco `finally`, ampliação para **`28/28` testes aprovados** (incluindo corrida concorrente `CA10`, privacidade/RBAC `CA11`, validação `CA12`, rollback ACID e rate limit `429`) e pipeline CI no GitHub Actions.

#### Pontos Auditados no Code Review Humano (Fase 11)
- **Serialização de Transações no Fallback em Memória:** Durante a revisão de `src/lib/memoria-fallback.js`, adicionou-se uma fila *mutex* (`filaTransacao`) ao redor do *snapshot* `structuredClone`, impedindo que duas transações concorrentes no modo offline restaurem um *snapshot* antigo e desfaçam um commit paralelo já confirmado.
- **Prevenção de Deadlock Inter-Espaços:** A reconciliação de reservas expiradas dentro da transação de `criarReserva` foi restringida ao `espacoId` bloqueado via `FOR UPDATE`, evitando disputa de locks entre reservas simultâneas de espaços diferentes.
- **Exportação e Fail-Fast de `obterSegredoAuth`:** A própria suíte `API 24` detectou inicialmente a ausência de exportação de `obterSegredoAuth` em `src/lib/seguranca.js`, prontamente corrigida e validada junto à aprovação integral de `28/28` testes tanto no PostgreSQL 16 quanto no fallback em memória.

---

### Interação #17 — Refinamento de RBAC no Check-out (`ADMIN` só cancela reservas alheias) e Avaliação Opcional

#### Prompts Exatos Utilizados na Conversa
1. **Apontamento em Teste Manual (Human-in-the-Loop):**
   > `"testei agora e um admin pode fazer checkout e avaliar reservas de outras? acho q o botao tambem pode mudar para apenas fazer chechout"`
2. **Definição Explícita da Regra de Negócio:**
   > `"ele pode cancelar uma reserva, mas nao fazer o checkout nem avalia-la"` + `"Tornar a avaliação opcional no modal (pode fazer Check-out direto ou marcar para avaliar)"`

#### Artefatos Atualizados
1. [`docs/SPEC.md`](./docs/SPEC.md) — Atualização de `RN05.3` e `CA11` formalizando que check-in, check-out e avaliação são exclusivos do titular da reserva, enquanto `ADMIN` pode apenas cancelar reservas alheias ou sem titular.
2. [`src/services/reserva.service.js`](./src/services/reserva.service.js) — `validarPermissaoMutacaoReserva(reserva, usuarioAutenticado, tipoAcao)` bloqueia com `403 Forbidden` tentativas de `ADMIN` realizar `CHECKIN` ou `CHECKOUT` em reservas que não sejam suas, mantendo `CANCELAR` autorizado; em `realizarCheckOut`, o campo `autor` da avaliação utiliza `usuarioAutenticado.nome`.
3. [`public/index.html`](./public/index.html) e [`public/js/app.js`](./public/js/app.js) — Renomeação do botão para **`Fazer Check-out`**, ocultação de check-in/check-out para `ADMIN` em reservas de terceiros (exibindo apenas `Cancelar Reserva`), e checkbox opcional *"Quero avaliar o ambiente agora (opcional)"* no modal de check-out permitindo liberar a vaga diretamente sem avaliar.
4. [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) — Adição do teste `API 25` validando `403` para `ADMIN` em check-in/check-out alheio, `200` para cancelamento administrativo e `200` (`avaliacaoCriada: null`) para check-out direto do titular (**`29/29` testes aprovados**).

---

### Interação #18 — Remoção de Rótulo Redundante em Reservas e Substituição Integral de Emojis por Ícones SVG e Imagens Personalizadas

#### Prompt Exato Utilizado na Conversa
> `"remova isso Gestão Admin (check-out exclusivo do titular) e tambem susbtitua em todo lugar q for possível neste repositório, os emojis por icones e imagens personalizadas"`

#### Artefatos Criados / Modificados
1. **Ativos Visuais Personalizados (`public/images/`):**
   - [`public/images/logo-spotstudy.svg`](./public/images/logo-spotstudy.svg) — Logotipo vetorial geométrico do SpotStudy (usado na navbar, favicon, rodapé e cabeçalhos Markdown).
   - [`public/images/empty-state.svg`](./public/images/empty-state.svg) — Ilustração vetorial de estado vazio para buscas sem resultado.
   - [`public/images/badge-verde.svg`](./public/images/badge-verde.svg), [`public/images/badge-amarelo.svg`](./public/images/badge-amarelo.svg) e [`public/images/badge-vermelho.svg`](./public/images/badge-vermelho.svg) — Badges vetoriais customizados do semáforo de lotação.
   - [`public/images/espaco-biblioteca.jpg`](./public/images/espaco-biblioteca.jpg), [`public/images/espaco-cafeteria.jpg`](./public/images/espaco-cafeteria.jpg) e [`public/images/espaco-coworking.jpg`](./public/images/espaco-coworking.jpg) — Capas ilustradas personalizadas para cada categoria de espaço exibidas nos cards e no modal de detalhes.
2. **Biblioteca de Ícones SVG e Atualização da UI:**
   - [`public/js/icons.js`](./public/js/icons.js) — Registro centralizado de ícones SVG vetoriais (`currentColor`, acessíveis com `aria-hidden="true"` e zero dependências externas).
   - [`public/index.html`](./public/index.html), [`public/css/styles.css`](./public/css/styles.css) e [`public/js/app.js`](./public/js/app.js) — Remoção do texto `"Gestão Admin (check-out exclusivo do titular)"` e de códigos internos de especificação visíveis na UI (`RN01`/`RN05`/`RN06`), substituição de 100% dos emojis por ícones SVG customizados, integração das capas ilustradas por categoria e controle da fila de *toasts* (limite máximo de `5` notificações simultâneas removendo a mais antiga, tempo adaptativo de leitura de `3,5s` a `7,5s`, pausa ao passar o mouse e botão de fechamento manual).
3. **Backend, Seed, Testes e Documentação:**
   - [`src/services/espaco.service.js`](./src/services/espaco.service.js) (`semaforo.icone` atualizado para `status-verde` / `status-amarelo` / `status-vermelho`), [`src/server.js`](./src/server.js), [`src/lib/prisma.js`](./src/lib/prisma.js), [`prisma/seed.js`](./prisma/seed.js), [`src/tests/check-syntax.js`](./src/tests/check-syntax.js), [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js), [`README.md`](./README.md), [`AGENTS.md`](./AGENTS.md), [`docs/SPEC.md`](./docs/SPEC.md), [`docs/arquitetura.md`](./docs/arquitetura.md), [`docs/TASKS.md`](./docs/TASKS.md) e [`DOCUMENTACAO_IA.md`](./DOCUMENTACAO_IA.md) — Remoção integral de emojis em todo o repositório.

---

### Interação #19 — Limpeza da Navbar, Controle da Fila de Toasts e Efeito Fluido Viscoelástico nos Cards

#### Prompts Exatos Utilizados na Conversa
1. > `"remova isso tambem (RN06). Ao fazer Check-out, a vaga é liberada na hora!"`
2. > `"adicione um limite para toasts, tipo 5 na tela, o mais novo exclui o antigo e tambem limite de tempo o suficiente para ler"`
3. > `"remova este subtitulo"` *(referindo-se ao subtítulo truncado sob `SpotStudy` na navbar)*
4. > `"estava pensando, como todo o site é separado por 'cards', esses quadros com as informacoes podia ter leves animacoes de hover, com crescimento, talvez algo q lembre liquido com cores e efeitos de distorçao como mexer em algo n 100% sólido nem liquido, mas tudo bem leve, para n causar estranheza, e taqmbem facil de reconfigurar caso necessario"`

#### Artefatos Criados / Modificados
1. [`public/css/styles.css`](./public/css/styles.css) — Substituição do protótipo inicial em JS com halo desfocado por um efeito **Liquid Morph 100% CSS** (sem JS e sem névoa sobre o conteúdo), baseado em `border-radius` assimétrico de 8 valores (`@keyframes liquidCardMorph`), leve crescimento (`1.016x`), elevação suave (`-3px`) e contorno sutil harmonizado via variáveis `--morph-*` em `:root`, respeitando `prefers-reduced-motion`.
2. [`public/index.html`](./public/index.html) e [`public/js/app.js`](./public/js/app.js) — Remoção do subtítulo truncado da navbar e de códigos internos visíveis (`RN01`/`RN05`/`RN06`), fila de *toasts* limitada a `5` notificações simultâneas com duração adaptativa de leitura (`3,5s`–`7,5s`), pausa no *hover* e botão de fechamento manual, além da aplicação de `.card-fluido` / `.card-fluido-compacto` apenas nos cards individuais (sem afetar painéis grandes de formulário).
3. Validação integral com `npm run check` (`21/21` arquivos JS) e `npm test` (`29/29` testes aprovados).

---

### Interação #20 — Slide Switch Sol/Lua Gradual e Contorno Fluido com Ondas de Perímetro (Zero Blur)

#### Prompts Exatos Utilizados na Conversa
1. > `"quero o botao de modo escuro e claro seja um slide switch com animaçao q gira e transforma o sol na lua e vice versa, alterando o tempo da animaçao para algo mais gradua"`
2. > `"A animáco n ficou nada parecida com o feito liquido/viscoelastico e agora alem de tudo, deixa tudo borrado/pixelado com o hover do mouse, n precisa seguir o video 100%, crie algo parecido, mas pode definir seus parametros, q faça encaixar quando eu cpassar o mouse no card, afunde o ponto de entrada do cursor e gere ondas no contorno externo, com uma animacao de fluido leve"`

#### Artefatos Criados / Modificados
1. **Slide Switch Sol ↔ Lua Gradual ([`public/index.html`](./public/index.html), [`public/css/styles.css`](./public/css/styles.css) e [`public/js/app.js`](./public/js/app.js)):**
   - Substituição do botão simples de tema por um `role="switch"` deslizante (`--switch-duracao: 760ms`) com céu diurno/noturno, rotação de `360°`, retração dos raios solares e máscara SVG (`#spotstudy-moon-mask`) que transforma gradualmente o Sol em Lua crescente e vice-versa, acompanhada de transição gradual de cores da página (`html.tema-transicionando`, `680ms`).
2. **Contorno Fluido com Física de Onda 1D e Zero Pixelação ([`public/js/card-wave.js`](./public/js/card-wave.js) e [`public/css/styles.css`](./public/css/styles.css)):**
   - Remoção definitiva de `scale()`/`will-change: transform` sobre cards com texto (eliminando o embaçamento/pixelação do compositor GPU do Chrome).
   - Criação de um contorno vetorial SVG ao redor do perímetro externo do card simulando uma membrana elástica 1D fechada (equação de onda amortecida): ao entrar no card, o ponto exato do cursor afunda (`~7px`), dispara ondas fluidas ao redor de todo o contorno externo e encaixa suavemente ao estabilizar, com todos os parâmetros configuráveis em `SpotWave.config` / `SpotWave.reconfigurar()`.
3. Validação integral com `npm run check` (`22/22` arquivos JS) e `npm test` (`29/29` testes aprovados).

---

### Interação #21 — Rodapé Oficial SpotStudy com Créditos Autorizados e Licença MIT

#### Prompt Exato Utilizado na Conversa
> `"esta autorizado o uso do meu nome e da camile no rodapé além da liscencá, trabalho desenvolvido para disciplina de lab de programacao 2, e o que mais for necessario pra um rodapé"`

#### Artefatos Atualizados
1. [`public/index.html`](./public/index.html) — Reformulação do rodapé em layout institucional de 3 colunas (Marca + descrição + atribuição à disciplina *Laboratório de Programação 2*, Navegação rápida e Criadores/Repositório com Arthur Furtado e Camile) + barra inferior com copyright `© 2026` e link para a **Licença MIT**, removendo a lista de tecnologias.
2. [`LICENSE`](./LICENSE) e [`AGENTS.md`](./AGENTS.md) — Atualização dos titulares na Licença MIT e registro da exceção explícita autorizada pela dupla na Regra `7.2` (mantendo dados de seed, contas demo e testes 100% anonimizados).

---

### Interação #22 — Correção da Animação do Switch de Tema, Ondas de Densidade Constante em Pixels e Responsividade Fluida Multidispositivo

#### Prompts Exatos Utilizados na Conversa
1. > `"tambem remova este titulo extra da guia"`
2. > `"melhore a animaçao talvez com mais pontos para melhorar a sensacao e fazendo com a borda cinza, do conteudo acompanhe a colorida, e onda seja menos intensa e realmente se propague atraves do ponto de entrada ao inves da animacao ocorrer em toda borda de uma vez e n isso do video, alem de tbm ter o effeito de um leve crescimento elevacao e sombra na parte de fora,"`
3. > `"ta fianco um pixelzinhoi q demora mais pra sair quando o mouse sai de cima do card"`
4. > `"a animaçao do botao ta toda quebrado, e acho que o site poderia se adaptar melhor as telas, deixando maior aqui no pc, pra diferentes tamanhos e resolucoes e tambem para celulares e tablets de diferentes marcas resolucoes modelos, etc"`
5. > `"tbm percebi q animacao funciona muito mias como eu queria nos cards menores, tentei deixar de uma forma q a animacao fique igual aos cards menors como aqueles 5 na parte de cima em todos"`

#### Artefatos Atualizados
1. [`public/js/card-wave.js`](./public/js/card-wave.js) e [`public/css/styles.css`](./public/css/styles.css) — Evolução da membrana elástica 1D para densidade física constante de `4.2px/nó` (`140` a `520` nós conforme o perímetro do card), largura física fixa do afundamento (`28px`) e da frente de onda (`48px`), tempo uniforme de propagação (`~0.55s`) e calibração única no padrão dos 5 cards do topo (`profundidadeEntrada: 0.74`, `crescimentoHoverPx: 2.0`, `deslocamentoMaxPx: 6.5`) em todos os cards; corpo e borda unificados no mesmo `<path>` SVG com elevação inteira (`-2px`) e sombra externa sem borrar texto, correção do ponto residual de `1px` na saída e método `SpotWave.limparTudo()` ao redimensionar ou trocar de tema.
2. [`public/index.html`](./public/index.html), [`public/css/styles.css`](./public/css/styles.css) e [`public/js/app.js`](./public/js/app.js) — Título da guia simplificado para `SpotStudy`, correção completa do slide switch Sol ↔ Lua (camadas independentes girando com crossfade de opacidade no fundo noturno e transição de tema sincronizada em toda a página sem `<mask>` quebrada) e responsividade fluida com `.spot-container` (`min(95vw, 1720px)`), escala tipográfica `clamp()`, `viewport-fit=cover` / `safe-area-inset`, `100dvh`, navbar flexível em celulares compactos e grids de `1`/`2`/`3` colunas em celulares, tablets e desktops amplos.

---

### Interação #23 — Transição de Tema 60fps via View Transitions API, Correção do SVG da Lua, Banner Central Adaptável e Onda nos Filtros

#### Prompt Exato Utilizado na Conversa
> `"o que eu tinha falado da animacoa ruim olha, agora a luzainha ate sumiu e ta muito lagado, sem um fade legal parece so uns 5 frames q leva mais 5 entre cada, lag traniscao dura, agora lua sumiu, conserte com uma animacao fluida e suave no botao e no site todo, alem daquele card central q n troca de cor e os filtros n estao com a animacao de de liquido dos outros"`

#### Diagnóstico & Artefatos Atualizados
1. **SVG da Lua restaurado ([`public/index.html`](./public/index.html)):** O `<path>` anterior da lua crescente traçava o mesmo arco de ida e volta (área zero, invisível). Substituído pelo arco crescente completo (`M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z`) em cor clara luminosa (`#fef08a`) com crossfade escalonado durante o giro de `180°` Sol ↔ Lua.
2. **Eliminação do lag de 5 FPS na troca de tema ([`public/css/styles.css`](./public/css/styles.css) e [`public/js/app.js`](./public/js/app.js)):** Removida a regra universal `html.tema-transicionando * { transition: ... !important }` (que forçava recálculo de estilo e repaint de centenas de nós em CPU a cada frame). Substituída por crossfade 100% GPU via **View Transitions API** (`document.startViewTransition` com `::view-transition-new(root)` em fade suave de `580ms` e `::view-transition-group(theme-switch)` ao vivo no topo sem duplicação fantasma), mantendo o switch em `transform: translate3d` + `opacity` puros na GPU e fallback leve sem `*` para navegadores sem suporte.
3. **Banner central de recomendação e card do Semáforo reativos ao tema ([`public/index.html`](./public/index.html), [`public/css/styles.css`](./public/css/styles.css), [`public/js/app.js`](./public/js/app.js) e [`public/js/card-wave.js`](./public/js/card-wave.js)):** `.banner-recomendacao-card` alterna entre gradiente claro (`#ecfdf5 → #ffffff → #eef2ff`) e gradiente escuro (`#064e3b → #0f172a → #1e1b4b`), sincronizado também no gradiente SVG da onda; legenda do Semáforo no topo também acompanha os modos claro e escuro.
4. **Animação líquida no painel de filtros ([`public/index.html`](./public/index.html) e [`public/js/card-wave.js`](./public/js/card-wave.js)):** Adicionada classe `.card-fluido` (`data-fluid-tint="indigo"`) em `#painel-filtros` e teto de `nosMaximos` elevado para `760` nós para manter a densidade de `~4.2px/nó` idêntica aos cards menores do topo mesmo em painéis largos.
5. **Ajustes finais no rodapé institucional ([`public/index.html`](./public/index.html), [`public/js/icons.js`](./public/js/icons.js), [`public/css/styles.css`](./public/css/styles.css), [`LICENSE`](./LICENSE) e [`AGENTS.md`](./AGENTS.md)):** Atualização do crédito completo para **Arthur Furtado e Camile Brugnago**, aproximação dos perfis GitHub (`@thurzyn001` e `@ccawis2026`) com ícone vetorial oficial do GitHub e remoção dos itens redundantes no canto inferior direito.

---

### Interação #24 — Evolução Completa: Menu Hambúrguer de Busca/Filtros, Remoção do Semáforo & Opacidade, Privacidade de Reservas, Moderação, Perfis Customizáveis, Rede Social e Etapa 3

#### Prompts Exatos Utilizados na Conversa
1. > `"acho q as reservas so devem aparecer pra pessoa q fez ela, e nossa pra melhoria sera a criacao de um perfil para pessoas, com foto, descricao, banner customizaveis, likes e deslikes em seus avisos, likes e seguidores e amigos para perfis de pessoas e estabelicmentos, e gostaria q gerasse uma lista com essas e mais funcionalidades poara essa nova feature"`
2. > `"1: vamos planejar a etapa 3 primeiro. 2: devem ter placeholders para fotos e banners e e tambem dicas de tamanho alem de ajuste na posicao e validacoes. 3: O admin pode ver todas com o email sem censurar, pessoas podem tomar supensoes e banimentos por quebra de regra e a aba de filtros deve ir para um menu hamburguer na esuqerda q vai descer pra baixo com animacao, por enquanto so essa aba de filtros q ira se tornar uma barra de pesquisa com opcoes de filtro vai estar nesse menu hamburger da esquerda e acabei de perceber que o semaforo é inutil e que em vagas sobrando, lotando e lotado a opcaidade esta ruim em de enxergar, aumente, ja que agora o semaforo vai sair, atualize tudo que for necessario"`

#### Artefatos Criados e Modificados
1. **Especificação SDD & Governança:** [`docs/SPEC.md`](./docs/SPEC.md) (`RN09`–`RN12` e `CA13`–`CA17`), [`docs/arquitetura.md`](./docs/arquitetura.md), [`docs/TASKS.md`](./docs/TASKS.md) (`FASE 12`), [`AGENTS.md`](./AGENTS.md), [`README.md`](./README.md) e [`.gitignore`](./.gitignore) (`public/uploads/*`, `prisma/generated/`).
2. **UX de Navegação & Legibilidade:** [`public/index.html`](./public/index.html), [`public/css/styles.css`](./public/css/styles.css) e [`public/js/app.js`](./public/js/app.js) — Remoção do card de legenda do Semáforo (4 KPIs em largura total), badges `.badge-lotacao-verde/amarelo/vermelho` com `94%–96%` de opacidade sobre as capas nos modos claro e escuro e novo menu hambúrguer animado na esquerda abrindo para baixo com barra de pesquisa e filtros + contador de filtros ativos.
3. **Banco de Dados, Migration, Seed & Fallback:** [`prisma/schema.prisma`](./prisma/schema.prisma), migration [`20261207042000_evolucao_social_moderacao_perfis`](./prisma/migrations/20261207042000_evolucao_social_moderacao_perfis/migration.sql), [`prisma/seed.js`](./prisma/seed.js), [`src/lib/prisma.js`](./src/lib/prisma.js) e [`src/lib/memoria-fallback.js`](./src/lib/memoria-fallback.js) — Novos campos de perfil/mídia/moderação em `Usuario` e `Espaco` e 9 novas tabelas (`CurtidaAvaliacao`, `CurtidaPerfilUsuario`, `CurtidaEspaco`, `SeguidorUsuario`, `SeguidorEspaco`, `Amizade`, `ComunicadoEspaco`, `Notificacao`, `RegistroModeracao`) com paridade 100% entre PostgreSQL 16 e motor em memória.
4. **Backend (4 Camadas):** [`src/services/auth.service.js`](./src/services/auth.service.js), [`src/middlewares/auth.middleware.js`](./src/middlewares/auth.middleware.js), [`src/services/reserva.service.js`](./src/services/reserva.service.js), [`src/services/espaco.service.js`](./src/services/espaco.service.js), [`src/services/upload.service.js`](./src/services/upload.service.js), [`src/services/moderacao.service.js`](./src/services/moderacao.service.js), [`src/services/social.service.js`](./src/services/social.service.js), controllers (`upload`, `moderacao`, `social`), rotas (`upload`, `admin`, `perfil`, `social`, `espaco`, `reserva`) e [`src/app.js`](./src/app.js).
5. **Frontend Social, Editor de Mídia & Moderação:** [`public/js/social-ui.js`](./public/js/social-ui.js), [`public/js/icons.js`](./public/js/icons.js), [`public/js/app.js`](./public/js/app.js) e [`public/index.html`](./public/index.html) — Perfis de pessoas e estabelecimentos com placeholders SVG, dicas explícitas de tamanho (`400×400` 2MB / `1200×360` 4MB), arraste e sliders X/Y/Zoom, validações de formato/dimensão, likes/dislikes em avisos, curtidas/seguidores/amigos, modal Comunidade & Feed, sino de notificações, comunicados oficiais e painel Admin de suspensões/banimentos com e-mails sem censura.
6. **Validação & Code Review:** [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) expandido para **36/36 testes aprovados** tanto no **PostgreSQL 16** quanto no **Fallback em Memória** (`DB_PORT=59999`), além de `npm run check` (`33/33` arquivos JS), magic-byte validation bloqueando SVG/XSS e zero emojis em todo o repositório.

---

### Interação #25 — Contraste dos Botões Sociais na Capa, Limpeza da Navbar, Restrição de Gestão de Assentos ao Login e Onda de Saída ("Flecha Atravessando")

#### Prompt Exato Utilizado na Conversa
> `"bugs na imagem 1, desenhos de like e favorito so aparecem quando clicados, remov itens da imagem 2 e 3 e gostaria q o mesmo efeito de entradan do hover fosse adicionado no ponto de saida comop uma flecha atravessando sem quebrar a animacao ja feita e a parte de gestao de assentos so aparecesse depois de logado acho q seria melhor"`

#### Diagnóstico & Artefatos Atualizados
1. **Contraste de `Curtir` e `Seguir` na capa no Modo Escuro ([`public/css/styles.css`](./public/css/styles.css) e [`public/js/social-ui.js`](./public/js/social-ui.js)):** No modo escuro, os botões não clicados sobre a capa do modal de perfil do estabelecimento usavam `bg-white/95 text-slate-800` — a regra global `html.dark .text-slate-800` forçava texto branco enquanto `bg-white/95` permanecia branco, deixando ícones e rótulos invisíveis até o clique. Substituídos pelas classes semânticas dedicadas `.btn-capa-neutro`, `.btn-capa-curtido` e `.btn-capa-seguindo`, além da preservação de contraste escuro para `.bg-amber-400.text-slate-950` / `.bg-amber-400\/95.text-slate-950`.
2. **Limpeza da barra de navegação ([`public/index.html`](./public/index.html)):** Removidos os 4 itens excedentes da navbar superior (`API • PostgreSQL Online`, `Auto 30s`, botão `Reservas` com contador e ícone circular de sincronização manual), preservando o auto-sync silencioso em segundo plano em [`public/js/app.js`](./public/js/app.js) sem erros de referência nula.
3. **Seção "Gestão de Assentos" condicionada à autenticação ([`public/index.html`](./public/index.html) e [`public/js/app.js`](./public/js/app.js)):** A seção `#secao-reservas` e o link `#link-footer-reservas` iniciam ocultos (`hidden`) para visitantes deslogados e são exibidos dinamicamente em `atualizarInterfaceAutenticacao()` após login bem-sucedido (e ocultados novamente ao sair).
4. **Onda de saída simétrica "flecha atravessando" ([`public/js/card-wave.js`](./public/js/card-wave.js)):** Adicionado impulso externo simétrico (`forcaSaida: 0.9`, ~`+3.0px` além da borda, espelhando o afundamento de ~`-3.0px` na entrada) aplicado exatamente no nó de saída do ponteiro (`noSaida`), seguido por frente de relaxamento propagada (`framesPropagacaoSaida: 30`, `uAlvoSaida` e `raioCorSaidaInicial` preservados para travessias rápidas sem saltos artificiais), mantendo 100% intacta a física de entrada já aprovada e encerrando com limpeza total em ~66 frames sem ponto residual de 1px.
5. **Validação & Code Review:** Simulação numérica da física de entrada/saída validada para cards pequenos (`280×96`) e grandes (`460×520`) em permanência normal e passagem rápida; `npm run check` (`33/33` arquivos JS), balanço de chaves CSS, auditoria zero emojis e suíte completa `npm test` aprovada (**36/36** no **PostgreSQL 16** e **36/36** no **Fallback em Memória**).

---

### Interação #26 — Cadastro de Lojas/Donos com Verificação Admin, Gestão Compartilhada Dono/Admin, Moderação de Estabelecimentos, Regras no Menu Hambúrguer e Convite de Cadastro

#### Prompt Exato Utilizado na Conversa
> `"gostaria q a parte de se cadastras fosse pra lojas tbm com email de contato/ login senha e o dono pode se cadastrar mas stem q ser verificado por admin, tanto dono quanto admins podem excluir editar locais, estabelicmentos tambem podem tomar suspensoes e banimentos por quebrar regras e isso estaria no menu hamburger, junto com a secao de regras para usuarios e estabelicmentos ou na hora de entrar aparece aquela mensagem ainda n possui conta? Registresse aqui, atualize e crie o que for necessario e faça os commits"`

#### Artefatos Criados e Modificados
1. **Especificação SDD & Documentação:** [`docs/SPEC.md`](./docs/SPEC.md) (`RN05`, `RN07`, `RN13`, `CA18`–`CA19`), [`docs/arquitetura.md`](./docs/arquitetura.md), [`docs/TASKS.md`](./docs/TASKS.md) (`FASE 13`), [`AGENTS.md`](./AGENTS.md) e [`README.md`](./README.md).
2. **Banco de Dados, Migration, Seed & Fallback:** [`prisma/schema.prisma`](./prisma/schema.prisma), migration [`20261207063000_ecossistema_lojas_verificacao_moderacao_espacos`](./prisma/migrations/20261207063000_ecossistema_lojas_verificacao_moderacao_espacos/migration.sql), [`prisma/seed.js`](./prisma/seed.js), [`src/lib/prisma.js`](./src/lib/prisma.js) e [`src/lib/memoria-fallback.js`](./src/lib/memoria-fallback.js) — Inclusão de `PapelUsuario.DONO`, `StatusVerificacao`, `StatusEspaco`, `emailContato`, `donoId`, `RegistroModeracaoEspaco` e contas demo anonimizadas de dono aprovado (`dono01@spotstudy.local`) e pendente (`pendente.loja@spotstudy.local`) com paridade total entre PostgreSQL 16 e motor em memória.
3. **Backend (4 Camadas):** [`src/services/auth.service.js`](./src/services/auth.service.js), [`src/middlewares/auth.middleware.js`](./src/middlewares/auth.middleware.js), [`src/services/espaco.service.js`](./src/services/espaco.service.js), [`src/services/reserva.service.js`](./src/services/reserva.service.js), [`src/services/social.service.js`](./src/services/social.service.js), [`src/services/moderacao.service.js`](./src/services/moderacao.service.js), controllers (`espaco`, `social`, `moderacao`) e rotas (`espaco`, `social`, `admin`) — Cadastro de lojas com verificação obrigatória por `ADMIN`, gestão (`POST`/`PATCH`/`DELETE` e comunicados) liberada para `ADMIN` e `DONO` verificado proprietário, reconciliação automática de suspensões de locais, cancelamento de reservas `ATIVA` ao banir estabelecimento e notificações automáticas.
4. **Frontend (Menu Hambúrguer, Regras, Cadastro de Lojas & Moderação):** [`public/index.html`](./public/index.html), [`public/js/app.js`](./public/js/app.js), [`public/js/social-ui.js`](./public/js/social-ui.js) e [`public/css/styles.css`](./public/css/styles.css) — Mensagem *"Ainda não possui conta? Registre-se aqui"* no login, seletor de conta Pessoal vs Loja/Estabelecimento no registro, abas de Pesquisa/Filtros e **Regras (Usuários & Estabelecimentos)** no menu hambúrguer deslizante, atalhos de **Meus Estabelecimentos (`DONO`)** e **Verificações & Moderação (`ADMIN`, 3 abas: Verificações de Lojas, Moderação de Estabelecimentos e Contas/Usuários)** com contraste WCAG AA claro/escuro.
5. **Validação & Code Review:** [`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) expandido para **38/38 testes aprovados** (`API 33 — CA18` e `API 34 — CA19`) tanto no **PostgreSQL 16** quanto no **Fallback em Memória** (`DB_PORT=59999`), com `npm run check` (`33/33` JS), chaves CSS equilibradas e zero emojis.


---

### Interação #27 — Correção do Bug de Redimensionamento dos Cards e do Botão "Ler Regras da Plataforma"

#### Prompt Exato Utilizado na Conversa
> `"conserte esse bug nos cards e o botao de ler regras da plataforma la em baixo na hora de cadastrar n esta levando a nada"`

#### Diagnóstico & Artefatos Atualizados
1. **Card com contorno desalinhado ao mudar de tamanho ([`public/js/card-wave.js`](./public/js/card-wave.js)):** a geometria SVG (perímetro, `viewBox` e nós da membrana) só era recalculada ao entrar com o mouse; se o card mudasse de altura/largura durante o hover (abertura/fechamento do menu hambúrguer, troca de abas, reflow), o contorno ficava com o tamanho antigo. Adicionados `ResizeObserver` por card, `sincronizarGeometriaCard()` (reamostra nós, preserva estado e reposiciona o gradiente) executada também a cada frame da animação, limpeza do observer em `destruirEstado()` e `SpotWave.sincronizarCard/limparCard`.
2. **Botão "Ler Regras da Plataforma" sem efeito ([`public/js/app.js`](./public/js/app.js)):** o clique abria o menu hambúrguer, mas o listener global de "clique fora" (o botão está fora do menu) o fechava imediatamente. Agora o handler usa `stopPropagation()`, rola ao topo e o listener global ignora cliques dentro de `[role="dialog"]`.
3. **Cache ([`public/index.html`](./public/index.html)):** `card-wave.js?v=8` e `app.js?v=17`.
4. **Validação:** `npm run check` (`33/33`) e `npm test` **38/38** no PostgreSQL 16 e no Fallback em Memória.

---

### Interação #28 — Auto-Geração Resiliente do Prisma Client e Isolamento de Watch no Nodemon

#### Prompt Exato Utilizado na Conversa (Anonimizado)
> `"npm run dev -> Error: Cannot find module '../../prisma/generated/client' ... ve ai o q deu errado"`

#### Diagnóstico & Artefatos Atualizados
1. **Causa Raiz Identificada:** O `prisma/schema.prisma` gera o cliente em `./generated/client` (`prisma/generated/client`), diretório listado no `.gitignore`. Ao executar `npm run dev` diretamente sem rodar `npm run prisma:generate` ou `npm run db:setup` antes, o módulo `../../prisma/generated/client` ainda não existia no disco e interrompia a inicialização do servidor.
2. **Auto-Geração Resiliente no Carregamento ([`src/lib/prisma.js`](./src/lib/prisma.js)):** Adicionada a função `carregarPrismaClient()` que intercepta `MODULE_NOT_FOUND` para `prisma/generated/client`, invoca automaticamente `prisma generate` uma única vez via `spawnSync` quando a CLI local do Prisma está instalada e, em último caso, permite que o sistema opere via `memoria-fallback.js` sem derrubar o processo Node.js.
3. **Automação de Setup e Proteção contra Loop de Reload ([`package.json`](./package.json)):** Adicionado o hook `"postinstall": "prisma generate"` (garantindo geração automática logo após `npm install`) e `"nodemonConfig"` ignorando `prisma/generated/**`, `public/uploads/**` e `src/tests/**` para evitar reinicializações em loop do Nodemon ao gerar o cliente ou receber uploads.

---

### Interação #29 — Padronização das Bordas Neutras em Repouso e Propagação Fluida de Cor em Todos os Cards

#### Prompt Exato Utilizado na Conversa
> `"As cores da Animaçao de fluid q tem o efeito de ir completando a borda junto com a 'onda' ficam ativas sempre alguns cards mas ainda com efeito, mas no segundo e terceiro espaço q é amarelo e vermelho ficam ativas e sem animacao da cor ir completando, exemplifiquei no video, investigue para deixar todos como no primeiro espaço de estudo com a onda e a cor seguindo e desativar sem nao estiver em hover e corrija"`

#### Diagnóstico & Artefatos Atualizados
1. **Causa Raiz Identificada:**
   - Os cards de espaço `AMARELO` (`border-amber-200 hover:border-amber-400`) e `VERMELHO` (`border-rose-200 hover:border-rose-400`) em [`public/js/app.js`](./public/js/app.js), os cards de métrica *Assentos Livres* (`border-emerald-200`) e *Reservas Ativas* (`border-indigo-200`) em [`public/index.html`](./public/index.html) e o banner `.banner-recomendacao-card` em [`public/css/styles.css`](./public/css/styles.css) possuíam bordas coloridas fixas em repouso (além de classes `hover:border-*` que mudavam a cor antes do `pointermove`).
   - Como [`public/js/card-wave.js`](./public/js/card-wave.js) capturava `getComputedStyle(card).borderTopColor` como cor base do gradiente radial (`100%`) e ainda duplicava o contorno em `svgFundo` + `svgTopo` nos `.card-espaco`, o gradiente dos espaços amarelo e vermelho interpolava amarelo para amarelo e vermelho para vermelho (sem contraste para ver a cor avançando com a onda) e mantinha a borda colorida mesmo fora de hover.
2. **Padronização de Repouso Neutro em Todos os `.card-fluido`:**
   - [`public/js/app.js`](./public/js/app.js) — `obterEstilosSemaforo()` unificado com `cardBorder: 'border-slate-200'` para `VERDE`, `AMARELO` e `VERMELHO` (mantendo `data-fluid-tint` em `emerald`, `amber` e `rose` para colorir exclusivamente durante o hover) e limpeza preventiva `SpotWave.limparCard(bannerEl)` em `renderizarRecomendacao()`.
   - [`public/index.html`](./public/index.html) e [`public/css/styles.css`](./public/css/styles.css) — Bordas em repouso dos cards de métrica e de `.banner-recomendacao-card` padronizadas para cinza neutro (`border-slate-200` / `#e2e8f0` claro e `#334155` escuro) e cache atualizado (`styles.css?v=15`, `card-wave.js?v=9`, `app.js?v=18`).
3. **Contorno Único, `<defs>` Local e Desativação Garantida Fora de Hover ([`public/js/card-wave.js`](./public/js/card-wave.js)):**
   - Em `.card-espaco`, o contorno único (`pathBordaTopo`) recebe seu próprio `<defs>` com `radialGradient` enquanto `pathCorpo` renderiza apenas o preenchimento e a sombra (`stroke="none"`), eliminando dupla sobreposição de borda.
   - Adicionada verificação de saída em `scroll` e pós-`click` (`verificarSaidaSeDeslocou`) e limpeza completa de nós desconectados (`destruirEstado`), garantindo que nenhum card permaneça colorido fora de hover.

---

### Interação #30 — Animação Reversa da Borda Colorida Originada Exatamente no Ponto de Saída do Cursor

#### Prompt Exato Utilizado na Conversa
> `"outra correcao nessa mesma parte dos cards, borda e animacao, quando o hover ativa a animaçao começa a partir do ponto de entrada do cursor, mas quando o cursor sai e faz a animacao reversa a partir do ponto de entrada tambem, quero que seja a partir do ponto de saida"`

#### Diagnóstico & Artefatos Atualizados
1. **Causa Raiz:** Durante a saída do hover, o raio do `<radialGradient>` de cor continuava centrado em `(entradaX, entradaY)` e apenas encolhia de volta para o ponto de entrada, em vez de apagar a cor a partir de `(saidaX, saidaY)` acompanhando a onda física de saída.
2. **Máscara Vetorial Dual Entrada/Saída e Cruzamento Exato de Borda ([`public/js/card-wave.js`](./public/js/card-wave.js) e [`public/index.html`](./public/index.html)):**
   - Substituído o gradiente único por uma `<mask>` vetorial (`maskUnits="userSpaceOnUse"`) com dois círculos independentes sobre a borda neutra: `circleEntrada` (branco, revela a cor expandindo a partir do ponto de entrada) e `circleSaida` (preto com borda suave, apaga a cor expandindo a partir do ponto exato de saída, preservando intactas regiões ainda não coloridas em passagens rápidas).
   - Adicionado `calcularDistanciaMaximaBorda()` (distância exata do ponto de entrada/saída até o canto mais distante) e `calcularPontoCruzamentoBorda()` (interseção da trajetória do cursor com o retângulo do card) para precisão exata mesmo em movimentos rápidos do mouse.
   - Cache atualizado em [`public/index.html`](./public/index.html) (`card-wave.js?v=10`).

---

### Interação #31 — Separação Completa entre Curtir, Seguir e Favoritar nos Estabelecimentos

#### Prompt Exato Utilizado na Conversa
> `"uma coisa q percebi q ta errado, questao de seguir e favorito misturou, acho q tem q ter os dois, e principalmente deslogado favorito aparece no toast como favorito, o fundo troca de cor, like tbm mas n sobe o numero, logado favorito aparece a mensagem no toast como seguir e a mensagem, ajuste isso."`

#### Diagnóstico & Artefatos Atualizados
1. **Causa Raiz:** Os botões de *Seguir* e *Favoritar* estavam misturados em um único botão de estrela (`☆ Seguir (N)`). Quando deslogado, clicar nele redirecionava para `alternarFavoritoEspaco()` — exibindo toast de favorito e pintando o botão `Seguindo (N)` de amarelo sem incrementar o contador de seguidores; quando logado, a estrela chamava `POST /api/espacos/:id/seguir` e sobrescrevia `#contador-favoritos`, eliminando a distinção entre favoritos e seguidos.
2. **Especificação (`Spec-First`):** Atualizados [`docs/SPEC.md`](./docs/SPEC.md) (`RN11.2`) e [`README.md`](./README.md) formalizando **Curtir**, **Seguir** e **Favoritar** como três ações independentes.
3. **Três Ações Independentes nos Cards, Perfil do Estabelecimento e Filtros ([`public/js/app.js`](./public/js/app.js), [`public/js/social-ui.js`](./public/js/social-ui.js), [`public/index.html`](./public/index.html) e [`public/css/styles.css`](./public/css/styles.css)):**
   - **Curtir (`♡ N` / `♥ N`, rosa):** exige login (`POST /api/espacos/:id/curtir`), impede duplo clique, atualiza imediatamente o contador `totalCurtidas` e usa `cache: 'no-store'` em `requisitarApi()`.
   - **Seguir (`+ Seguir (N)` / `✓ Seguindo (N)`, índigo):** exige login (`POST /api/espacos/:id/seguir`), nunca redireciona para favoritos quando deslogado, atualiza imediatamente `totalSeguidores` e conta em seu próprio filtro `#filtro-seguidos` (*Espaços Seguidos*).
   - **Favoritar (`☆` / `★`, âmbar):** marcação pessoal independente sem contador falso, funcionando tanto deslogado quanto logado com toast sempre consistente (*salvo/removido dos seus favoritos*) e filtro dedicado `#filtro-favoritos` (*Meus Favoritos*).
   - Cache atualizado em [`public/index.html`](./public/index.html) (`styles.css?v=16`, `app.js?v=19`, `social-ui.js?v=4`).

---

### Interação #32 — Preparação Arquitetural e Deploy em Produção na Vercel (Serverless + Vercel Blob + PostgreSQL Remoto)

#### Prompt Exato Utilizado na Conversa
> `"agora vamos colocar na vercell"`

#### Decisões Human-in-the-Loop Aprovadas pela Dupla
1. **Banco de Dados na Nuvem:** Suporte completo a PostgreSQL remoto gerenciado (Prisma Postgres / Neon / Supabase) com migrations e seed inicial não destrutivo automatizados no build.
2. **Armazenamento de Uploads:** Provisionamento de **Vercel Blob** (`@vercel/blob`) para persistência de avatares e banners em ambiente serverless somente leitura, preservando `public/uploads/` em desenvolvimento local.
3. **Execução Completa:** Atualização prévia de documentação (`Spec-First`), ajustes em `prisma/schema.prisma`, `vercel.json`, backend, suíte de testes, configuração da Vercel e deploy em produção.

#### Artefatos Criados/Atualizados e Pontos Auditados
1. **Especificação e Documentação (`Spec-First`):** Atualizados [`docs/arquitetura.md`](./docs/arquitetura.md), [`.env.example`](./.env.example) e [`README.md`](./README.md) descrevendo a arquitetura na Vercel (`api/index.js`, CDN `public/`, `DATABASE_URL_POOLED` e `BLOB_READ_WRITE_TOKEN`).
2. **Runtime Serverless e Build Prisma ([`vercel.json`](./vercel.json), [`api/index.js`](./api/index.js), [`scripts/vercel-build.js`](./scripts/vercel-build.js), [`prisma/schema.prisma`](./prisma/schema.prisma) e [`package.json`](./package.json)):**
   - Adicionado `binaryTargets = ["native", "rhel-openssl-3.0.x"]` no `generator client` do Prisma e inclusão explícita `prisma/generated/client/**` em `vercel.json`.
   - Criado entrypoint [`api/index.js`](./api/index.js) exportando `src/app.js` com rewrite `/api/(.*)` e entrega estática de `public/` via CDN (`outputDirectory: "public"`).
   - Criado [`scripts/vercel-build.js`](./scripts/vercel-build.js) (`npm run vercel-build`): executa `prisma generate`, aplica `prisma migrate deploy` automaticamente quando uma `DATABASE_URL` remota (não-localhost) está presente e executa o seed oficial somente se a tabela `usuarios` estiver vazia (`count === 0`), evitando qualquer perda de dados em redeploys.
3. **Suporte a PostgreSQL Remoto & Connection Pooling ([`src/lib/prisma.js`](./src/lib/prisma.js)):**
   - Corrigido o pré-check TCP anteriormente fixo em `127.0.0.1`, passando a extrair host/porta dinamicamente da URL de banco (`obterUrlBancoRuntime` priorizando `DATABASE_URL_POOLED` / `POSTGRES_PRISMA_URL` sobre `DATABASE_URL`).
   - Para bancos remotos na nuvem, delega o handshake TLS/pooler diretamente ao `PrismaClient` com cooldown de reconexão em caso de erro de rede; localmente preserva o pré-check ultrarrápido de `250ms` e o fallback em memória.
4. **Uploads Validados no Vercel Blob ([`src/services/upload.service.js`](./src/services/upload.service.js)):**
   - Integrado `@vercel/blob` (`put` com acesso público e `del` na limpeza de imagens substituídas) sempre que `BLOB_READ_WRITE_TOKEN` estiver definido, mantendo todas as validações por magic bytes (`JPG`/`PNG`/`WebP`, bloqueio de SVG) e rejeitando com `503` (sem crash `EROFS`) caso a Vercel esteja sem token configurado.
5. **Testes Automatizados ([`src/tests/validacao-criterios.test.js`](./src/tests/validacao-criterios.test.js) e [`src/tests/check-syntax.js`](./src/tests/check-syntax.js)):**
   - Adicionados testes `DEPLOY 01` e `DEPLOY 02` validando resolução de URL pooled/remota, detecção local vs nuvem, reconhecimento de URLs Vercel Blob e proteção `503` em ambiente Vercel sem token.
   - Suíte validada integralmente: `npm run check` (`35/35` arquivos JS) e `npm test` (`40/40` testes aprovados).
