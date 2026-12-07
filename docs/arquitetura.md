# Documento de Arquitetura de Software (`arquitetura.md`)

**Projeto:** SpotStudy — Espaços de Estudo e Coworking  
**Disciplina:** Laboratório de Programação — Ciência da Computação  
**Padrão Arquitetural:** API RESTful em Camadas (Layered Architecture) + SPA/Client-Side Rendering via Fetch API  

---

## 1. Visão Geral da Arquitetura e Stack Tecnológica

O sistema adota uma arquitetura cliente-servidor desacoplada, onde o **Frontend** consome uma **API RESTful Node.js/Express** estruturada em camadas de responsabilidade única, persistindo os dados em um banco relacional **PostgreSQL** containerizado via **Docker** e mapeado pelo **Prisma ORM**.

### Stack Oficial e Restrições de Versão
| Camada | Tecnologia | Versão Alvo | Papel no Sistema |
| :--- | :--- | :--- | :--- |
| **Runtime** | Node.js | `22.x` a `24.x` (LTS) | Ambiente de execução JavaScript no servidor |
| **Framework Web** | Express.js | `^4.21.x` | Roteamento HTTP, middlewares JSON e arquivos estáticos |
| **Dev Tooling** | Nodemon | `^3.1.x` | Hot-reload automático do servidor em desenvolvimento |
| **ORM** | Prisma (`prisma` / `@prisma/client`) | `^5.x` / `^6.x` | Modelagem de dados, migrations (`prisma migrate`) e queries tipadas |
| **Banco de Dados** | PostgreSQL | `15-alpine` ou `16-alpine` | SGBD relacional para persistência transacional |
| **Infraestrutura** | Docker & Docker Compose | Compose v2 | Provisionamento isolado do banco com volume nomeado |
| **Frontend** | HTML5 + Tailwind CSS + JS (ES6+) | Nativo | Interface responsiva consumindo a API via `fetch()` |

---

## 2. Diagrama de Arquitetura em Camadas

```mermaid
flowchart LR
    subgraph Cliente["Frontend (Browser)"]
        UI["Interface Web Responsiva\n(HTML5 + Tailwind CSS)"]
        Fetch["Cliente HTTP\n(Fetch API + Estados Loading/Erro)"]
        UI --> Fetch
    end

    subgraph Servidor["Backend Node.js (Express)"]
        Routes["Camada de Rotas\n(src/routes/*.routes.js)"]
        Middlewares["Middlewares RBAC / Auth\n(src/middlewares/auth.middleware.js)"]
        Controllers["Camada de Controllers\n(src/controllers/*.controller.js)\nValidação HTTP + try/catch"]
        Services["Camada de Services\n(src/services/*.service.js)\nDomínio, Auth, Semáforo e Expiração"]
        Prisma["Prisma Client + Fallback\n(src/lib/prisma.js)"]

        Fetch <-->|"JSON / HTTP + Bearer Token\n(200, 201, 400, 401, 403, 404, 409, 500)"| Routes
        Routes --> Middlewares
        Middlewares --> Controllers
        Controllers --> Services
        Services --> Prisma
    end

    subgraph Infra["Docker Container"]
        DB[("PostgreSQL 16\nVolume: pgdata_waze_estudo")]
        Prisma <-->|"TCP :5432"| DB
    end
```

### Responsabilidade de Cada Camada no Backend
1. **`src/routes/` (Rotas):** Define os endpoints da API REST (`/api/espacos`, `/api/reservas`, etc.) e direciona cada verbo HTTP (`GET`, `POST`, `PATCH`) ao método correspondente do Controller.
2. **`src/controllers/` (Controladores):** Recebe `req` e `res`, extrai parâmetros (`req.params`, `req.query`, `req.body`), invoca a camada de `Service` dentro de blocos obrigatórios `try/catch` e retorna respostas JSON padronizadas com o código HTTP semântico (`200`, `201`, `400`, `404`, `409`, `500`).
3. **`src/services/` (Serviços / Domínio):** Concentra toda a lógica de negócio: cálculo do semáforo de lotação (`VERDE`, `AMARELO`, `VERMELHO`), validação dos blocos de 2 a 4 horas, prevenção de overbooking e agregação dos relatos de crowdsourcing.
4. **`src/lib/prisma.js` (Acesso a Dados):** Instância singleton do `PrismaClient` responsável pela comunicação com o PostgreSQL.

