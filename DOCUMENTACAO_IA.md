# 🤖 Documentação Analítica de Uso de IA e Code Review (`DOCUMENTACAO_IA.md`)

**Projeto:** MVP Nº 20 — "Waze" de Espaços de Estudo e Coworking  
**Disciplina:** Laboratório de Programação — Ciência da Computação (UNIFACVEST)  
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

### 📌 Interação #01 — FASE 0: Especificação, Arquitetura e Planejamento

#### Contexto e Objetivo do Prompt
Definir o papel da IA como Arquiteto de Sistemas especialista em Spec-Driven Development, impor o bloqueio estrito de geração de código na Fase 0 e produzir toda a documentação base do **MVP Nº 20 ("Waze" de Espaços de Estudo e Coworking)**.

#### Síntese do Prompt Enviado
- **Role:** Engenheiro de Software Sênior / Arquiteto SDD.
- **Restrição Crítica (Regra de Ouro):** Proibição total de gerar código de aplicação na Fase 0; foco exclusivo nos arquivos Markdown de especificação e parada obrigatória para validação humana.
- **Escopo de Negócio:** Semáforo de lotação em tempo real (🟢 `< 60%`, 🟡 `60%–89%`, 🔴 `>= 90%`), filtros inteligentes (`temTomadas`, `wifiRapido`, `nivelSilencio`, `consumoMinimo`), reserva rápida de assento/bancada (blocos de 2 a 4 horas com check-in/check-out) e crowdsourcing em tempo real.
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

### 📌 Interação #02 — FASE 1: Infraestrutura Docker, Setup Node.js e Modelagem Prisma ORM

#### Contexto e Objetivo do Prompt
Após aprovação humana da Fase 0 (`"Aprovado, avance para a fase 1"`), o objetivo desta fase foi provisionar toda a infraestrutura de dados, configuração de pacotes Node.js LTS (22.x–24.x), containerização do PostgreSQL 16 via Docker Compose com volume nomeado e modelagem relacional `1:N` no Prisma ORM com script de Seed idempotente.

#### Artefatos Gerados pela IA na Fase 1
1. [`.gitignore`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/.gitignore) — Proteção contra versionamento de `.env`, `node_modules/` e logs.
2. [`.env.example`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/.env.example) — Modelo documentado de variáveis de ambiente para o PostgreSQL, Prisma e Express.
3. [`package.json`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/package.json) — Configuração de dependências (`express`, `@prisma/client`, `dotenv`, `cors`), `devDependencies` (`nodemon`, `prisma` v6), restrição de engine Node (`>=22.0.0 <25.0.0`) e comando `prisma.seed`.
4. [`docker-compose.yml`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/docker-compose.yml) — Serviço `postgres:16-alpine` com variáveis interpoladas do `.env`, volume nomeado `pgdata_waze_estudo` e `healthcheck` via `pg_isready`.
5. [`prisma/schema.prisma`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/prisma/schema.prisma) — Modelagem das tabelas `espacos`, `reservas` e `avaliacoes_crowdsourcing`, Enums tipados e relacionamentos `1:N` com `onDelete: Cascade`.
6. [`src/lib/prisma.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/lib/prisma.js) — Singleton do `PrismaClient` prevenindo exaustão de conexões durante o hot-reload do `nodemon`.
7. [`prisma/seed.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/prisma/seed.js) — População inicial com 5 espaços distribuídos estrategicamente nas 3 cores do semáforo:
   - 🟢 **Verde (`< 60%`):** Biblioteca Central UNIFACVEST (`30%`), Bistrô da Praça (`25%`) e Sala de Estudos Bloco B (`17%`);
   - 🟡 **Amarelo (`60%–89%`):** Café & Código Cowork (`70%`);
   - 🔴 **Vermelho (`>= 90%`):** Orion Tech Coworking (`90%`).

#### Análise Crítica e Code Review da Fase 1
- **Escolha da Versão do Prisma (`^6.5.0`):** Auditamos a compatibilidade do `schema.prisma` garantindo o uso da série `6.x` estável com `url = env("DATABASE_URL")` e configuração declarativa de seed no `package.json`.
- **Índices Compostos de Performance:** No `prisma/schema.prisma`, foram incluídos os índices `@@index([espacoId, status])` em `Reserva` e `@@index([espacoId, criadoEm])` em `AvaliacaoCrowdsourcing`, otimizando as consultas de agregação que calcularão o semáforo em tempo real na Fase 2.
- **Idempotência do Seed:** O arquivo `prisma/seed.js` executa `deleteMany()` na ordem inversa das chaves estrangeiras (`avaliacaoCrowdsourcing` -> `reserva` -> `espaco`) antes de inserir os registros, permitindo reexecutar `npx prisma db seed` quantas vezes for necessário durante os testes sem erros de duplicação.

