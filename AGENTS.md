# Diretrizes e Regras para Agentes de IA (`AGENTS.md`)

**Projeto:** SpotStudy — Espaços de Estudo e Coworking  
**Disciplina:** Laboratório de Programação — Ciência da Computação  
**Etapa Atual:** Parte 2 — Evolução, Refinamento e Novas Funcionalidades  
**Metodologia:** Spec-Driven Development (SDD) + Human-in-the-Loop + Rigorous Code Review  

---

## 1. Propósito deste Arquivo

Este documento define o **contrato obrigatório de engenharia, arquitetura, domínio e qualidade** que qualquer Agente de IA deve seguir ao analisar, refatorar ou implementar melhorias neste repositório durante a **Parte 2** do projeto.

Nenhuma alteração de código pode violar as invariantes de negócio ou os padrões arquiteturais estabelecidos abaixo sem autorização explícita dos desenvolvedores humanos.

---

## 2. Metodologia de Trabalho (SDD & Human-in-the-Loop)

1. **Especificação Antes do Código (*Spec-First*):**
   - Antes de implementar qualquer nova funcionalidade, endpoint ou alteração de regra de negócio, consulte obrigatoriamente [`docs/SPEC.md`](./docs/SPEC.md), [`docs/arquitetura.md`](./docs/arquitetura.md) e [`docs/TASKS.md`](./docs/TASKS.md).
   - Caso uma melhoria da Parte 2 introduza novos requisitos, rotas, campos no banco ou critérios de aceitação, **atualize a documentação de especificação primeiro** (ou proponha o plano à dupla) antes de alterar o código de produção.
2. **Alinhamento Humano (*Human-in-the-Loop*):**
   - Mudanças estruturais (alterações em `prisma/schema.prisma`, quebra de contratos JSON da API REST ou mudança na fórmula do semáforo) exigem validação humana explícita antes da execução definitiva.
   - Em caso de ambiguidade nos requisitos solicitados pelo usuário, pergunte antes de assumir comportamentos não especificados.
3. **Rastreabilidade Obrigatória em [`DOCUMENTACAO_IA.md`](./DOCUMENTACAO_IA.md):**
   - Toda entrega relevante assistida por IA na Parte 2 deve ser registrada em `DOCUMENTACAO_IA.md` contendo: o(s) prompt(s) utilizado(s), os artefatos criados/modificados e os pontos auditados no *Code Review* humano.
4. **Validação Contínua antes de Concluir:**
   - Nenhuma tarefa é considerada pronta sem executar `npm test` e comprovar aprovação integral de toda a suíte automatizada.

---

## 3. Stack Tecnológica e Restrições de Ambiente

| Camada | Tecnologia | Padrão Obrigatório |
| :--- | :--- | :--- |
| **Runtime Backend** | Node.js LTS (`>=22.0.0 <25.0.0`) | Sistema de módulos **CommonJS** (`require` / `module.exports`) no backend |
| **Framework HTTP** | Express.js (`^4.21.x`) | API RESTful JSON (`Content-Type: application/json; charset=utf-8`) |
| **Banco de Dados** | PostgreSQL `16` | Suporte via Docker Compose (`waze_estudo_db`) ou serviço local na porta `5432` |
| **ORM & Migrations** | Prisma ORM (`^6.x`) | `prisma/schema.prisma` com migrations versionadas e `prisma/seed.js` idempotente |
| **Contingência Offline** | Motor em Memória | `src/lib/prisma.js` + `src/lib/memoria-fallback.js` sincronizados com o schema |
| **Frontend** | HTML5 + Tailwind CSS + JS (ES6+) | Arquivos estáticos em `public/`, consumo exclusivo via `Fetch API` nativa |
| **Testes** | Node `assert` + Fetch E2E | Execução via `npm test` (`src/tests/validacao-criterios.test.js`) |

> **Regra de Dependências:** Evite adicionar bibliotecas externas desnecessárias quando recursos nativos do Node.js 22+ (`fetch`, `assert`, `crypto`, `Intl`) ou da stack já instalada resolverem o problema com clareza. Qualquer nova dependência em `package.json` deve ser justificada à dupla.

---

## 4. Arquitetura em Camadas e Responsabilidades (Backend)

O backend segue separação estrita de responsabilidades em **4 camadas**. É **proibido** pular camadas ou misturar responsabilidades:

```text
Requisição HTTP ──► Routes ──► Controllers (try/catch) ──► Services (Domínio) ──► Prisma Singleton ──► PostgreSQL
```