---

## 3. Modelagem do Banco de Dados (MER e Dicionário de Dados)

O modelo relacional conta com **4 entidades principais** conectadas por relacionamentos **`1:N` (Um-para-Muitos)**: um `Espaco` possui múltiplas `Reservas` e `AvaliacoesCrowdsourcing`, e um `Usuario` autenticado (`USUARIO` ou `ADMIN`) pode possuir múltiplas `Reservas` e `AvaliacoesCrowdsourcing`.

### Diagrama Entidade-Relacionamento (MER)

```mermaid
erDiagram
    USUARIO ||--o{ RESERVA : "realiza (1:N opcional)"
    USUARIO ||--o{ AVALIACAO_CROWDSOURCING : "envia (1:N opcional)"
    ESPACO ||--o{ RESERVA : "possui (1:N)"
    ESPACO ||--o{ AVALIACAO_CROWDSOURCING : "recebe (1:N)"

    USUARIO {
        int id PK
        string nome
        string email UK
        string senhaHash "scrypt + salt (16B)"
        enum papel "USUARIO | ADMIN"
        datetime criadoEm
        datetime atualizadoEm
    }

    ESPACO {
        int id PK
        string nome
        enum tipo "BIBLIOTECA | CAFETERIA | COWORKING"
        string endereco
        string descricao
        int capacidadeTotal
        boolean temTomadas
        boolean wifiRapido
        enum nivelSilencioPadrao "SILENCIOSO | MODERADO | MOVIMENTADO"
        boolean consumoMinimo
        float valorConsumoMinimo
        string horarioFuncionamento
        datetime criadoEm
        datetime atualizadoEm
    }

    RESERVA {
        int id PK
        int espacoId FK
        int usuarioId FK "nullable"
        string nomeUsuario
        string emailUsuario
        string identificadorAssento
        int duracaoHoras "2, 3 ou 4 horas"
        enum status "ATIVA | EM_ANDAMENTO | CONCLUIDA | CANCELADA"
        datetime dataHoraInicio
        datetime dataHoraFimPrevista
        datetime dataHoraCheckIn
        datetime dataHoraCheckOut
        datetime criadoEm
    }

    AVALIACAO_CROWDSOURCING {
        int id PK
        int espacoId FK
        int usuarioId FK "nullable"
        string autor
        enum nivelBarulhoReportado "SILENCIOSO | MODERADO | MOVIMENTADO"
        enum percepcaoLotacao "VAZIO | MODERADO | LOTADO"
        boolean tomadasDisponiveis
        string comentario
        datetime criadoEm
    }
```

### Enums do Domínio
- **`PapelUsuario`** *(Parte 2)*: `USUARIO`, `ADMIN`
- **`TipoEspaco`**: `BIBLIOTECA`, `CAFETERIA`, `COWORKING`
- **`NivelSilencio`**: `SILENCIOSO`, `MODERADO`, `MOVIMENTADO`
- **`StatusReserva`**: `ATIVA`, `EM_ANDAMENTO`, `CONCLUIDA`, `CANCELADA`
- **`PercepcaoLotacao`**: `VAZIO`, `MODERADO`, `LOTADO`