---

### 📌 Interação #03 — FASE 2: Backend Core — Espaços, Semáforo em Tempo Real, Filtros e Crowdsourcing

#### Contexto e Objetivo do Prompt
Após aprovação da Fase 1 (`"vamos pra parte 2"`), o objetivo foi implementar o núcleo do servidor Express em camadas (`src/routes`, `src/controllers`, `src/services`), contendo o algoritmo do Semáforo Visual em Tempo Real (`RN01`), os Filtros Inteligentes (`RN02`) e os endpoints de atualização colaborativa via Crowdsourcing (`RN04`).

#### Artefatos Gerados pela IA na Fase 2
1. [`src/services/espaco.service.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/services/espaco.service.js) — Camada de domínio com cálculo do semáforo (`🟢 < 60%`, `🟡 60%–89%`, `🔴 >= 90%`), calibração por relatos das últimas 2 horas, filtros combinados (`temTomadas`, `wifiRapido`, `nivelSilencio`, `consumoMinimo`, `tipo`, `busca`, `corSemaforo`) e criação de relatos colaborativos.
2. [`src/controllers/espaco.controller.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/controllers/espaco.controller.js) — Controladores HTTP com blocos `try/catch` em 100% dos métodos e função `tratarErroController` que mapeia erros de domínio (`400`, `404`) e falhas internas (`500`).
3. [`src/routes/espaco.routes.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/routes/espaco.routes.js) — Mapeamento RESTful para `/api/espacos` e `/api/espacos/:id/avaliacoes`.
4. [`src/app.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/app.js) — Configuração de middlewares Express (`cors`, `express.json`, `express.static`), endpoint `/api/health` com verificação ativa do PostgreSQL (`SELECT 1`) e middleware de proteção contra JSON malformado (`400 Bad Request`).
5. [`src/server.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/server.js) — Ponto de entrada HTTP com encerramento gracioso (`SIGINT`/`SIGTERM`) desconectando o Prisma Client.

#### Análise Crítica e Code Review da Fase 2
- **Validação Estrita de Query Params Booleano e Enum:** Durante o Code Review do `espaco.service.js`, garantimos que a função `parseFiltroBooleano` trate entradas inválidas (ex: `?temTomadas=talvez`) lançando erro HTTP `400 Bad Request` explícito em vez de converter silenciosamente para `false`.
- **Consistência entre Nível de Silêncio Padrão e Tempo Real:** O filtro `?nivelSilencio=SILENCIOSO` verifica tanto o `nivelSilencioPadrao` quanto o `nivelSilencioAtual` reportado pelos últimos usuários via crowdsourcing, tornando a busca dinâmica.
- **Proteção contra Payload JSON Inválido:** Adicionamos no `src/app.js` um middleware específico para capturar `SyntaxError` do `express.json()`, retornando `400 Bad Request` semântico em vez de vazar stack trace `500`.

---

### 📌 Interação #04 — FASE 3: Backend Reservas — Reserva Rápida (2 a 4h), Check-in e Check-out Colaborativo

#### Contexto e Objetivo do Prompt
Após aprovação da Fase 2 (`"aprovado, avance para fase 3"`), o objetivo foi implementar o módulo completo de Reservas Rápidas de Assento/Bancada (`RN03`), garantindo blocos estritos de 2 a 4 horas, prevenção de overbooking (`CA03`), prevenção de conflito de assento e fluxo completo de Check-in, Check-out Colaborativo (`CA04` e `RN04`) e Cancelamento.

#### Artefatos Gerados pela IA na Fase 3
1. [`src/services/reserva.service.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/services/reserva.service.js) — Regras de negócio para criação de reserva (`duracaoHoras IN [2, 3, 4]`), bloqueio de lotação máxima (`100%`), validação de colisão de assento (`identificadorAssento`) e transições de estado (`ATIVA` $\rightarrow$ `EM_ANDAMENTO` $\rightarrow$ `CONCLUIDA` / `CANCELADA`).
2. [`src/controllers/reserva.controller.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/controllers/reserva.controller.js) — Controladores HTTP com `try/catch` em todos os métodos e códigos HTTP semânticos (`200`, `201`, `400`, `404`, `500`).
3. [`src/routes/reserva.routes.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/routes/reserva.routes.js) — Rotas RESTful `GET /api/reservas`, `POST /api/reservas`, `PATCH /api/reservas/:id/checkin`, `PATCH /api/reservas/:id/checkout` e `PATCH /api/reservas/:id/cancelar`.
4. [`src/app.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/app.js) — Integração do roteador `/api/reservas`.

#### Análise Crítica e Code Review da Fase 3
- **Atomicidade Transacional no Check-out (`prisma.$transaction`):** Quando o estudante realiza o check-out enviando sua avaliação colaborativa sobre barulho e lotação, o método `realizarCheckOut` executa `prisma.$transaction([updateReserva, createAvaliacao])`, garantindo que a liberação da vaga e o registro do relato ocorram de forma atômica.
- **Retorno Imediato do Semáforo Recalculado:** Todas as operações mutáveis (`criarReserva`, `realizarCheckIn`, `realizarCheckOut`, `cancelarReserva`) retornam `{ reserva, espacoAtualizado }`, permitindo que o Frontend atualize instantaneamente o badge do semáforo sem precisar de um round-trip HTTP extra.
- **Validação Case-Insensitive de Assento:** A checagem de conflito de assento normaliza o `identificadorAssento` (`trim().toLowerCase()`), impedindo que dois alunos reservem `"Bancada A - 01"` e `"bancada a - 01"` simultaneamente.

---

### 📌 Interação #05 — FASE 4: Frontend — Interface Web Responsiva e Integração via Fetch API

#### Contexto e Objetivo do Prompt
Após aprovação da Fase 3 (`"vamos pra fase 4"`), o objetivo foi desenvolver a camada de apresentação completa em `public/` consumindo a API Node.js via **Fetch API**, tratando explicitamente estados de carregamento (`loading`), feedback visual de ações (Toasts e badges dinâmicos) e erros de rede (`CA05`).

#### Artefatos Gerados pela IA na Fase 4
1. [`public/index.html`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/public/index.html) — Interface web semântica e responsiva (HTML5 + Tailwind CSS) estruturada com Header de status da API, Painel de Métricas e Legenda do Semáforo (`RN01`), Barra de Filtros Inteligentes (`RN02`), Grid de Espaços em Tempo Real, Painel de Check-in/Check-out e 5 Modais interativos (Reserva Rápida 2–4h, Check-out Colaborativo, Relato Crowdsourcing Avulso, Detalhes do Espaço e Cadastro de Novo Espaço).
2. [`public/css/styles.css`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/public/css/styles.css) — Animações de pulso do semáforo (`dot-semaforo-verde`, `dot-semaforo-amarelo`, `dot-semaforo-vermelho`), efeito shimmer para Skeleton Loading (`skeleton-shimmer`) e transições suaves de modais.
3. [`public/js/app.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/public/js/app.js) — Cliente HTTP centralizado (`requisitarApi`) baseado em `fetch()` com `try/catch`, gerenciamento explícito de `loading`, bloqueio de botões durante submissão (`definirBotaoCarregando`), sistema de notificações Toast e sanitização HTML contra XSS (`escaparHtml`).

