# Plano de Execução Incremental e Quadro Kanban (`TASKS.md`)

**Projeto:** MVP Nº 20 — "Waze" de Espaços de Estudo e Coworking  
**Disciplina:** Laboratório de Programação — Ciência da Computação (UNIFACVEST)  
**Metodologia:** Spec-Driven Development (SDD) + Human-in-the-Loop + Kanban (GitHub Projects)

---

## 1. Convenções de Engenharia e Git (Trabalho em Dupla)

### Padrão de Commits Semânticos (Conventional Commits)
Todos os commits realizados pela dupla devem seguir estritamente o formato `<tipo>(<escopo>): <descrição curta no imperativo>`:
- `docs:` criação ou atualização de documentação (`SPEC.md`, `arquitetura.md`, `README.md`, `DOCUMENTACAO_IA.md`).
- `chore:` configuração de ambiente, `package.json`, `.gitignore`, `docker-compose.yml` e scripts.
- `feat:` implementação de nova funcionalidade de negócio (rotas, controllers, services, schema Prisma, interface frontend).
- `fix:` correção de bugs identificados durante os testes ou durante o Code Review humano do código gerado por IA.
- `refactor:` melhorias de estrutura de código sem alteração de comportamento externo.

### Colunas do Quadro Kanban (GitHub Projects)
1. **📋 Backlog:** Todas as tarefas mapeadas na especificação aguardando início da fase correspondente.
2. **🎯 To Do (Fase Atual):** Cards liberados após aprovação humana da fase anterior.
3. **⚡ In Progress:** Tarefas em desenvolvimento ativo pela dupla com assistência da IA.
4. **🔍 Code Review (Human-in-the-Loop):** Código gerado submetido à inspeção rigorosa da dupla (validação de `try/catch`, status HTTP, regras de negócio e segurança).
5. **✅ Done:** Tarefa validada, testada e integrada via commit semântico.

---

## 2. Roadmap de Fases com Bloqueio (Human-in-the-Loop)

> [!IMPORTANT]
> **Regra de Ouro:** Nenhuma fase seguinte pode ser iniciada sem a validação do checklist da fase atual e o comando explícito de aprovação humana (`"Aprovado, avance para a Fase X"`).

---

### 🏁 FASE 0: Especificação e Arquitetura (Spec-Driven Development) — *[APROVADA]*
**Objetivo:** Definir 100% das regras de negócio, arquitetura em camadas, modelagem relacional, contratos REST e planejamento antes de escrever qualquer linha de código executável.

| ID do Card | Título do Card (GitHub Projects) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-01` | Elaborar Especificação Funcional e Regras do Semáforo (`docs/SPEC.md`) | Dupla (Conjunto) | `docs(spec)` | ✅ Concluído |
| `TASK-02` | Definir Arquitetura em Camadas, MER e Contratos da API (`docs/arquitetura.md`) | Dupla (Conjunto) | `docs(arch)` | ✅ Concluído |
| `TASK-03` | Estruturar Plano Incremental e Cards do Kanban (`docs/TASKS.md`) | Dupla (Conjunto) | `docs(tasks)` | ✅ Concluído |
| `TASK-04` | Criar Guia do Projeto (`README.md`) e Diário Analítico de IA (`DOCUMENTACAO_IA.md`) | Dupla (Conjunto) | `docs(readme)` | ✅ Concluído |

---

### 🐳 FASE 1: Infraestrutura Docker, Setup Node.js e Modelagem Prisma ORM — *[APROVADA]*
**Objetivo:** Configurar o ambiente Node.js LTS (22.x–24.x) com Express e Nodemon, provisionar o PostgreSQL 16 via Docker Compose com volume nomeado e implementar o `prisma/schema.prisma` com relacionamentos `1:N` e script de Seed inicial.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-05` | Configurar `.gitignore`, `.env.example` e `package.json` (Express, Prisma, Nodemon) | Verificar engine Node >= 22, script `dev` com `nodemon` e exclusão de `.env` e `node_modules` no Git. | Dev A | `chore(setup)` | ✅ Concluído |
| `TASK-06` | Criar `docker-compose.yml` com PostgreSQL 16 e volume nomeado | Garantir uso de variáveis de ambiente, `healthcheck` e volume persistente `pgdata_waze_estudo`. | Dev B | `chore(docker)` | ✅ Concluído |
| `TASK-07` | Implementar `prisma/schema.prisma` (`Espaco`, `Reserva`, `AvaliacaoCrowdsourcing`) | Validar relacionamentos `1:N`, Enums (`TipoEspaco`, `NivelSilencio`, `StatusReserva`, `PercepcaoLotacao`) e `onDelete: Cascade`. | Dev A | `feat(prisma)` | ✅ Concluído |
| `TASK-08` | Criar cliente singleton `src/lib/prisma.js` e script `prisma/seed.js` com dados realistas | Garantir seed idempotente com Bibliotecas, Cafeterias e Coworkings em diferentes faixas do semáforo (🟢, 🟡, 🔴). | Dev B | `feat(seed)` | ✅ Concluído |

---