### Regras de Integridade Referencial e Seed de Usuários
- `Reserva.espacoId` referencia `Espaco.id` com política `onDelete: Cascade`.
- `AvaliacaoCrowdsourcing.espacoId` referencia `Espaco.id` com política `onDelete: Cascade`.
- `Reserva.usuarioId` e `AvaliacaoCrowdsourcing.usuarioId` referenciam `Usuario.id` com política `onDelete: SetNull` (preservando histórico e compatibilidade retroativa com testes sem autenticação).
- Índices de busca no Prisma: `@@index([espacoId, status])` em `Reserva`, `@@index([espacoId, criadoEm])` em `AvaliacaoCrowdsourcing`, `@unique` em `Usuario.email` e índice único parcial no PostgreSQL (`idx_reservas_assento_ativo_unico`) impedindo duplicidade concorrente de `(espacoId, LOWER(TRIM(identificadorAssento)))` enquanto `status IN ('ATIVA', 'EM_ANDAMENTO')`.
- **Contas Pré-Populadas pelo `prisma/seed.js` (e Fallback em Memória):**

| Nome | E-mail | Senha Inicial (Seed) | Papel |
| :--- | :--- | :--- | :--- |
| Administrador Principal | `admin@spotstudy.local` | `Admin@123` | `ADMIN` |
| Gestor de Espaços | `gestor@spotstudy.local` | `Admin@123` | `ADMIN` |
| Estudante Demo 01 | `estudante01@spotstudy.local` | `Aluno@123` | `USUARIO` |
| Estudante Demo 02 | `estudante02@spotstudy.local` | `Aluno@123` | `USUARIO` |
| Profissional Remoto 01 | `remoto01@spotstudy.local` | `Aluno@123` | `USUARIO` |

---

## 4. Infraestrutura Docker e Variáveis de Ambiente

### Especificação do Container PostgreSQL (`docker-compose.yml`)
- **Imagem:** `postgres:16-alpine`
- **Container Name:** `waze_estudo_db`
- **Porta Mapeada:** `${DB_PORT:-5432}:5432`
- **Persistência:** Volume nomeado `pgdata_waze_estudo:/var/lib/postgresql/data` (garante que os dados não sejam perdidos ao reiniciar o container).
- **Healthcheck:** `pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}` para garantir prontidão antes das migrações do Prisma.

### Variáveis de Ambiente Necessárias (`.env.example`)
- `PORT=3000`
- `POSTGRES_USER=postgres`
- `POSTGRES_PASSWORD=postgres`
- `POSTGRES_DB=waze_espacos_db`
- `DB_PORT=5432`
- `DATABASE_URL="postgresql://postgres:postgres@localhost:5432/waze_espacos_db?schema=public"` *(Em produção na Vercel, conexão direta do PostgreSQL na nuvem para migrations e runtime)*
- `DATABASE_URL_POOLED=""` *(Opcional — URL pooled PgBouncer em produção na Vercel, ex.: Prisma Postgres / Neon; usada automaticamente no runtime quando presente)*
- `BLOB_READ_WRITE_TOKEN=""` *(Opcional — Token do Vercel Blob para persistência de uploads de avatares e banners na nuvem; ausente localmente, mantendo escrita em `public/uploads/`)*
- `AUTH_SECRET="spotstudy_waze_dev_secret_2026"` *(Parte 2 — Chave HMAC-SHA256 obrigatória com ≥ 32 caracteres em `NODE_ENV=production`)*
- `AUTH_EXPIRACAO_HORAS=24` *(Parte 2 — Tempo de validade do token de sessão)*
- `CORS_ORIGIN=""` *(Opcional — Lista de origens permitidas separadas por vírgula; vazio permite todas em dev)*
- `AUTH_RATE_LIMIT_MAX=30` *(Opcional — Limite de tentativas por IP a cada 15 minutos nas rotas `/api/auth/login` e `/registro`)*