### 4.1. Rotas (`src/routes/*.routes.js`)
- **Permitido:** Declarar endpoints Express (`GET`, `POST`, `PATCH`, `PUT`, `DELETE`) e associá-los aos métodos do Controller correspondente.
- **Proibido:** Acessar `prisma`, executar regras de negócio ou manipular `res.status()` diretamente (exceto middlewares globais em `src/app.js`).

### 4.2. Controladores (`src/controllers/*.controller.js`)
- **Obrigatório:** **100% das funções de controller devem possuir bloco `try / catch`**.
- **Responsabilidade:** Extrair `req.params`, `req.query` e `req.body`, chamar o método correspondente em `src/services/` e devolver o status HTTP semântico:
  - `200 OK` — Consultas, check-in, check-out, cancelamento ou atualizações.
  - `201 Created` — Criação de espaços, reservas ou avaliações colaborativas.
  - `400 Bad Request` — Erro de validação de campos, query params inválidos, duração fora do bloco ou conflito de regra de negócio.
  - `404 Not Found` — Recurso (`espacoId`, `reservaId` ou rota `/api/*`) inexistente.
  - `409 Conflict` — Conflito explícito de estado/concorrência (quando aplicável na especificação).
  - `500 Internal Server Error` — Falha interna não prevista (registrada via `console.error`, sem vazar stack trace sensível em produção).
- **Envelope Padrão de Erro:** Usar sempre o helper `tratarErroController(res, erro, contextoPadrao)`:
  ```json
  {
    "erro": true,
    "mensagem": "Mensagem clara e em português para o usuário.",
    "detalhes": "Opcional apenas em erros 500 para diagnóstico."
  }
  ```

### 4.3. Serviços de Domínio (`src/services/*.service.js`)
- **Responsabilidade:** Concentrar toda a lógica de negócio, cálculos em tempo real, sanitização/normalização de entradas e validações de integridade.
- **Erros de Domínio:** Lançar falhas esperadas usando `criarErroDominio(mensagem, statusCode)` (ex.: `400`, `404`, `409`).
- **Atomicidade Transacional:** Qualquer operação que realize múltiplas mutações interdependentes no banco (ex.: `realizarCheckOut` com `avaliacao` colaborativa opcional) **deve** utilizar `prisma.$transaction([...])`.

### 4.4. Camada de Dados e Resiliência (`src/lib/prisma.js` e `src/lib/memoria-fallback.js`)
- **Singleton Obrigatório:** Nunca instancie `new PrismaClient()` nos services ou controllers; importe sempre `src/lib/prisma.js`.
- **Regra de Ouro da Paridade Prisma ↔ Fallback em Memória:**
  - Sempre que adicionar novos campos, relacionamentos, filtros `where` ou métodos Prisma em `prisma/schema.prisma`, você **deve**:
    1. Gerar/aplicar a migration correspondente (`npx prisma migrate dev --name <descricao>`);
    2. Atualizar `prisma/seed.js` mantendo a limpeza idempotente na ordem correta das chaves estrangeiras (`notificacao` $\rightarrow$ `registroModeracaoEspaco` $\rightarrow$ `registroModeracao` $\rightarrow$ `comunicadoEspaco` $\rightarrow$ `curtidaAvaliacao` $\rightarrow$ `curtidaPerfilUsuario` $\rightarrow$ `curtidaEspaco` $\rightarrow$ `seguidorUsuario` $\rightarrow$ `seguidorEspaco` $\rightarrow$ `amizade` $\rightarrow$ `avaliacaoCrowdsourcing` $\rightarrow$ `reserva` $\rightarrow$ `espaco` $\rightarrow$ `usuario`);
    3. Atualizar `src/lib/memoria-fallback.js` e `src/lib/prisma.js` para suportar as mesmas operações e manter o funcionamento offline e dos testes determinísticos.

---

## 5. Invariantes de Negócio Inegociáveis

Salvo alteração explícita aprovada pela dupla em `docs/SPEC.md`, toda evolução da Parte 2 deve preservar estas regras:

