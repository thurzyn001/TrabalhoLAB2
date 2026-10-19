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

## 3. Matriz de Auditoria de Code Review para as Próximas Fases

A tabela abaixo guiará a inspeção humana do código gerado pela IA nas Fases 1 a 5:

| Critério de Engenharia | O que o Revisor Humano Deve Auditar | Risco Evitado |
| :--- | :--- | :--- |
| **1. Isolamento de Credenciais** | Verificar se `docker-compose.yml` e Prisma leem credenciais exclusivamente do `.env` e se `.env` consta no `.gitignore`. | Vazamento de senhas do banco no repositório GitHub. |
| **2. Persistência Docker** | Confirmar declaração do volume nomeado `pgdata_waze_estudo` mapeado para `/var/lib/postgresql/data`. | Perda de dados dos espaços e reservas ao reiniciar o container. |
| **3. Integridade Prisma `1:N`** | Validar chaves estrangeiras (`espacoId`) e `onDelete: Cascade` nos models `Reserva` e `AvaliacaoCrowdsourcing`. | Registros órfãos no PostgreSQL ou erro de constraint. |
| **4. Tratamento de Erros HTTP** | Auditar se **todos** os métodos em `src/controllers/` possuem bloco `try/catch` e retornam status semânticos (`200`, `201`, `400`, `404`, `500`). | Queda do processo Node.js por *Unhandled Promise Rejection*. |
| **5. Regras de Negócio no Backend** | Confirmar que a restrição de 2 a 4 horas e os limiares do semáforo (`<60%`, `60-89%`, `>=90%`) são validados no backend, não apenas no HTML. | Bypass de validação via requisições diretas (Postman/cURL). |
| **6. UX e Estados da Fetch API** | Verificar se todas as chamadas `fetch()` no frontend ativam estado `loading`, desabilitam botões durante o envio e exibem erros da API ao usuário. | Duplo clique gerando reservas duplicadas ou falhas silenciosas na tela. |

---

## 4. Log das Próximas Fases (A Preencher Incrementalmente)

- **[Aguardando Aprovação] Fase 1:** Infraestrutura Docker, Setup Node.js e Modelagem Prisma ORM (`schema.prisma` + `seed.js`).
- **[Aguardando Aprovação] Fase 2:** Backend Core — Espaços, Semáforo em Tempo Real, Filtros e Crowdsourcing.
- **[Aguardando Aprovação] Fase 3:** Backend Reservas — Reserva Rápida (2 a 4h), Check-in e Check-out Colaborativo.
- **[Aguardando Aprovação] Fase 4:** Frontend — Interface Web Responsiva e Integração via Fetch API.
- **[Aguardando Aprovação] Fase 5:** Testes End-to-End, Refinamento de Code Review e Evidências do Kanban.