### Arquitetura de Deploy na Vercel (Serverless + CDN + Storage)
- **Frontend Estático (`public/`):** Servido diretamente pela CDN global da Vercel (`outputDirectory: "public"` em `vercel.json`).
- **API REST Express (`api/index.js`):** Entrypoint serverless exportando `src/app.js`, atendendo todas as rotas `/api/*` via rewrite em `vercel.json` com inclusão explícita de `prisma/generated/client/**` (`binaryTargets = ["native", "rhel-openssl-3.0.x"]`).
- **Build & Migrations (`scripts/vercel-build.js`):** Gera o Prisma Client e, quando uma `DATABASE_URL` remota (não-localhost) está configurada, aplica automaticamente `prisma migrate deploy` e popula o seed inicial de forma não destrutiva apenas se o banco estiver vazio (`usuarios === 0`).
- **Conexão PostgreSQL Remota (`src/lib/prisma.js`):** Prioriza `DATABASE_URL_POOLED` (ou `POSTGRES_PRISMA_URL`) sobre `DATABASE_URL` no runtime, identifica dinamicamente host/porta remotos sem depender de `127.0.0.1` e preserva a contingência automática em memória caso o banco esteja indisponível.
- **Uploads na Nuvem (`src/services/upload.service.js`):** Quando `BLOB_READ_WRITE_TOKEN` está configurado, persiste avatares e banners validados por magic bytes no **Vercel Blob** (`@vercel/blob`) e remove blobs antigos ao substituir imagens; em ambiente local sem token, preserva o armazenamento em `public/uploads/`.

---

## 5. Contratos da API RESTful

Todas as respostas da API utilizam `Content-Type: application/json; charset=utf-8`.

### Padrão de Envelope de Erro
Em caso de falha de validação (`400`), recurso inexistente (`404`), conflito (`409`) ou erro interno (`500`), os controllers retornam:
```json
{
  "erro": true,
  "mensagem": "Descrição clara e amigável do erro ocorrido.",
  "detalhes": "Informação adicional opcional para depuração."
}
```

---

### 5.1. Recurso: Espaços de Estudo (`/api/espacos`)

#### `GET /api/espacos`
Lista todos os espaços cadastrados com cálculo em tempo real do **Semáforo Visual**, assentos disponíveis e nível de ruído atual. Suporta filtros via *Query Parameters*.

- **Query Parameters (Opcionais):**
  - `temTomadas`: `"true"` | `"false"`
  - `wifiRapido`: `"true"` | `"false"`
  - `nivelSilencio`: `"SILENCIOSO"` | `"MODERADO"` | `"MOVIMENTADO"`
  - `consumoMinimo`: `"true"` | `"false"`
  - `tipo`: `"BIBLIOTECA"` | `"CAFETERIA"` | `"COWORKING"`
  - `corSemaforo`: `"VERDE"` | `"AMARELO"` | `"VERMELHO"` *(validação estrita — retorna `400` se inválido)*
  - `ordenarPor`: `"PADRAO"` | `"MENOR_LOTACAO"` | `"MAIS_VAGAS"` | `"NOME"` *(Parte 2 — retorna `400` se inválido)*
  - `busca`: texto livre por nome, endereço ou descrição.

- **Resposta de Sucesso (`200 OK`):**
```json
[
  {
    "id": 1,
    "nome": "Biblioteca Central Acadêmica",
    "tipo": "BIBLIOTECA",
    "endereco": "Av. das Universidades, 100 - Setor Acadêmico",
    "descricao": "Amplo acervo com cabines individuais e bancadas coletivas.",
    "capacidadeTotal": 20,
    "temTomadas": true,
    "wifiRapido": true,
    "nivelSilencioPadrao": "SILENCIOSO",
    "consumoMinimo": false,
    "valorConsumoMinimo": null,
    "horarioFuncionamento": "08:00 às 22:00",
    "statusTempoReal": {
      "assentosOcupados": 6,
      "assentosDisponiveis": 14,
      "taxaOcupacao": 30,
      "semaforo": {
        "cor": "VERDE",
        "rotulo": "Vagas sobrando",
        "icone": "status-verde"
      },
      "nivelSilencioAtual": "SILENCIOSO",
      "tomadasDisponiveisAgora": true,
      "ultimoRelatoEm": "2026-10-19T15:40:00.000Z"
    }
  }
]
```

