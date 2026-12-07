# Plano de Execução Incremental e Quadro Kanban (`TASKS.md`)

**Projeto:** SpotStudy — Espaços de Estudo e Coworking  
**Disciplina:** Laboratório de Programação — Ciência da Computação  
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
1. **Backlog:** Todas as tarefas mapeadas na especificação aguardando início da fase correspondente.
2. **To Do (Fase Atual):** Cards liberados após aprovação humana da fase anterior.
3. **In Progress:** Tarefas em desenvolvimento ativo pela dupla com assistência da IA.
4. **Code Review (Human-in-the-Loop):** Código gerado submetido à inspeção rigorosa da dupla (validação de `try/catch`, status HTTP, regras de negócio e segurança).
5. **Done:** Tarefa validada, testada e integrada via commit semântico.

---

## 2. Roadmap de Fases com Bloqueio (Human-in-the-Loop)

> [!IMPORTANT]
> **Regra de Ouro:** Nenhuma fase seguinte pode ser iniciada sem a validação do checklist da fase atual e o comando explícito de aprovação humana (`"Aprovado, avance para a Fase X"`).

---

### FASE 0: Especificação e Arquitetura (Spec-Driven Development) — *[APROVADA]*
**Objetivo:** Definir 100% das regras de negócio, arquitetura em camadas, modelagem relacional, contratos REST e planejamento antes de escrever qualquer linha de código executável.

| ID do Card | Título do Card (GitHub Projects) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- |
| `TASK-01` | Elaborar Especificação Funcional e Regras do Semáforo (`docs/SPEC.md`) | Dupla (Conjunto) | `docs(spec)` | Concluído |
| `TASK-02` | Definir Arquitetura em Camadas, MER e Contratos da API (`docs/arquitetura.md`) | Dupla (Conjunto) | `docs(arch)` | Concluído |
| `TASK-03` | Estruturar Plano Incremental e Cards do Kanban (`docs/TASKS.md`) | Dupla (Conjunto) | `docs(tasks)` | Concluído |
| `TASK-04` | Criar Guia do Projeto (`README.md`) e Diário Analítico de IA (`DOCUMENTACAO_IA.md`) | Dupla (Conjunto) | `docs(readme)` | Concluído |

---

### FASE 1: Infraestrutura Docker, Setup Node.js e Modelagem Prisma ORM — *[APROVADA]*
**Objetivo:** Configurar o ambiente Node.js LTS (22.x–24.x) com Express e Nodemon, provisionar o PostgreSQL 16 via Docker Compose com volume nomeado e implementar o `prisma/schema.prisma` com relacionamentos `1:N` e script de Seed inicial.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-05` | Configurar `.gitignore`, `.env.example` e `package.json` (Express, Prisma, Nodemon) | Verificar engine Node >= 22, script `dev` com `nodemon` e exclusão de `.env` e `node_modules` no Git. | Dev A | `chore(setup)` | Concluído |
| `TASK-06` | Criar `docker-compose.yml` com PostgreSQL 16 e volume nomeado | Garantir uso de variáveis de ambiente, `healthcheck` e volume persistente `pgdata_waze_estudo`. | Dev B | `chore(docker)` | Concluído |
| `TASK-07` | Implementar `prisma/schema.prisma` (`Espaco`, `Reserva`, `AvaliacaoCrowdsourcing`) | Validar relacionamentos `1:N`, Enums (`TipoEspaco`, `NivelSilencio`, `StatusReserva`, `PercepcaoLotacao`) e `onDelete: Cascade`. | Dev A | `feat(prisma)` | Concluído |
| `TASK-08` | Criar cliente singleton `src/lib/prisma.js` e script `prisma/seed.js` com dados realistas | Garantir seed idempotente com Bibliotecas, Cafeterias e Coworkings em diferentes faixas do semáforo (`VERDE`, `AMARELO`, `VERMELHO`). | Dev B | `feat(seed)` | Concluído |

---

### FASE 2: Backend Core — Espaços, Semáforo em Tempo Real, Filtros e Crowdsourcing — *[APROVADA]*
**Objetivo:** Construir a estrutura do servidor Express e as camadas (`routes`, `controllers`, `services`) para listagem de espaços com cálculo dinâmico do semáforo, filtros inteligentes e envio de relatos colaborativos.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-09` | Configurar servidor Express (`src/app.js` e `src/server.js`) e rota `/api/health` | Validar middlewares (`express.json()`, CORS/arquivos estáticos) e resposta `200 OK`. | Dev A | `feat(server)` | Concluído |
| `TASK-10` | Implementar `espaco.service.js` com algoritmo do Semáforo (`VERDE` <60%, `AMARELO` 60-89%, `VERMELHO` >=90%) e Filtros | Verificar cálculo exato combinando reservas ativas e relatos recentes, além dos filtros (`temTomadas`, `wifiRapido`, `nivelSilencio`, `consumoMinimo`). | Dev A | `feat(espacos)` | Concluído |
| `TASK-11` | Implementar `espaco.controller.js` e `espaco.routes.js` (`GET /api/espacos`, `GET /:id`, `POST /`) | Auditar presença obrigatória de `try/catch` em todos os métodos e códigos HTTP (`200`, `201`, `400`, `404`, `500`). | Dev B | `feat(espacos)` | Concluído |
| `TASK-12` | Implementar endpoints de Crowdsourcing (`GET` e `POST /api/espacos/:id/avaliacoes`) | Validar Enums de barulho e percepção de lotação; garantir retorno `400` para dados inválidos e `404` se o espaço não existir. | Dev B | `feat(crowdsourcing)` | Concluído |