### 🧠 FASE 2: Backend Core — Espaços, Semáforo em Tempo Real, Filtros e Crowdsourcing — *[APROVADA]*
**Objetivo:** Construir a estrutura do servidor Express e as camadas (`routes`, `controllers`, `services`) para listagem de espaços com cálculo dinâmico do semáforo, filtros inteligentes e envio de relatos colaborativos.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-09` | Configurar servidor Express (`src/app.js` e `src/server.js`) e rota `/api/health` | Validar middlewares (`express.json()`, CORS/arquivos estáticos) e resposta `200 OK`. | Dev A | `feat(server)` | ✅ Concluído |
| `TASK-10` | Implementar `espaco.service.js` com algoritmo do Semáforo (🟢 <60%, 🟡 60-89%, 🔴 >=90%) e Filtros | Verificar cálculo exato combinando reservas ativas e relatos recentes, além dos filtros (`temTomadas`, `wifiRapido`, `nivelSilencio`, `consumoMinimo`). | Dev A | `feat(espacos)` | ✅ Concluído |
| `TASK-11` | Implementar `espaco.controller.js` e `espaco.routes.js` (`GET /api/espacos`, `GET /:id`, `POST /`) | Auditar presença obrigatória de `try/catch` em todos os métodos e códigos HTTP (`200`, `201`, `400`, `404`, `500`). | Dev B | `feat(espacos)` | ✅ Concluído |
| `TASK-12` | Implementar endpoints de Crowdsourcing (`GET` e `POST /api/espacos/:id/avaliacoes`) | Validar Enums de barulho e percepção de lotação; garantir retorno `400` para dados inválidos e `404` se o espaço não existir. | Dev B | `feat(crowdsourcing)` | ✅ Concluído |

---

### 🪑 FASE 3: Backend Reservas — Reserva Rápida (2 a 4h), Check-in e Check-out Colaborativo — *[APROVADA]*
**Objetivo:** Implementar o módulo completo de reservas de assentos/bancadas com validação de blocos de 2 a 4 horas, prevenção de overbooking e transições de Check-in/Check-out integradas ao Crowdsourcing.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-13` | Implementar `reserva.service.js` (Criação de reserva 2–4h e bloqueio de lotação 100%) | Garantir rejeição se `duracaoHoras` não for `2`, `3` ou `4`, se o espaço estiver 100% ocupado ou se o assento específico já estiver em uso. | Dev A | `feat(reservas)` | ✅ Concluído |
| `TASK-14` | Implementar fluxos de Check-in, Check-out (com avaliação atômica) e Cancelamento no Service | Usar `prisma.$transaction` no Check-out quando houver avaliação de crowdsourcing anexada, liberando a vaga imediatamente. | Dev B | `feat(checkout)` | ✅ Concluído |
| `TASK-15` | Implementar `reserva.controller.js` e `reserva.routes.js` (`GET`, `POST`, `PATCH`) | Auditar blocos `try/catch`, mensagens de erro claras e códigos HTTP semânticos (`200`, `201`, `400`, `404`, `500`). | Dev A & B | `feat(reservas)` | ✅ Concluído |

---

### 💻 FASE 4: Frontend — Interface Web Responsiva e Integração via Fetch API — *[APROVADA]*
**Objetivo:** Construir uma interface web limpa, moderna e responsiva que consuma todos os endpoints da API via `Fetch API`, exibindo o semáforo visual, filtros dinâmicos, modal de reserva rápida, painel de check-in/check-out e relatos colaborativos.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-16` | Estruturar layout HTML5 + estilização moderna (Tailwind CSS / CSS3) com Semáforo Visual | Verificar acessibilidade, responsividade mobile/desktop, badges 🟢/🟡/🔴 e barra de filtros inteligentes. | Dev B | `feat(ui)` | ✅ Concluído |
| `TASK-17` | Implementar cliente JS (`Fetch API`) para listagem de espaços, filtros dinâmicos e estados de `loading` | Garantir tratamento visual de carregamento (spinners/skeletons) e tratamento de erros de rede (`try/catch` no frontend). | Dev A | `feat(frontend)` | ✅ Concluído |
| `TASK-18` | Implementar modais e fluxos interativos de Reserva Rápida (2–4h), Check-in/Check-out e Relato Crowdsourcing | Validar atualização imediata do semáforo na tela após reservar, fazer check-out ou enviar relato, com feedback via Toast. | Dev A & B | `feat(frontend)` | ✅ Concluído |

---

### 🔍 FASE 5: Testes End-to-End, Auditoria de Code Review e Fechamento Acadêmico — *[CONCLUÍDA]*
**Objetivo:** Validar todos os critérios de aceitação (`CA01` a `CA05`), registrar os Code Reviews completos no `DOCUMENTACAO_IA.md` e organizar as evidências do Kanban em `docs/kanban-prints/`.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-19` | Executar bateria de testes de integração da API e validar Critérios de Aceitação (`SPEC.md`) | Testar cenários de sucesso (`200`, `201`) e de borda/erro (`400` duração inválida, `400` lotado, `404` ID inexistente). | Dupla (Conjunto) | `test(api)` | ✅ Concluído |
| `TASK-20` | Finalizar `DOCUMENTACAO_IA.md` com análise crítica de todos os prompts e intervenções de Code Review | Garantir registro detalhado de cada fase, pontos auditados pela dupla e aprendizados de Engenharia de Software assistida por IA. | Dupla (Conjunto) | `docs(ia-review)` | ✅ Concluído |
| `TASK-21` | Salvar capturas de tela da evolução do GitHub Projects em `docs/kanban-prints/` | Verificar presença dos prints de início, meio e conclusão do quadro Kanban. | Dupla (Conjunto) | `docs(kanban)` | 📌 Guia Pronto |