#### `GET /api/espacos/:id`
Retorna os detalhes completos de um espaço específico, incluindo suas reservas ativas (assentos ocupados no momento) e os últimos 10 relatos de crowdsourcing.
- **Códigos HTTP:** `200 OK` | `400 Bad Request` (ID inválido) | `404 Not Found` (Espaço não encontrado) | `500 Internal Server Error`.

#### `POST /api/espacos` *(Protegido — `ADMIN` ou `DONO` Verificado)*
Cadastra um novo espaço parceiro na plataforma. Exige cabeçalho `Authorization: Bearer <token>` de usuário `ADMIN` ou `DONO` com `statusVerificacao === 'APROVADO'` e conta `ATIVA`.
- **Request Body (`application/json`):**
```json
{
  "nome": "Café & Código Estação",
  "tipo": "CAFETERIA",
  "endereco": "Rua dos Ipês, 210 - Setor Central",
  "emailContato": "contato@cafecodigo.spotstudy.local",
  "descricao": "Cafeteria especializada com bancada para notebooks nos fundos.",
  "capacidadeTotal": 12,
  "temTomadas": true,
  "wifiRapido": true,
  "nivelSilencioPadrao": "MODERADO",
  "consumoMinimo": true,
  "valorConsumoMinimo": 15.0,
  "horarioFuncionamento": "09:00 às 20:00"
}
```
- **Códigos HTTP:** `201 Created` | `400 Bad Request` | `401 Unauthorized` | `403 Forbidden` | `500 Internal Server Error`.

#### `PATCH /api/espacos/:id` *(Parte 2 — Protegido `ADMIN` ou `DONO` Proprietário Verificado)*
Atualiza parcialmente os dados, e-mail de contato, infraestrutura, mídia ou `capacidadeTotal` de um espaço existente.
- **Regra de Domínio:** Rejeita com `400 Bad Request` se a nova `capacidadeTotal` for menor que o total de reservas ativas (`ATIVA` ou `EM_ANDAMENTO`) no momento, e com `403 Forbidden` se um `DONO` tentar alterar espaço de terceiro ou suspenso/banido.
- **Códigos HTTP:** `200 OK` | `400 Bad Request` | `401 Unauthorized` | `403 Forbidden` | `404 Not Found` | `500 Internal Server Error`.

#### `DELETE /api/espacos/:id` *(Parte 2 — Protegido `ADMIN` ou `DONO` Proprietário Verificado)*
Remove um espaço parceiro (e seus vínculos em cascata) da plataforma.
- **Códigos HTTP:** `200 OK` | `400 Bad Request` | `401 Unauthorized` | `403 Forbidden` | `404 Not Found` | `500 Internal Server Error`.

---

### 5.2. Recurso: Reservas Rápidas de Assento (`/api/reservas`)

#### `GET /api/reservas`
Lista as reservas registradas, permitindo filtrar por `status` (`ATIVA`, `EM_ANDAMENTO`, `CONCLUIDA`, `CANCELADA`), `espacoId` ou `emailUsuario`.
- **Códigos HTTP:** `200 OK` | `500 Internal Server Error`.

#### `POST /api/reservas`
Cria uma nova reserva rápida de assento individual ou posição em bancada por bloco de **2 a 4 horas**.
- **Request Body (`application/json`):**
```json
{
  "espacoId": 1,
  "nomeUsuario": "Estudante Demo 01",
  "emailUsuario": "estudante01@spotstudy.local",
  "identificadorAssento": "Bancada A - Assento 04",
  "duracaoHoras": 3
}
```
- **Validações Obrigatórias no Service:**
  1. `duracaoHoras` deve ser número inteiro igual a `2`, `3` ou `4`. Caso contrário -> `400 Bad Request`.
  2. O espaço (`espacoId`) deve existir. Caso contrário -> `404 Not Found`.
  3. O espaço deve possuir `assentosDisponiveis > 0`. Caso contrário -> `400 Bad Request` (Lotação máxima atingida).
  4. O `identificadorAssento` não pode estar vinculado a outra reserva `ATIVA` ou `EM_ANDAMENTO` no mesmo espaço -> `400 Bad Request` (Assento já ocupado).