#### Análise Crítica e Code Review da Fase 4
- **Prevenção de XSS (Cross-Site Scripting):** Na revisão do código de renderização dinâmica do DOM (`renderizarCardEspaco` e `renderizarCardReserva`), garantimos que todo conteúdo textual oriundo do banco/usuários (`nome`, `autor`, `comentario`, `identificadorAssento`) passe pela função `escaparHtml()` antes de ser injetado em template literals.
- **Prevenção de Duplo Clique e Race Conditions (`CA05`):** A função `definirBotaoCarregando()` desabilita o botão de submit (`disabled = true`) e exibe spinner enquanto a requisição `fetch()` está pendente, evitando reservas ou relatos duplicados.
- **Feedback Visual de Lotação 100% (`CA03`):** Quando `assentosDisponiveis <= 0`, o botão de reserva no card é automaticamente bloqueado com o rótulo `"🔴 Lotação Máxima Atingida (0 vagas)"`, alinhando a restrição visual da UI com a trava de segurança do Backend.

---

### 📌 Interação #06 — FASE 5: Testes Automatizados, Fechamento Analítico e Consolidação de Commits

#### Contexto e Objetivo do Prompt
Após aprovação da Fase 4 (`"aprovado vamos para fase, prepare os commits e como rodar"`), o objetivo final foi implementar a suíte automatizada de validação dos Critérios de Aceitação (`CA01`–`CA04`), finalizar o diário analítico de Engenharia de Software assistida por IA e consolidar o roteiro de commits semânticos e execução local.