1. **RN01 — Status de Lotação em Tempo Real (`classificarSemaforo` & `calcularStatusTempoReal`):**
   - <img src="./public/images/badge-verde.svg" width="12" height="12" alt="Verde" /> **`VERDE` ("Vagas sobrando"):** `taxaOcupacao < 60%`
   - <img src="./public/images/badge-amarelo.svg" width="12" height="12" alt="Amarelo" /> **`AMARELO` ("Lotando"):** `60% <= taxaOcupacao <= 89%`
   - <img src="./public/images/badge-vermelho.svg" width="12" height="12" alt="Vermelho" /> **`VERMELHO` ("Lotado"):** `taxaOcupacao >= 90%`
   - Exibidos diretamente em badges de alta opacidade e alto contraste nos cards dos espaços (o card separado de legenda do semáforo foi removido da interface).
   - A ocupação efetiva combina a ocupação física de reservas ativas (`ATIVA` ou `EM_ANDAMENTO`) com a média dos relatos de crowdsourcing das **últimas 2 horas** (`VAZIO = 20`, `MODERADO = 65`, `LOTADO = 95`), respeitando a fórmula híbrida:
     $$\text{taxaOcupacao} = \min\left(100, \max\left(\text{TaxaBase}, \text{round}(0.6 \times \text{TaxaBase} + 0.4 \times \text{MediaCrowd})\right)\right)$$
2. **RN02 — Filtros Inteligentes Combinados (`AND`):**
   - Query params booleanos (`temTomadas`, `wifiRapido`, `consumoMinimo`) e Enums (`nivelSilencio`, `tipo`, `corSemaforo`) devem ser validados estritamente — valores inválidos retornam `400 Bad Request` (nunca falha silenciosa).
3. **RN03 — Reserva Rápida de Assento/Bancada e Overbooking Zero:**
   - Duração permitida estrita em blocos inteiros de **2, 3 ou 4 horas** (`duracaoHoras IN [2, 3, 4]`).
   - Proibido permitir reservas quando `assentosDisponiveis <= 0` (`100%` ocupado).
   - Proibido permitir duas reservas simultâneas (`ATIVA` ou `EM_ANDAMENTO`) para o mesmo `identificadorAssento` (comparação *case-insensitive* com `trim().toLowerCase()`) no mesmo espaço.
   - Respeitar a máquina de estados: `ATIVA` $\rightarrow$ `EM_ANDAMENTO` $\rightarrow$ `CONCLUIDA` (ou `ATIVA` / `EM_ANDAMENTO` $\rightarrow$ `CANCELADA` conforme regras do service).
4. **RN04 — Crowdsourcing e Atualização Instantânea:**
   - Mutações em reservas e relatos colaborativos devem retornar o estado recalculado do espaço (`espacoAtualizado`) para atualização imediata da interface sem *round-trips* desnecessários.

---

## 6. Regras de Frontend, UX e Segurança (`public/`)

1. **Cliente HTTP Único (`requisitarApi`):**
   - Todas as chamadas à API em `public/js/app.js` devem utilizar a função centralizada `requisitarApi()`, garantindo `Content-Type: application/json`, parse seguro do corpo e tratamento de erros HTTP/rede com `try / catch`.
2. **Estados Assíncronos e Prevenção de *Race Conditions* (`CA05`):**
   - Listagens devem exibir indicadores claros de carregamento (*skeletons* / *spinners*).
   - Botões que disparam mutações (`POST`, `PATCH`, `DELETE`) devem usar `definirBotaoCarregando(botao, true, ...)` no início e restaurar no `finally`, impedindo cliques duplicados.
   - Toda ação do usuário deve gerar feedback visual via `exibirToast(mensagem, 'sucesso' | 'erro' | 'info')`.
3. **Proteção Obrigatória contra XSS (*Cross-Site Scripting*):**
   - **Todo dado dinâmico** oriundo da API ou de inputs do usuário interpolado em *template literals* (`innerHTML`) **deve obrigatoriamente passar por `escaparHtml()`**.
4. **Responsividade e Acessibilidade:**
   - Preservar design *Mobile-First* responsivo (Tailwind CSS + `public/css/styles.css`), contraste legível nos badges do semáforo (ícone + cor + rótulo textual) e atributos semânticos em formulários e modais.

---

## 7. Segurança, Privacidade, Banco de Dados e Versionamento

1. **Proteção de Credenciais:**
   - **Jamais** adicione senhas, tokens ou strings de conexão reais diretamente no código-fonte ou no Git.
   - O arquivo `.env` deve permanecer listado no `.gitignore`. Sempre que criar uma nova variável de ambiente, adicione seu modelo seguro em `.env.example`.