- **Resposta de Sucesso (`201 Created`):** Retorna o objeto da reserva criada com `dataHoraInicio`, `dataHoraFimPrevista` calculada e `status: "ATIVA"`.

#### `PATCH /api/reservas/:id/checkin`
Registra a chegada do estudante/profissional no assento reservado.
- **Transição de Estado:** `ATIVA` -> `EM_ANDAMENTO`, gravando `dataHoraCheckIn = now()`.
- **Códigos HTTP:** `200 OK` | `400 Bad Request` (se a reserva não estiver `ATIVA`) | `404 Not Found` | `500 Internal Server Error`.

#### `PATCH /api/reservas/:id/checkout`
Finaliza o uso do assento, liberando a vaga imediatamente no espaço e registrando opcionalmente a avaliação colaborativa (crowdsourcing) do usuário sobre o ambiente ao sair.
- **Request Body Opcional (`application/json`):**
```json
{
  "avaliacao": {
    "nivelBarulhoReportado": "SILENCIOSO",
    "percepcaoLotacao": "MODERADO",
    "tomadasDisponiveis": true,
    "comentario": "Ótimo para focar hoje, tomadas da bancada A funcionando 100%."
  }
}
```
- **Transição de Estado:** `ATIVA` ou `EM_ANDAMENTO` -> `CONCLUIDA`, gravando `dataHoraCheckOut = now()`. Se o objeto `avaliacao` for enviado, cria simultaneamente um registro em `AvaliacaoCrowdsourcing` em transação (`prisma.$transaction`).
- **Códigos HTTP:** `200 OK` | `400 Bad Request` | `404 Not Found` | `500 Internal Server Error`.

#### `PATCH /api/reservas/:id/cancelar`
Cancela uma reserva `ATIVA` antes da utilização, liberando a vaga imediatamente.
- **Códigos HTTP:** `200 OK` | `400 Bad Request` | `404 Not Found` | `500 Internal Server Error`.

---

### 5.3. Recurso: Crowdsourcing / Relatos em Tempo Real (`/api/espacos/:id/avaliacoes`)

#### `GET /api/espacos/:id/avaliacoes`
Lista o histórico recente de relatos colaborativos de um espaço (ordenado por `criadoEm DESC`).
- **Códigos HTTP:** `200 OK` | `404 Not Found` | `500 Internal Server Error`.

#### `POST /api/espacos/:id/avaliacoes`
Registra um novo relato colaborativo avulso sobre o nível de barulho e percepção de lotação do espaço, atualizando o semáforo em tempo real.
- **Request Body (`application/json`):**
```json
{
  "autor": "Estudante Colaborador 01",
  "nivelBarulhoReportado": "MODERADO",
  "percepcaoLotacao": "LOTADO",
  "tomadasDisponiveis": false,
  "comentario": "Muitos alunos estudando para semana de provas, restam poucas cadeiras."
}
```
- **Códigos HTTP:** `201 Created` | `400 Bad Request` | `404 Not Found` | `500 Internal Server Error`.

---

### 5.4. Recurso: Autenticação e Gestão de Usuários (`/api/auth`) — *[Parte 2]*

#### `POST /api/auth/login`
Autentica um usuário (`USUARIO` ou `ADMIN`) com e-mail e senha, retornando token Bearer assinado (`HMAC-SHA256`) e perfil público (sem `senhaHash`).
- **Request Body (`application/json`):**
```json
{
  "email": "admin@spotstudy.local",
  "senha": "Admin@123"
}
```
- **Resposta de Sucesso (`200 OK`):**
```json
{
  "mensagem": "Login realizado com sucesso!",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "usuario": {
    "id": 1,
    "nome": "Administrador Principal",
    "email": "admin@spotstudy.local",
    "papel": "ADMIN"
  }
}
```
- **Códigos HTTP:** `200 OK` | `400 Bad Request` | `401 Unauthorized` | `429 Too Many Requests` | `500 Internal Server Error`.