#### Artefatos Gerados pela IA na Fase 5
1. [`src/tests/validacao-criterios.test.js`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/src/tests/validacao-criterios.test.js) — Script automatizado (`npm test`) utilizando o módulo nativo `assert` do Node.js para verificar os limiares do semáforo (`<60%` Verde, `60–89%` Amarelo, `>=90%` Vermelho), transições de ocupação e calibração via Crowdsourcing.
2. [`package.json`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/package.json) — Adição do script `"test": "node src/tests/validacao-criterios.test.js"`.
3. [`docs/TASKS.md`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/docs/TASKS.md) e [`DOCUMENTACAO_IA.md`](file:///c:/Users/arthu/OneDrive/Desktop/Estudos/TrabalhoLAB2/DOCUMENTACAO_IA.md) — Fechamento completo das 5 fases do workflow Spec-Driven Development.

#### Conclusão Analítica da Dupla sobre o Uso de IA (Spec-Driven Development)
A adoção rigorosa do **Spec-Driven Development (SDD)** com bloqueio de fase (*Human-in-the-Loop*) demonstrou na prática que:
1. Definir previamente os contratos de dados e regras de negócio em `docs/SPEC.md` e `docs/arquitetura.md` (Fase 0) eliminou ambiguidades entre o Backend Express/Prisma e o Frontend Fetch API.
2. O papel do engenheiro humano como **Code Reviewer rigoroso** garantiu que requisitos não-funcionais críticos — como tratamento de exceções `try/catch` em todos os controllers, transações atômicas (`prisma.$transaction`) no check-out colaborativo, proteção contra XSS no frontend e isolamento de variáveis sensíveis no `.env` — fossem cumpridos integralmente.

---

## 3. Matriz de Auditoria de Code Review Executada (Fases 1 a 5)

| Critério de Engenharia | O que o Revisor Humano Auditou | Status da Revisão |
| :--- | :--- | :--- |
| **1. Isolamento de Credenciais** | `docker-compose.yml` e Prisma leem credenciais exclusivamente do `.env` e `.env` consta no `.gitignore`. | ✅ Aprovado |
| **2. Persistência Docker** | Declaração do volume nomeado `pgdata_waze_estudo` mapeado para `/var/lib/postgresql/data`. | ✅ Aprovado |
| **3. Integridade Prisma `1:N`** | Chaves estrangeiras (`espacoId`) e `onDelete: Cascade` nos models `Reserva` e `AvaliacaoCrowdsourcing`. | ✅ Aprovado |
| **4. Tratamento de Erros HTTP** | Todos os métodos em `src/controllers/` possuem bloco `try/catch` e retornam status semânticos (`200`, `201`, `400`, `404`, `500`). | ✅ Aprovado |
| **5. Regras de Negócio no Backend** | Restrição de 2 a 4 horas e limiares do semáforo (`<60%`, `60-89%`, `>=90%`) validados na camada `src/services/`. | ✅ Aprovado |
| **6. UX e Estados da Fetch API** | Todas as chamadas `fetch()` no frontend ativam estado `loading`, desabilitam botões durante o envio e exibem erros da API ao usuário. | ✅ Aprovado |

---

## 4. Histórico Consolidado das Fases

- **[Aprovada & Concluída] Fase 0:** Especificação Funcional (`SPEC.md`), Arquitetura (`arquitetura.md`) e Planejamento Kanban (`TASKS.md`).
- **[Aprovada & Concluída] Fase 1:** Infraestrutura Docker, Setup Node.js e Modelagem Prisma ORM (`schema.prisma` + `seed.js`).
- **[Aprovada & Concluída] Fase 2:** Backend Core — Espaços, Semáforo em Tempo Real, Filtros e Crowdsourcing.
- **[Aprovada & Concluída] Fase 3:** Backend Reservas — Reserva Rápida (2 a 4h), Check-in e Check-out Colaborativo.
- **[Aprovada & Concluída] Fase 4:** Frontend — Interface Web Responsiva e Integração via Fetch API.
- **[Aprovada & Concluída] Fase 5:** Testes Automatizados (`npm test`), Auditoria Final de Code Review e Guia de Commits Semânticos.