---

### FASE 3: Backend Reservas — Reserva Rápida (2 a 4h), Check-in e Check-out Colaborativo — *[APROVADA]*
**Objetivo:** Implementar o módulo completo de reservas de assentos/bancadas com validação de blocos de 2 a 4 horas, prevenção de overbooking e transições de Check-in/Check-out integradas ao Crowdsourcing.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-13` | Implementar `reserva.service.js` (Criação de reserva 2–4h e bloqueio de lotação 100%) | Garantir rejeição se `duracaoHoras` não for `2`, `3` ou `4`, se o espaço estiver 100% ocupado ou se o assento específico já estiver em uso. | Dev A | `feat(reservas)` | Concluído |
| `TASK-14` | Implementar fluxos de Check-in, Check-out (com avaliação atômica) e Cancelamento no Service | Usar `prisma.$transaction` no Check-out quando houver avaliação de crowdsourcing anexada, liberando a vaga imediatamente. | Dev B | `feat(checkout)` | Concluído |
| `TASK-15` | Implementar `reserva.controller.js` e `reserva.routes.js` (`GET`, `POST`, `PATCH`) | Auditar blocos `try/catch`, mensagens de erro claras e códigos HTTP semânticos (`200`, `201`, `400`, `404`, `500`). | Dev A & B | `feat(reservas)` | Concluído |

---

### FASE 4: Frontend — Interface Web Responsiva e Integração via Fetch API — *[APROVADA]*
**Objetivo:** Construir uma interface web limpa, moderna e responsiva que consuma todos os endpoints da API via `Fetch API`, exibindo o semáforo visual, filtros dinâmicos, modal de reserva rápida, painel de check-in/check-out e relatos colaborativos.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-16` | Estruturar layout HTML5 + estilização moderna (Tailwind CSS / CSS3) com Semáforo Visual | Verificar acessibilidade, responsividade mobile/desktop, badges de semáforo (`VERDE`/`AMARELO`/`VERMELHO`) e barra de filtros inteligentes. | Dev B | `feat(ui)` | Concluído |
| `TASK-17` | Implementar cliente JS (`Fetch API`) para listagem de espaços, filtros dinâmicos e estados de `loading` | Garantir tratamento visual de carregamento (spinners/skeletons) e tratamento de erros de rede (`try/catch` no frontend). | Dev A | `feat(frontend)` | Concluído |
| `TASK-18` | Implementar modais e fluxos interativos de Reserva Rápida (2–4h), Check-in/Check-out e Relato Crowdsourcing | Validar atualização imediata do semáforo na tela após reservar, fazer check-out ou enviar relato, com feedback via Toast. | Dev A & B | `feat(frontend)` | Concluído |