#### `POST /api/auth/registro`
Registra uma nova conta pessoal (`USUARIO`, padrão) ou de dono de loja/estabelecimento (`tipoConta: "ESTABELECIMENTO"` -> papel `DONO` com `statusVerificacao: "PENDENTE"`, `emailContato` e cadastro opcional da primeira loja em `PENDENTE_VERIFICACAO`). Bloqueia sempre auto-promoção para `ADMIN`.
- **Request Body (`application/json`):**
```json
{
  "tipoConta": "USUARIO",
  "nome": "Estudante Novo 01",
  "email": "estudante.novo@spotstudy.local",
  "senha": "Aluno@123"
}
```
- **Códigos HTTP:** `201 Created` | `400 Bad Request` (e-mail inválido ou senha `< 6` caracteres) | `409 Conflict` (e-mail já cadastrado) | `429 Too Many Requests` | `500 Internal Server Error`.

#### `GET /api/auth/me`
Valida o token `Authorization: Bearer <token>` atual e retorna o perfil autenticado.
- **Códigos HTTP:** `200 OK` | `401 Unauthorized` | `500 Internal Server Error`.

#### `GET /api/auth/usuarios` *(Exclusivo `ADMIN`)*
Lista os usuários cadastrados na plataforma (omitindo `senhaHash`), exibindo **e-mails completos sem censura**, status da conta (`ATIVA`, `SUSPENSA`, `BANIDA`), `suspensoAte`, `motivoPunicao` e contagem de reservas/avisos.
- **Códigos HTTP:** `200 OK` | `401 Unauthorized` | `403 Forbidden` | `500 Internal Server Error`.

---

### 5.5. Recursos Sociais, Perfis, Uploads, Moderação e Etapa 3 — *[Parte 2 / Social]*

- **Uploads Validados (`/api/uploads`):**
  - `POST /api/uploads/imagem` *(Autenticado)* — valida formato por magic bytes (`JPEG`, `PNG`, `WebP`) e tamanho máximo (`2 MB` avatar, `4 MB` banner), grava no **Vercel Blob** quando `BLOB_READ_WRITE_TOKEN` está configurado ou em `public/uploads/` localmente com UUID aleatório e retorna `{ url }`.
- **Perfis de Pessoas (`/api/perfis`):**
  - `GET /api/perfis` — busca perfis por nome ou `@username` com contadores sociais e status de amizade/seguidor;
  - `GET /api/perfis/meu` & `PATCH /api/perfis/meu` *(Autenticado)* — consulta/atualiza `nome`, `username`, `bio`, `tagsEstudo`, `avatarUrl`/`avatarPosX`/`avatarPosY`/`avatarZoom`, `bannerUrl`/`bannerPosX`/`bannerPosY`/`bannerZoom` e `visibilidadePresenca`;
  - `GET /api/perfis/:identificador` — exibe perfil completo por `id` ou `username`, badges automáticos, presença opt-in, espaços seguidos e avisos publicados;
  - `POST /api/perfis/:id/curtir` & `POST /api/perfis/:id/seguir` *(Autenticado)* — toggle de curtida e seguimento em perfis de pessoas.
- **Perfis de Estabelecimentos, Comunicados & Reações em Avisos:**
  - `POST /api/espacos/:id/curtir` & `POST /api/espacos/:id/seguir` *(Autenticado)* — curtir e seguir estabelecimentos com persistência em banco;
  - `GET /api/espacos/:id/comunicados`, `POST /api/espacos/:id/comunicados` *(ADMIN)* e `DELETE /api/comunicados/:id` *(ADMIN)*;
  - `PUT /api/avaliacoes/:id/reacao` *(Autenticado)* — `{ tipo: "LIKE" | "DISLIKE" | "REMOVER" }`;
  - `DELETE /api/avaliacoes/:id` *(Autor ou `ADMIN`)* — remove aviso colaborativo.