2. **Proibição Estrita de Nomes Reais de Pessoas, Lugares e Instituições (Anonimização Total):**
   - É **terminantemente proibido** utilizar nomes reais de pessoas (desenvolvedores, alunos, professores, clientes ou caminhos locais como `C:\Users\<nome>\...`), bem como nomes reais de cidades, ruas, praças, empresas, hubs ou instituições de ensino em qualquer arquivo do repositório (código, `seed.js`, fallback em memória, testes, placeholders HTML ou documentação Markdown).
   - Utilize **exclusivamente identificadores genéricos e fictícios**:
     - **Pessoas / Contas:** `Administrador Principal`, `Gestor de Espaços`, `Estudante Demo 01`, `Profissional Remoto 01`, `Estudante Anônimo`.
     - **E-mails:** domínios reservados/fictícios como `@spotstudy.local` ou `@exemplo.local`.
     - **Locais e Endereços:** `Biblioteca Central Acadêmica`, `Café & Código Estação`, `Hub Criativo Coworking`, `Av. das Universidades, 100 - Setor Acadêmico`, `Rua dos Ipês, 210 - Setor Central`.
     - **Links em Markdown:** usar caminhos relativos ao repositório (`./src/...`, `./docs/...`), nunca caminhos absolutos contendo nomes de usuário do sistema operacional.
   - **Exceção Autorizada pela Dupla:** É permitido exibir os créditos oficiais dos criadores (Arthur Furtado e Camile Brugnago) e links de repositório/licença exclusivamente no rodapé da aplicação (`public/index.html`) e no arquivo `LICENSE`. Dados de seed, testes, espaços e contas demo devem permanecer 100% fictícios e anonimizados.
3. **Infraestrutura Docker & PostgreSQL:**
   - Manter `docker-compose.yml` funcional com imagem `postgres:16-alpine`, variáveis interpoladas do `.env`, `healthcheck` (`pg_isready`) e volume nomeado `pgdata_waze_estudo`.

---

## 8. Padrões de Código, Testes e Git

### 8.1. Convenções de Nomenclatura e Idioma
- **Idioma:** Todo o código de domínio, endpoints (`/api/espacos`, `/api/reservas`), chaves JSON, mensagens de validação, comentários e documentação devem ser escritos em **Português (PT-BR)** com grafia correta.
- **Estilo:**
  - Variáveis e funções: `camelCase` (ex.: `calcularStatusTempoReal`, `assentosDisponiveis`).
  - Models Prisma: `PascalCase` singular (`Espaco`, `Reserva`, `AvaliacaoCrowdsourcing`) mapeados com `@@map(...)` no plural/snake_case.
  - Enums e constantes fixas: `UPPER_SNAKE_CASE` (`EM_ANDAMENTO`, `DURACOES_PERMITIDAS_HORAS`).

### 8.2. Testes Automatizados (`src/tests/`)
- Toda nova feature ou correção implementada na Parte 2 **deve incluir testes automatizados** cobrindo:
  1. O caminho feliz (*happy path* — status `200`/`201` e efeito esperado no domínio);
  2. Casos de borda e validação de erro (`400`/`404`/`409`).
- Os testes não devem depender de serviços externos pagos ou internet para passar.

### 8.3. Padrão de Commits Semânticos (*Conventional Commits*)
Formato obrigatório: `<tipo>(<escopo>): <descrição curta no imperativo em português>`
- `feat(<escopo>):` nova funcionalidade (ex.: `feat(reservas): adiciona expiração automática de reservas não iniciadas`)
- `fix(<escopo>):` correção de bug identificado em testes ou *Code Review*
- `refactor(<escopo>):` melhoria interna de código mantendo comportamento externo
- `test(<escopo>):` criação ou ampliação de testes automatizados
- `docs(<escopo>):` atualização de documentação (`AGENTS.md`, `SPEC.md`, `DOCUMENTACAO_IA.md`, `README.md`)
- `chore(<escopo>):` ajustes de scripts, configuração, lint ou infraestrutura

---

## 9. Comandos Rápidos de Referência

```bash
# Iniciar servidor em desenvolvimento com hot-reload (Nodemon)
npm run dev

# Iniciar servidor em modo padrão
npm start

# Executar suíte completa de testes automatizados (Domínio + API E2E)
npm test

# Subir container PostgreSQL 16 via Docker Compose (quando utilizar Docker)
docker compose up -d

# Executar migrações do Prisma e popular dados iniciais (Seed idempotente)
npm run db:setup

# Reexecutar apenas o Seed inicial
npm run prisma:seed
```