---

### FASE 5: Testes End-to-End, Auditoria de Code Review e Fechamento Acadêmico — *[CONCLUÍDA]*
**Objetivo:** Validar todos os critérios de aceitação (`CA01` a `CA05`), registrar os Code Reviews completos no `DOCUMENTACAO_IA.md` e organizar as evidências do Kanban em `docs/kanban-prints/`.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-19` | Executar bateria de testes de integração da API e validar Critérios de Aceitação (`SPEC.md`) | Testar cenários de sucesso (`200`, `201`) e de borda/erro (`400` duração inválida, `400` lotado, `404` ID inexistente). | Dupla (Conjunto) | `test(api)` | Concluído |
| `TASK-20` | Finalizar `DOCUMENTACAO_IA.md` com análise crítica de todos os prompts e intervenções de Code Review | Garantir registro detalhado de cada fase, pontos auditados pela dupla e aprendizados de Engenharia de Software assistida por IA. | Dupla (Conjunto) | `docs(ia-review)` | Concluído |
| `TASK-21` | Salvar capturas de tela da evolução do GitHub Projects em `docs/kanban-prints/` | Verificar presença dos prints de início, meio e conclusão do quadro Kanban. | Dupla (Conjunto) | `docs(kanban)` | Guia Pronto |

---

## 3. Roadmap da Parte 2 — Evolução, Autenticação RBAC e Experiência Inteligente

> [!IMPORTANT]
> **Governança Parte 2 (`AGENTS.md`):** Todas as entregas abaixo seguem estritamente as regras de `AGENTS.md` (Spec-First, paridade Prisma ↔ Fallback em Memória, `try/catch` em 100% dos controllers, sanitização anti-XSS e aprovação em `npm test`).

---

### FASE 6 (Parte 2): Governança `AGENTS.md` e Especificação SDD das Melhorias — *[APROVADA & CONCLUÍDA]*
**Objetivo:** Formalizar as regras de governança de IA (`AGENTS.md`) e atualizar os contratos de especificação (`SPEC.md`, `arquitetura.md`, `TASKS.md`) antes de alterar `prisma/schema.prisma` ou código de produção.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-22` | Criar `AGENTS.md` com diretrizes de arquitetura, domínio, anonimização e SDD | Auditar cobertura das 4 camadas, paridade Prisma/Fallback e invariantes `RN01`–`RN04`. | Dupla (Conjunto) | `docs(agents)` | Concluído |
| `TASK-23` | Atualizar `docs/SPEC.md` e `docs/arquitetura.md` com Auth RBAC (`USUARIO`/`ADMIN`), Expiração, CRUD e UX | Verificar MER da entidade `Usuario`, tabela de contas Seed, contratos `/api/auth` e critérios `CA06`–`CA09`. | Dupla (Conjunto) | `docs(spec-p2)` | Concluído |

---