- **Amigos (`/api/amizades`):**
  - `GET /api/amizades`, `POST /api/amizades/solicitar`, `PATCH /api/amizades/:id/responder` (`ACEITAR` | `RECUSAR`) e `DELETE /api/amizades/:id`.
- **Etapa 3 — Notificações e Feed (`/api/notificacoes` e `/api/feed`):**
  - `GET /api/notificacoes`, `PATCH /api/notificacoes/:id/lida`, `PATCH /api/notificacoes/ler-todas`;
  - `GET /api/feed` *(Autenticado)* — linha do tempo unificada com avisos e comunicados de estabelecimentos seguidos e atividades de amigos/pessoas seguidas.
- **Moderação Administrativa e Verificações (`/api/admin/*` — Exclusivo `ADMIN`):**
  - Contas: `POST /api/admin/usuarios/:id/suspender`, `POST /api/admin/usuarios/:id/banir`, `POST /api/admin/usuarios/:id/reativar` e `GET /api/admin/usuarios/:id/moderacao`;
  - Verificação de Donos de Loja: `GET /api/admin/verificacoes`, `POST /api/admin/verificacoes/:usuarioId/aprovar` e `POST /api/admin/verificacoes/:usuarioId/rejeitar`;
  - Moderação de Estabelecimentos: `GET /api/admin/espacos`, `POST /api/admin/espacos/:id/suspender`, `POST /api/admin/espacos/:id/banir`, `POST /api/admin/espacos/:id/reativar` e `GET /api/admin/espacos/:id/moderacao`.

---

## 6. Arquitetura do Frontend e Experiência de Usuário (UX)

O Frontend será servido estaticamente pelo Express (`public/`) ou executado de forma integrada, utilizando **HTML5 Semântico**, **Tailwind CSS** e **JavaScript Modular (ES6+)** consumindo a API via `Fetch API`.

### Componentes Visuais Principais
1. **Header com Menu Hambúrguer à Esquerda, Notificações & Sessão:**
   - Botão hambúrguer no canto esquerdo abrindo com animação vertical suave a **barra de pesquisa + opções de filtro** (com badge contador de filtros ativos);
   - Logotipo vetorial customizado (`logo-spotstudy.svg`), botão **Comunidade & Feed**, sino de **Notificações** (com badge de não lidas), switch **Sol ↔ Lua** em GPU, chave **Auto-Sync (`30s`)** e chip clicável do perfil logado (abrindo **Meu Perfil**).
2. **Resumo de Métricas (4 Cards) & Banner "Recomendação Agora":**
   - Os 4 cards de métricas ocupam toda a largura do topo (legenda separada do semáforo removida), seguidos pelo banner de recomendação adaptável aos modos claro e escuro.
3. **Grid de Cards de Espaços com Badges de Alta Opacidade:**
   - Badges **"Vagas sobrando"**, **"Lotando"** e **"Lotado"** renderizados com fundo quase sólido (`94%–96%` de opacidade) de alto contraste sobre as capas ilustradas ou customizadas, além de curtida/seguir, indicador *"X amigos estudando aqui agora"* e abertura do perfil completo do estabelecimento.
4. **Modais de Perfil (Pessoa & Estabelecimento) com Editor de Posição/Zoom:**
   - Placeholders vetoriais dedicados, dicas explícitas de tamanho (`400×400 px` avatar, `1200×360 px` banner), prévia interativa com arraste e sliders X/Y/Zoom e validações de formato/tamanho.
5. **Painel de Reservas Privadas & Moderação Administrativa:**
   - Visitantes veem convite de login; `USUARIO` vê apenas as próprias reservas; `ADMIN` vê todas com e-mail completo sem censura e gerencia suspensões/banimentos no modal de usuários.