### FASE 7 (Parte 2): Modelagem `Usuario`, Seed de Contas (Usuários/Admins) e Autenticação Nativa — *[CONCLUÍDA]*
**Objetivo:** Evoluir `prisma/schema.prisma` com o model `Usuario` (`USUARIO` | `ADMIN`), sincronizar `prisma/seed.js` + `src/lib/memoria-fallback.js` e implementar autenticação segura com `crypto.scrypt` + Token `HMAC-SHA256` e middlewares RBAC.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-24` | Evoluir `prisma/schema.prisma` com model `Usuario` e migration + sincronizar `memoria-fallback.js` | Validar `@unique` no e-mail, `onDelete: SetNull` em `Reserva`/`Avaliacao` e paridade total no fallback em memória. | Dev A | `feat(prisma)` | Concluído |
| `TASK-25` | Atualizar `prisma/seed.js` com contas iniciais de `ADMIN` e `USUARIO` vinculadas | Garantir senhas com hash `scrypt` real, limpeza idempotente na ordem correta de FKs e credenciais documentadas. | Dev B | `feat(seed)` | Concluído |
| `TASK-26` | Implementar `auth.service.js`, `auth.middleware.js`, `auth.controller.js` e `auth.routes.js` (`/api/auth`) | Auditar `timingSafeEqual`, não exposição de `senhaHash`, bloqueio de auto-promoção a `ADMIN` e status `401`/`403`/`409`. | Dev A & B | `feat(auth)` | Concluído |

---

### FASE 8 (Parte 2): Backend — Expiração Automática, CRUD Completo de Espaços e Ordenação — *[CONCLUÍDA]*
**Objetivo:** Implementar reconciliação automática de reservas vencidas (`RN06`), rotas administrativas `PATCH/DELETE /api/espacos/:id` (`RN07`), proteção de titularidade nas reservas e validação estrita de `corSemaforo` e `ordenarPor`.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-27` | Implementar expiração automática de reservas vencidas (`CONCLUIDA` / `CANCELADA`) em `reserva.service.js` | Garantir liberação imediata de assentos cujo `dataHoraFimPrevista <= agora` e proteção `403` entre usuários distintos. | Dev A | `feat(reservas)` | Concluído |
| `TASK-28` | Implementar `PATCH` e `DELETE /api/espacos/:id` (protegidos por `ADMIN`) + ordenação e validação `corSemaforo` | Validar bloqueio `400` ao reduzir capacidade abaixo das reservas ativas e retorno `400` para filtros/ordenação inválidos. | Dev B | `feat(espacos)` | Concluído |

---

### FASE 9 (Parte 2): Frontend — Login/RBAC, Mapa Visual de Assentos, Recomendação, Favoritos e Modo Escuro — *[CONCLUÍDA]*
**Objetivo:** Evoluir a interface web (`public/`) com modal de Login/Cadastro, controles exclusivos para `ADMIN`, seletor visual interativo de assentos livres/ocupados, card de Recomendação Agora, Favoritos, Auto-Sync (`30s`), Modo Escuro e tempo restante nas reservas.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-29` | Integrar sessão de Login/Cadastro e visibilidade condicional `ADMIN` na UI | Verificar envio automático de `Bearer <token>` em `requisitarApi`, preenchimento automático do usuário logado e `escaparHtml()`. | Dev A | `feat(ui-auth)` | Concluído |
| `TASK-30` | Implementar Mapa Visual de Assentos no modal de reserva, Edição/Exclusão de Espaços e Tempo Restante | Testar bloqueio visual de assentos ocupados, clique rápido nos assentos livres e contador regressivo nas reservas ativas. | Dev B | `feat(ui-assentos)` | Concluído |
| `TASK-31` | Implementar Card "Recomendação Agora", Ordenação, Favoritos, Auto-Sync (`30s`) e Modo Escuro | Garantir persistência de favoritos e tema no `localStorage`, ordenação combinada com filtros e *toggle* limpo de sincronização. | Dev A & B | `feat(ui)` | Concluído |

---

### FASE 10 (Parte 2): Testes Automatizados E2E da Parte 2 e Auditoria Final — *[CONCLUÍDA]*
**Objetivo:** Expandir `src/tests/validacao-criterios.test.js` cobrindo autenticação, RBAC (`401`/`403`), expiração automática, CRUD de espaços e filtros/ordenação, registrando o Code Review completo em `DOCUMENTACAO_IA.md`.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-32` | Expandir suíte `npm test` com cenários E2E da Parte 2 (`CA06` a `CA09`) e finalizar `DOCUMENTACAO_IA.md` | Comprovar 100% de aprovação (`22/22`) dos testes da Parte 1 + Parte 2 no PostgreSQL e no Fallback em Memória. | Dupla (Conjunto) | `test(parte2)` | Concluído |

---

### FASE 11 (Parte 2 — Hardening & Identidade Visual): Auditoria Técnica, Atomicidade ACID, Segurança, A11y, Ícones SVG e CI — *[CONCLUÍDA]*
**Objetivo:** Implementar o plano de 10 melhorias identificadas na auditoria do repositório (transações ACID reais, índice único parcial contra *overbooking*, hardening HTTP/*rate limit*, mascaramento de e-mails, validações numéricas, reconexão automática do PostgreSQL, painel administrativo de usuários, A11y/dark mode, testes isolados e CI), além do refinamento de RBAC no check-out e substituição integral de emojis por ícones SVG e ilustrações personalizadas.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-33` | Implementar `$transaction` ACID real, reconexão automática no `prisma.js` e índice único parcial no PostgreSQL | Validar *rollback* real no PostgreSQL e no fallback em memória + transparência de `modoPersistencia` em `/api/health`. | Dev A | `fix(db)` | Concluído |
| `TASK-34` | Adicionar headers defensivos, *rate limiting* em `/api/auth`, validação de `AUTH_SECRET` e limites de entrada | Testar `429 Too Many Requests`, `400` para `valorConsumoMinimo` inválido e omissão de `detalhes` em `NODE_ENV=production`. | Dev A | `feat(security)` | Concluído |
| `TASK-35` | Reforçar RBAC nas reservas (`ADMIN` só cancela reserva alheia; `403` em check-in/check-out) e mascarar e-mails | Confirmar exclusividade de check-in/check-out/avaliação pelo titular e mascaramento de e-mail para visitantes/terceiros. | Dev B | `fix(privacy)` | Concluído |
| `TASK-36` | Criar Painel Admin de Usuários, A11y, modal de confirmação, avaliação opcional, biblioteca de ícones SVG e ilustrações personalizadas | Validar remoção de `window.confirm()`, exibição de `GET /api/auth/usuarios`, contraste Dark Mode e ausência total de emojis. | Dev B | `feat(ui-a11y)` | Concluído |
| `TASK-37` | Isolar limpeza de testes E2E, corrigir `db:setup`, adicionar `npm run check`, CI (`.github/workflows/ci.yml`) e sincronizar docs | Comprovar 100% de aprovação (`29/29`) da suíte ampliada no PostgreSQL e Fallback sem deixar dados residuais no banco. | Dupla (Conjunto) | `test(ci)` | Concluído |

---

### FASE 12 (Parte 2 — Evolução UX, Privacidade, Moderação & Camada Social Completa): Perfis, Rede Social, Notificações, Feed e Nova Navegação — *[CONCLUÍDA]*
**Objetivo:** Remover a legenda fixa do Semáforo e elevar a opacidade dos badges de lotação, mover busca/filtros para um menu hambúrguer animado na esquerda, restringir reservas ao titular (com visão completa sem censura para `ADMIN`), implementar suspensões/banimentos, criar perfis customizáveis de pessoas e estabelecimentos (placeholders, dicas de tamanho, enquadramento X/Y/zoom e validação de upload), likes/dislikes em avisos, curtidas/seguidores/amigos e Etapa 3 (notificações, feed da rede, badges, presença opt-in e comunicados oficiais).

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-38` | Atualizar `SPEC.md`, `arquitetura.md`, `TASKS.md` e `AGENTS.md` com `RN09`–`RN12` e `CA13`–`CA17` | Garantir documentação Spec-First de perfis, moderação, rede social, Etapa 3, menu hambúrguer e remoção da legenda do Semáforo. | Dupla (Conjunto) | `docs(spec-social)` | Concluído |
| `TASK-39` | Remover card do Semáforo, elevar opacidade dos badges de lotação e migrar filtros para menu hambúrguer animado à esquerda | Validar legibilidade dos badges sobre fotos (claro/escuro), abertura vertical fluida e contador de filtros ativos. | Dev B | `feat(ui-nav)` | Concluído |
| `TASK-40` | Evoluir `schema.prisma`, migration PostgreSQL, `seed.js` e `memoria-fallback.js` (Perfis, Moderação, Social e Etapa 3) | Auditar unicidade de username/reações/seguidores/amizades, paridade Prisma ↔ Fallback e anonimização do Seed. | Dev A | `feat(prisma-social)` | Concluído |
| `TASK-41` | Implementar Backend de Privacidade de Reservas, Moderação (Suspensão/Banimento) e Upload Validado de Imagens | Validar bloqueio `403` para contas suspensas/banidas, `emailUsuario` completo para `ADMIN`, magic bytes e limites de upload. | Dev A | `feat(moderacao)` | Concluído |
| `TASK-42` | Implementar Backend de Perfis, Likes/Dislikes em Avisos, Seguidores, Amigos, Comunicados, Notificações, Feed e Badges | Garantir `try/catch` em 100% dos controllers, proteção contra auto-interação e respeito a `visibilidadePresenca`. | Dev A & B | `feat(social-api)` | Concluído |
| `TASK-43` | Construir UI completa de Perfis (com editor de posição/zoom e placeholders), Comunidade/Feed, Notificações e Painel Admin de Moderação | Auditar `escaparHtml()` contra XSS, estados de carregamento, contraste claro/escuro e ausência total de emojis. | Dev B | `feat(social-ui)` | Concluído |
| `TASK-44` | Expandir `npm test` cobrindo `CA13`–`CA17`, validar `npm run check` e registrar Code Review em `DOCUMENTACAO_IA.md` | Comprovar 100% dos testes aprovados (`36/36`) no PostgreSQL 16 e no Fallback em Memória. | Dupla (Conjunto) | `test(social)` | Concluído |

---

### FASE 13 (Parte 2 — Ecossistema de Lojas, Verificação Admin, Moderação de Estabelecimentos e Código de Regras) — *[CONCLUÍDA]*
**Objetivo:** Permitir cadastro de lojas/estabelecimentos (`DONO`) com e-mail de contato, login/senha e verificação obrigatória por `ADMIN`; habilitar criação, edição e exclusão de locais próprios tanto por donos verificados quanto por admins; estender suspensões e banimentos para estabelecimentos que quebrarem regras; e consolidar no menu hambúrguer a seção de Regras (Usuários & Estabelecimentos), a moderação de estabelecimentos/verificações e o convite *"Ainda não possui conta? Registre-se aqui"* no fluxo de entrada.

| ID do Card | Título do Card (GitHub Projects) | Critérios de Revisão (Code Review) | Responsável Sugerido | Tipo de Commit | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TASK-45` | Atualizar `SPEC.md`, `arquitetura.md`, `TASKS.md` e `AGENTS.md` com `RN13` e `CA18`–`CA19` | Garantir documentação Spec-First de contas `DONO`, verificação administrativa, moderação de estabelecimentos e seção de regras. | Dupla (Conjunto) | `docs(spec-lojas)` | Concluído |
| `TASK-46` | Evoluir `schema.prisma`, migration PostgreSQL, `seed.js` e `memoria-fallback.js` para `DONO`, verificação e `RegistroModeracaoEspaco` | Validar paridade Prisma ↔ Fallback, limpeza idempotente na ordem correta das FKs e contas demo anonimizadas de dono aprovado/pendente. | Dev A | `feat(prisma-lojas)` | Concluído |
| `TASK-47` | Implementar cadastro de lojas, verificação por `ADMIN`, RBAC de dono/admin e moderação de estabelecimentos no backend | Auditar `try/catch` em todos os controllers, bloqueio `403` para dono não verificado ou local suspenso/banido e cancelamento de reservas `ATIVA` ao banir. | Dev A | `feat(lojas-moderacao)` | Concluído |
| `TASK-48` | Evoluir UI do menu hambúrguer (regras, moderação de estabelecimentos, verificações, Meus Estabelecimentos) e modal de entrada/cadastro de lojas | Validar *"Ainda não possui conta? Registre-se aqui"*, cadastro pessoal vs loja, `escaparHtml()`, contraste claro/escuro e zero emojis. | Dev B | `feat(ui-lojas)` | Concluído |
| `TASK-49` | Expandir suíte `npm test` (`CA18`–`CA19`), rodar verificação integral (PostgreSQL + Fallback) e atualizar `README.md` / `DOCUMENTACAO_IA.md` | Comprovar 100% dos testes aprovados (`38/38`) nos dois modos de persistência e commits semânticos organizados. | Dupla (Conjunto) | `test(lojas)` | Concluído |
