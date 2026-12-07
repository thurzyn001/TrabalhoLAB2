# Especificação Funcional e Regras de Negócio (`SPEC.md`)

**Projeto:** SpotStudy — Espaços de Estudo e Coworking  
**Disciplina:** Laboratório de Programação — Ciência da Computação  
**Metodologia:** Spec-Driven Development (SDD) com Human-in-the-Loop  
**Status da Especificação:** Parte 2 — Evolução Funcional, Autenticação RBAC e Experiência Inteligente

---

## 1. Visão Geral do Produto

Estudantes universitários e profissionais remotos frequentemente perdem tempo deslocando-se até bibliotecas, cafeterias ou espaços de coworking apenas para descobrir que o local está lotado, barulhento demais ou sem tomadas e Wi-Fi adequados.

O **SpotStudy** é uma plataforma web colaborativa que exibe em **tempo real** o nível de lotação (via Semáforo Visual), as condições de infraestrutura de cada local parceiro, permite a **reserva rápida de assentos individuais ou posições em bancadas** por blocos de 2 a 4 horas e mantém os dados vivos através de **atualização colaborativa (crowdsourcing)** no momento do check-out ou via relatos avulsos.

---

## 2. Personas e Atores do Sistema

1. **Estudante Universitário:**
   - **Necessidade:** Encontrar rapidamente um lugar silencioso, com tomada disponível, Wi-Fi estável e sem exigência de consumo mínimo para estudar entre aulas ou preparar trabalhos.
2. **Profissional Remoto / Freelancer:**
   - **Necessidade:** Localizar cafeterias parceiras ou coworkings com Wi-Fi rápido e ruído moderado para reuniões ou foco, garantindo um assento por um bloco de 2 a 4 horas.
3. **Gestor / Administrador do Espaço Parceiro (Escopo Administrativo/Seed):**
   - **Necessidade:** Cadastrar o espaço (Biblioteca, Cafeteria ou Coworking) informando capacidade total de assentos, infraestrutura e regras de consumo.

---

## 3. Regras de Negócio (RN)

### RN01 — Cálculo de Lotação em Tempo Real e Badges de Status
Cada espaço possui uma `capacidadeTotal` (número inteiro maior que zero representando o total de assentos/posições de bancada disponíveis).
A taxa de ocupação percentual (`taxaOcupacao`, de `0%` a `100%`) determina automaticamente o status visual exibido diretamente no badge de alta opacidade sobre o card do espaço (sem necessidade de card de legenda isolado na interface):

| Indicador Visual | Código de Status | Faixa de Ocupação | Comportamento no Sistema |
| :--- | :--- | :--- | :--- |
| <img src="../public/images/badge-verde.svg" width="12" height="12" alt="Verde" /> **Vagas sobrando** | `VERDE` | `< 60%` | Permite novas reservas normalmente. |
| <img src="../public/images/badge-amarelo.svg" width="12" height="12" alt="Amarelo" /> **Lotando** | `AMARELO` | `60%` a `89%` | Permite novas reservas, exibindo alerta visual de alta procura. |
| <img src="../public/images/badge-vermelho.svg" width="12" height="12" alt="Vermelho" /> **Lotado** | `VERMELHO` | `>= 90%` | Alerta crítico de lotação. Bloqueia novas reservas caso `assentosDisponiveis == 0` (`100%`). |

**Composição da Ocupação:**
1. **Ocupação por Reservas Ativas (`assentosOcupados`):** Quantidade de reservas associadas ao espaço cujo status atual seja `ATIVA` (reservada aguardando chegada) ou `EM_ANDAMENTO` (check-in realizado).
2. **Taxa Base de Ocupação:**
   $$\text{TaxaBase} = \min\left(100, \text{round}\left(\frac{\text{assentosOcupados}}{\text{capacidadeTotal}} \times 100\right)\right)$$
3. **Calibração por Crowdsourcing Recente (Últimas 2 horas):**
   - Como nem todos os frequentadores de uma biblioteca ou cafeteria fazem reserva prévia pelo sistema, os relatos de crowdsourcing enviados nas **últimas 2 horas** calibram a percepção de lotação e o nível de ruído em tempo real:
   - Pesos equivalentes de percepção: `VAZIO = 20%`, `MODERADO = 65%`, `LOTADO = 95%`.
   - Se existirem avaliações nas últimas 2 horas, calcula-se a média dessas percepções (`MediaCrowd`). A taxa efetiva exibida no painel será o maior valor entre a ocupação física garantida pelas reservas (`TaxaBase`) e a média ponderada (`0.6 * TaxaBase + 0.4 * MediaCrowd`), garantindo que o local nunca mostre "vazio" se todas as bancadas reserváveis estiverem ocupadas, mas reflita picos de lotação presencial reportados pela comunidade.
   - O **Nível de Silêncio Atual** exibido no card do espaço prioriza a moda/último relato de crowdsourcing das últimas 2 horas; na ausência de relatos recentes, exibe o `nivelSilencioPadrao` cadastrado para o espaço.

---

### RN02 — Filtros Inteligentes por Necessidade de Estudo/Trabalho
A listagem de espaços deve suportar filtragem combinada (operador lógico `AND` entre os filtros ativos) pelos seguintes critérios:
- `temTomadas` (`true` / `false`): Filtra locais que possuem tomadas acessíveis nas bancadas/mesas.
- `wifiRapido` (`true` / `false`): Filtra locais com conexão Wi-Fi homologada para chamadas de vídeo e downloads pesados.
- `nivelSilencio` (`SILENCIOSO` | `MODERADO` | `MOVIMENTADO`): Filtra pelo perfil acústico do ambiente.
- `consumoMinimo` (`true` / `false`): Permite ao estudante filtrar especificamente locais gratuitos (`consumoMinimo = false`) ou locais comerciais que exigem consumação (`consumoMinimo = true`).
- `tipo` (`BIBLIOTECA` | `CAFETERIA` | `COWORKING`): Filtro opcional por categoria de estabelecimento.
- `corSemaforo` (`VERDE` | `AMARELO` | `VERMELHO`): Filtra diretamente pelo status atual do semáforo em tempo real (valores inválidos devem ser rejeitados com `400 Bad Request`).
- `ordenarPor` (`PADRAO` | `MENOR_LOTACAO` | `MAIS_VAGAS` | `NOME`): Ordena a listagem priorizando locais com menor taxa de ocupação, maior número absoluto de assentos livres ou ordem alfabética (valores inválidos devem retornar `400 Bad Request`).

---

### RN03 — Reserva Rápida de Assento/Bancada (Blocos de 2 a 4 Horas)
1. **Unidade de Reserva:** O usuário reserva **1 assento individual ou posição em bancada coletiva** (identificado por código/descrição, ex: `Bancada Central - Assento 03`), e não uma sala inteira.
2. **Duração Permitida:** A reserva deve ter duração estrita de **2, 3 ou 4 horas** (`duracaoHoras IN [2, 3, 4]`). Qualquer valor fora desse intervalo deve ser rejeitado pela API com erro HTTP `400 Bad Request`.
3. **Validação de Disponibilidade (Overbooking Zero):**
   - Antes de confirmar a reserva, o backend verifica se `assentosOcupados < capacidadeTotal`.
   - Caso o espaço já esteja com `100%` dos assentos reservados/ocupados (`assentosDisponiveis == 0`), a reserva é bloqueada com retorno HTTP `400 Bad Request` (ou `409 Conflict`) e mensagem clara ao usuário.
   - Um mesmo `identificadorAssento` não pode ter duas reservas simultâneas (`ATIVA` ou `EM_ANDAMENTO`) no mesmo espaço.
4. **Ciclo de Vida da Reserva (Máquina de Estados):**
   - `ATIVA`: Estado inicial assim que o usuário clica em *"Garantir meu lugar"*. O assento já é contabilizado como ocupado.
   - `EM_ANDAMENTO`: Estado após o usuário realizar o **Check-in** ao chegar no espaço.
   - `CONCLUIDA`: Estado final após o usuário realizar o **Check-out**, liberando imediatamente o assento (`assentosOcupados - 1`).
   - `CANCELADA`: Estado final caso o usuário desista da reserva antes de utilizá-la, também liberando imediatamente a vaga.

---

### RN04 — Atualização Colaborativa (Crowdsourcing) e Check-out
1. **Gatilho no Check-out:** Ao realizar o check-out de uma reserva, o usuário é incentivado a informar o estado atual do espaço (nível real de barulho e percepção de lotação), podendo fazê-lo na mesma operação ou via modal imediato de feedback rápido.
2. **Relato Rápido Avulso:** Qualquer estudante presente no local (mesmo sem reserva ativa) pode enviar um relato rápido de crowdsourcing informando:
   - `nivelBarulhoReportado`: `SILENCIOSO`, `MODERADO` ou `MOVIMENTADO`.
   - `percepcaoLotacao`: `VAZIO`, `MODERADO` ou `LOTADO`.
   - `tomadasDisponiveis`: `true` ou `false` (se ainda há tomadas livres no momento).
   - `comentario` (opcional, máx. 280 caracteres): Observação rápida (ex: *"Ar-condicionado forte, tragam casaco"* ou *"Grupo fazendo reunião na mesa 2"*).
3. **Impacto Imediato:** Assim que um relato ou check-out é registrado, a listagem principal e os indicadores do espaço refletem os novos dados imediatamente.

---

### RN05 — Autenticação por Login/Senha e Controle de Acesso Baseado em Papel (`USUARIO`, `DONO` e `ADMIN`) — *[Parte 2]*
1. **Perfis de Acesso (`PapelUsuario`):**
   - `USUARIO` (Estudante / Profissional): Pode criar conta própria, autenticar-se, realizar reservas rápidas vinculadas à sua conta, enviar relatos colaborativos com identidade preenchida automaticamente e gerenciar suas próprias reservas.
   - `DONO` (Dono / Gestor de Loja ou Estabelecimento): Pode se cadastrar diretamente no registro público informando e-mail de login, e-mail de contato público da loja, senha e dados iniciais do estabelecimento. Sua conta inicia em estado `PENDENTE` até ser **verificada/aprovada por um `ADMIN`**. Após verificação, pode criar, editar e excluir **os próprios estabelecimentos** (`donoId === usuario.id`) e publicar comunicados oficiais neles.
   - `ADMIN` (Administrador da Plataforma): Possui todas as permissões de `USUARIO` e detém gestão global sobre qualquer espaço parceiro (criar, editar, excluir, suspender, banir e reativar), verificação de contas `DONO`, visualização de todas as reservas sem censura e moderação de contas.
2. **Segurança de Senhas e Sessão:**
   - Senhas nunca são armazenadas ou trafegadas em texto puro após o recebimento: utiliza-se derivação criptográfica com *salt* aleatório (`crypto.scrypt` nativo do Node.js + comparação em tempo constante `timingSafeEqual`).
   - A autenticação bem-sucedida emite um **Token Bearer assinado (`HMAC-SHA256`)** com expiração configurável via `.env`.
   - O auto-cadastro (`POST /api/auth/registro`) aceita apenas conta pessoal (`USUARIO`, padrão) ou conta de loja (`DONO`, iniciando com `statusVerificacao = 'PENDENTE'`), bloqueando qualquer tentativa de auto-promoção para `ADMIN` via payload.
3. **Autenticação Obrigatória, Privacidade Estrita e Proteção de Propriedade nas Reservas:**
   - A criação e as mutações de reservas (`POST /api/reservas`, `PATCH /api/reservas/:id/checkin`, `checkout` e `cancelar`) exigem sessão autenticada válida (`401 Unauthorized` para usuários deslogados).
   - **Privacidade Estrita na Listagem (`GET /api/reservas`):**
     - Visitantes deslogados não visualizam reservas individuais de terceiros (`reservas: []`, `requerLogin: true`).
     - Usuários comuns (`USUARIO`) visualizam **exclusivamente as próprias reservas** (`usuarioId === usuarioAutenticado.id`).
     - Administradores (`ADMIN`) visualizam **todas as reservas da plataforma** com **`emailUsuario` completo sem censura** (com filtro opcional *"Apenas Minhas"*), preservando a exclusividade de check-in/check-out/avaliação pelo titular (`ADMIN` pode apenas **cancelar** reservas de terceiros, recebendo `403 Forbidden` em check-in/check-out alheios).
   - **Privacidade no Detalhe do Espaço (`GET /api/espacos/:id`):** para visitantes e usuários comuns, os assentos ocupados expõem apenas `identificadorAssento` (para bloqueio no mapa visual de assentos), sem revelar nomes ou e-mails de terceiros; `ADMIN` recebe a visão completa sem censura.
4. **Seed Obrigatório de Contas:**
   - O script `prisma/seed.js` (e o motor de contingência em memória) deve provisionar contas prontas de demonstração tanto de `ADMIN` quanto de `USUARIO`.

---

### RN06 — Expiração Automática de Reservas Vencidas e Indicador de Tempo Restante — *[Parte 2]*
1. **Liberação Automática de Vagas Expiradas:**
   - Toda reserva possui `dataHoraFimPrevista` calculada a partir do bloco escolhido (`2`, `3` ou `4` horas).
   - Antes do cálculo de ocupação dos espaços e da listagem/criação de reservas, o sistema reconcilia automaticamente reservas cujo `dataHoraFimPrevista <= agora`:
     - Reservas `EM_ANDAMENTO` vencidas são automaticamente encerradas como `CONCLUIDA` (`dataHoraCheckOut = dataHoraFimPrevista`), liberando o assento imediatamente.
     - Reservas `ATIVA` vencidas sem check-in são automaticamente marcadas como `CANCELADA`, evitando bloqueio indevido de bancadas (*no-show*).
2. **Transparência de Tempo Restante:**
   - As reservas ativas exibem o tempo restante até `dataHoraFimPrevista` na interface, destacando visualmente quando restarem menos de `30 minutos`.

---

### RN07 — Gestão Completa de Espaços (`CRUD`) por Donos Verificados e Admins + Seletor Visual de Assentos — *[Parte 2]*
1. **Criação, Edição e Exclusão de Espaços (`ADMIN` e `DONO` Verificado):**
   - Administradores podem criar, atualizar ou remover qualquer espaço da plataforma (`POST`, `PATCH` e `DELETE /api/espacos/:id`).
   - Donos de estabelecimento (`DONO`) com `statusVerificacao === 'APROVADO'` e conta `ATIVA` podem criar novos locais vinculados à própria conta (`donoId`) e editar ou excluir **exclusivamente os próprios locais** (recebendo `403 Forbidden` em locais de terceiros ou enquanto estiverem com verificação `PENDENTE`/`REJEITADO`).
   - **Regra de Integridade na Redução de Capacidade:** Não é permitido reduzir `capacidadeTotal` para um valor menor que a quantidade de reservas ativas (`ATIVA` ou `EM_ANDAMENTO`) naquele instante (`400 Bad Request`).
2. **Mapa / Seletor Visual de Assentos no Modal de Reserva:**
   - Ao abrir o modal de Reserva Rápida de um espaço, a interface gera e exibe um mapa visual de assentos compatível com a `capacidadeTotal` do local, marcando em vermelho bloqueado os assentos já ocupados (`reservasAtivas`) e em verde selecionável as posições livres, preenchendo o `identificadorAssento` com um clique.

---

### RN08 — Recomendação Inteligente, Menu Hambúrguer de Busca/Filtros e Live Sync — *[Parte 2]*
1. **Recomendação Automática Inteligente:**
   - Com base nos espaços filtrados na tela, o painel destaca automaticamente a melhor opção disponível no momento (priorizando `assentosDisponiveis > 0`, menor `taxaOcupacao`, presença de tomadas e Wi-Fi rápido).
2. **Menu Hambúrguer Animado à Esquerda (Barra de Pesquisa + Opções de Filtro):**
   - A barra de pesquisa e os filtros de infraestrutura, acústica, status de lotação, ordenação e espaços seguidos ficam organizados em um menu hambúrguer à esquerda da barra superior que desliza verticalmente para baixo com animação suave, exibindo badge com o total de filtros ativos.
3. **Sincronização Automática (*Live Sync*):**
   - A interface oferece um seletor de **Auto-Sync em Tempo Real** (atualização periódica automática a cada `30s`) para manter a ocupação viva sem recarregar a página.

---

### RN09 — Moderação Administrativa: Suspensões Temporárias e Banimentos — *[Parte 2 / Social]*
1. **Estados de Conta (`StatusConta`):** toda conta possui estado `ATIVA`, `SUSPENSA` (com data limite `suspensoAte`) ou `BANIDA`, acompanhado de `motivoPunicao`, `punidoPorId` e `punidoEm`, além de histórico auditável em `RegistroModeracao`.
2. **Efeitos da Suspensão (`SUSPENSA`):**
   - Enquanto `suspensoAte > agora`, o usuário fica impedido de realizar ações de escrita (reservas, avisos, reações, curtidas, seguidores, amizades ou edição de perfil), recebendo `403 Forbidden` com o motivo e a data/hora de término.
   - Assim que `suspensoAte <= agora`, a conta é reconciliada automaticamente para `ATIVA`.
3. **Efeitos do Banimento (`BANIDA`):**
   - Bloqueia imediatamente novos logins (`POST /api/auth/login`) e invalida qualquer token previamente emitido (`403 Forbidden` no middleware de autenticação, exibindo o motivo do banimento).
4. **Salvaguardas Administrativas:** um `ADMIN` não pode suspender ou banir a si mesmo nem desativar o último administrador ativo da plataforma (`400 Bad Request`). Administradores também podem remover avisos abusivos (`DELETE /api/avaliacoes/:id`).

---

### RN10 — Perfis Customizáveis de Pessoas e Estabelecimentos (Placeholders, Posição e Validações) — *[Parte 2 / Social]*
1. **Perfil de Pessoa (`Usuario`):** possui `@username` único, nome de exibição, descrição/bio (máx. 240 caracteres), tags de estudo, avatar customizável (`avatarUrl`, `avatarPosX`, `avatarPosY`, `avatarZoom`), banner customizável (`bannerUrl`, `bannerPosX`, `bannerPosY`, `bannerZoom`) e preferência de privacidade de presença (`visibilidadePresenca`: `NINGUEM` | `AMIGOS` | `PUBLICO`).
2. **Perfil de Estabelecimento (`Espaco`):** possui foto/logo e banner customizáveis com coordenadas de enquadramento (`avatar*`, `banner*`), descrição, regras do local (`regrasLocal`), mural de comunicados oficiais e contadores sociais (curtidas e seguidores).
3. **Placeholders, Dicas de Tamanho, Ajuste de Posição e Validações de Mídia:**
   - Ausência de foto/banner exibe placeholders vetoriais dedicados (iniciais/silhueta para pessoas; ícone e capa da categoria para estabelecimentos).
   - O editor exibe recomendações explícitas: **Avatar** (`400 × 400 px`, `1:1`, máx. `2 MB`) e **Banner** (`1200 × 360 px`, `10:3`, máx. `4 MB`), além de prévia interativa com arraste e sliders de Posição X/Y (`0%–100%`) e Zoom (`100%–200%`).
   - O backend valida magic bytes reais (`JPEG`, `PNG`, `WebP`), rejeita SVGs/arquivos inválidos e respeita os limites de bytes (`400 Bad Request`).

---

### RN11 — Interações Sociais: Likes/Dislikes em Avisos, Curtidas, Seguidores e Amigos — *[Parte 2 / Social]*
1. **Likes e Dislikes nos Avisos (`CurtidaAvaliacao`):** usuários autenticados podem votar `LIKE` ou `DISLIKE` em qualquer aviso (1 voto único por usuário/aviso, podendo alternar ou remover), com ordenação por mais recentes ou mais úteis.
2. **Curtidas, Seguidores e Favoritos em Perfis de Pessoas e Estabelecimentos:**
   - Perfis de pessoas suportam curtidas (`CurtidaPerfilUsuario`) e seguidores (`SeguidorUsuario`), bloqueando auto-curtida e auto-seguimento (`400 Bad Request`).
   - Perfis de estabelecimentos mantêm **três ações independentes**: **Curtir** (`CurtidaEspaco`, coração + contador público, exige login), **Seguir** (`SeguidorEspaco`, `+`/`✓` + contador público e integração com Feed/Notificações, exige login) e **Favoritar** (estrela pessoal salva localmente no navegador, funcionando tanto deslogado quanto logado sem alterar contadores públicos e com filtro próprio *Meus Favoritos* separado de *Espaços Seguidos*).
3. **Sistema Bilateral de Amigos (`Amizade`):** um usuário envia solicitação (`PENDENTE`), o destinatário pode `ACEITAR` ou `RECUSAR`, e qualquer parte pode cancelar pedido pendente ou desfazer amizade existente. Impede duplicidade bidirecional e auto-amizade (`400`/`409`).

---

### RN12 — Engajamento e Comunidade (Etapa 3): Notificações, Feed, Badges, Presença e Comunicados — *[Parte 2 / Social]*
1. **Central de Notificações (`Notificacao`):** dispara alertas automáticos para solicitações de amizade, amizades aceitas, novos seguidores, curtidas no perfil ou em avisos, comunicados de estabelecimentos seguidos e registros de moderação.
2. **Feed de Atividades da Rede (`GET /api/feed`):** consolida cronologicamente avisos e comunicados oficiais dos estabelecimentos seguidos e relatos publicados por amigos e pessoas seguidas.
3. **Estatísticas e Badges Automáticos:** calcula métricas reais (`horasEstudadas`, `totalAvisos`, `likesRecebidos`, `espacosVisitados`, `totalAmigos`) e concede selos SVG automáticos no perfil.
4. **Presença Opt-in ("Estudando agora"):** exibe check-in ativo no perfil e contador discreto *"X amigos estudando aqui agora"* nos espaços respeitando rigorosamente `visibilidadePresenca` (`NINGUEM` | `AMIGOS` | `PUBLICO`).
5. **Comunicados Oficiais (`ComunicadoEspaco`):** administradores e donos verificados (nos próprios estabelecimentos) podem publicar e fixar avisos oficiais no perfil dos estabelecimentos, notificando seguidores automaticamente.

---

### RN13 — Cadastro de Lojas/Estabelecimentos, Verificação Administrativa, Moderação de Locais e Código de Regras — *[Parte 2 / Ecossistema]*
1. **Cadastro de Loja / Dono de Estabelecimento:**
   - Na tela de entrada (com convite *"Ainda não possui conta? Registre-se aqui"*) e no menu hambúrguer, é possível criar tanto uma **Conta Pessoal (`USUARIO`)** quanto uma **Conta de Loja/Estabelecimento (`DONO`)** informando nome do responsável, e-mail de login, e-mail de contato público da loja, senha e (opcionalmente) os dados do primeiro estabelecimento.
   - Toda conta `DONO` nasce com `statusVerificacao = 'PENDENTE'` e seu estabelecimento inicial (se informado) nasce com `statusModeracao = 'PENDENTE_VERIFICACAO'` (oculto do catálogo público até aprovação). Administradores recebem notificação automática de nova verificação pendente.
2. **Aprovação e Rejeição pelo `ADMIN`:**
   - O `ADMIN` revisa solicitações em `GET /api/admin/verificacoes` e pode **Aprovar** (`POST /api/admin/verificacoes/:usuarioId/aprovar`, ativando a conta `DONO` e liberando seus locais pendentes para `ATIVO`) ou **Rejeitar** (`POST /api/admin/verificacoes/:usuarioId/rejeitar` com motivo obrigatório), notificando o dono automaticamente.
3. **Suspensão e Banimento de Estabelecimentos (`StatusEspaco` & `RegistroModeracaoEspaco`):**
   - Cada estabelecimento possui `statusModeracao`: `PENDENTE_VERIFICACAO`, `ATIVO`, `SUSPENSO` (com prazo `suspensoAte` reconciliado automaticamente ao vencer) ou `BANIDO`, com histórico auditável em `RegistroModeracaoEspaco`.
   - **Estabelecimento `SUSPENSO`:** exibe alerta de suspensão com motivo e prazo, bloqueia novas reservas (`403 Forbidden`) e bloqueia publicação de comunicados/edição pelo dono até o término da suspensão.
   - **Estabelecimento `BANIDO`:** é removido imediatamente do catálogo público, cancela reservas `ATIVA` pendentes (notificando os titulares), bloqueia novas reservas/avaliações (`403 Forbidden`) e impede alterações pelo dono até eventual reativação exclusiva por `ADMIN`.
4. **Menu Hambúrguer Unificado e Seção de Regras:**
   - O menu hambúrguer à esquerda reúne: (a) **Barra de Pesquisa e Filtros**, (b) **Regras da Plataforma** detalhadas separadamente para **Usuários** e **Estabelecimentos/Donos** (incluindo critérios de suspensão e banimento), e (c) atalhos contextuais de **Cadastro de Loja/Conta**, **Meus Estabelecimentos (`DONO`)** e **Verificação & Moderação de Estabelecimentos e Contas (`ADMIN`)**.

---

## 4. Casos de Uso (UC)

### UC01 — Consultar Painel de Espaços e Semáforo em Tempo Real
- **Ator:** Estudante / Profissional.
- **Fluxo Principal:**
  1. O usuário acessa a página inicial da plataforma.
  2. O frontend requisita `GET /api/espacos` exibindo estado visual de carregamento (`loading`).
  3. O backend calcula a ocupação atual, o semáforo (`VERDE`, `AMARELO`, `VERMELHO`), o número de vagas disponíveis e o nível de ruído vigente de cada espaço.
  4. O usuário visualiza os cards dos espaços com seus respectivos badges de semáforo, infraestrutura (ícones de Tomada, Wi-Fi, Silêncio, Consumo Mínimo) e últimos relatos da comunidade.

### UC02 — Filtrar Espaços por Necessidade de Estudo
- **Ator:** Estudante / Profissional.
- **Fluxo Principal:**
  1. O usuário seleciona filtros na barra de busca (ex: marca *"Com Tomadas"*, *"Wi-Fi Rápido"*, *"Silencioso"* e *"Sem Consumo Mínimo"*).
  2. O frontend dispara `GET /api/espacos?temTomadas=true&wifiRapido=true&nivelSilencio=SILENCIOSO&consumoMinimo=false`.
  3. A interface atualiza a grade de espaços exibindo apenas os locais compatíveis ou um estado vazio amigável (*"Nenhum espaço encontrado para esses filtros"*).

### UC03 — Realizar Reserva Rápida de Assento ("Garantir meu lugar")
- **Ator:** Estudante / Profissional.
- **Fluxo Principal:**
  1. Em um espaço com vagas disponíveis, o usuário clica em **"Garantir meu lugar"**.
  2. O usuário preenche seu nome, e-mail/matrícula, escolhe a posição/bancada (ex: `Bancada A - Assento 01`) e seleciona a duração do bloco (`2h`, `3h` ou `4h`).
  3. O sistema valida os campos e envia `POST /api/reservas`.
  4. O assento é reservado com status `ATIVA`, o contador de ocupação do espaço sobe imediatamente e o semáforo visual é recalculado.

### UC04 — Realizar Check-in e Check-out com Crowdsourcing
- **Ator:** Estudante / Profissional.
- **Fluxo Principal:**
  1. Na seção **"Minhas Reservas / Reservas Ativas"**, o usuário localiza sua reserva `ATIVA` e aciona **"Fazer Check-in"** (`PATCH /api/reservas/:id/checkin`), mudando o status para `EM_ANDAMENTO`.
  2. Ao finalizar seus estudos, o usuário aciona **"Fazer Check-out"** (`PATCH /api/reservas/:id/checkout`), podendo incluir na mesma ação sua avaliação de crowdsourcing (barulho e lotação percebida).
  3. A reserva passa para `CONCLUIDA`, a vaga é liberada imediatamente no espaço e o relato de crowdsourcing (se preenchido) é salvo e contabilizado.

### UC05 — Enviar Relato Colaborativo Avulso (Crowdsourcing)
- **Ator:** Estudante / Profissional.
- **Fluxo Principal:**
  1. O usuário clica em **"Reportar Status Agora"** no card de um espaço.
  2. Informa o nível de barulho atual (`SILENCIOSO`, `MODERADO`, `MOVIMENTADO`), a percepção de lotação (`VAZIO`, `MODERADO`, `LOTADO`), disponibilidade de tomadas e um comentário opcional.
  3. O frontend envia `POST /api/espacos/:id/avaliacoes`.
  4. O painel do espaço é atualizado instantaneamente com o novo relato e o semáforo recalculado.

### UC06 — Autenticar-se ou Criar Conta na Plataforma (`USUARIO` / `ADMIN`) — *[Parte 2]*
- **Ator:** Estudante / Profissional ou Administrador.
- **Fluxo Principal:**
  1. O usuário clica em **"Entrar / Cadastrar"** na barra de navegação superior.
  2. No modal de autenticação, insere `email` e `senha` (`POST /api/auth/login`) ou cria uma nova conta de estudante (`POST /api/auth/registro`).
  3. O backend valida as credenciais via hash `scrypt`, retorna o token assinado e os dados públicos do perfil (`id`, `nome`, `email`, `papel`).
  4. A interface salva a sessão, exibe o badge do usuário/papel no topo, habilita controles administrativos caso `papel === 'ADMIN'` e passa a preencher automaticamente a identidade do usuário em novas reservas e relatos.

### UC07 — Administrar Espaços Parceiros (Criar, Editar e Excluir) — *[Parte 2]*
- **Ator:** Administrador (`ADMIN`).
- **Fluxo Principal:**
  1. Autenticado com perfil `ADMIN`, o gestor aciona **"Novo Espaço"**, **"Editar Espaço"** ou **"Excluir Espaço"**.
  2. O frontend envia a requisição autenticada (`Authorization: Bearer <token>`) para `POST /api/espacos`, `PATCH /api/espacos/:id` ou `DELETE /api/espacos/:id`.
  3. O backend valida o papel `ADMIN`, aplica as regras de integridade (como impedir redução de `capacidadeTotal` abaixo das reservas ativas) e atualiza o catálogo em tempo real.

### UC08 — Selecionar Assento Visualmente, Ordenar e Favoritar Espaços — *[Parte 2]*
- **Ator:** Estudante / Profissional.
- **Fluxo Principal:**
  1. O usuário aplica ordenação (*Menor Lotação*, *Mais Vagas* ou *Nome*), consulta o banner **"Recomendação Agora"** ou filtra por **"Meus Favoritos"**.
  2. Ao abrir o modal **"Garantir meu lugar"**, visualiza o mapa de assentos do espaço com posições livres clicáveis e posições ocupadas bloqueadas, escolhendo sua bancada com um clique.

---

## 5. Critérios de Aceitação (Given / When / Then)

### CA01 — Semáforo Visual Preciso
- **Dado** um espaço com `capacidadeTotal = 10` e sem relatos de lotação crítica:
  - **Quando** houver `5` reservas ativas (`50%`), **Então** o status do semáforo retornado pela API deve ser `VERDE` (`Vagas sobrando`).
  - **Quando** uma 6ª reserva for criada (`60%`), **Então** o status do semáforo deve mudar imediatamente para `AMARELO` (`Lotando`).
  - **Quando** a 9ª reserva for criada (`90%`), **Então** o status do semáforo deve mudar imediatamente para `VERMELHO` (`Lotado`).

### CA02 — Restrição de Bloco de Horário (2 a 4 horas)
- **Dado** que um usuário deseja reservar uma posição em bancada,
- **Quando** ele tentar enviar `duracaoHoras = 1` ou `duracaoHoras = 5`,
- **Então** a API deve rejeitar a requisição com status HTTP `400 Bad Request` e mensagem explicativa informando que a reserva deve ser de 2 a 4 horas.

### CA03 — Bloqueio de Lotação Máxima
- **Dado** um espaço onde `assentosOcupados == capacidadeTotal` (`100%` ocupado),
- **Quando** um usuário tentar criar uma nova reserva nesse espaço,
- **Então** a API deve negar a criação com status HTTP `400 Bad Request` (ou `409 Conflict`) informando que não há assentos disponíveis no momento.

### CA04 — Liberação Imediata de Vaga no Check-out
- **Dado** um espaço com `9` de `10` assentos ocupados (`90%` — `VERMELHO`),
- **Quando** um usuário realizar o Check-out (`PATCH /api/reservas/:id/checkout`) de sua reserva ativa sem reportar lotação alta,
- **Então** o número de assentos ocupados deve cair para `8` (`80%`) e o semáforo deve atualizar automaticamente para `AMARELO`.

### CA05 — Resiliência e Feedback Visual no Frontend
- **Dado** que o usuário interage com filtros, criação de reserva ou envio de avaliação no Frontend,
- **Quando** a requisição `fetch()` estiver em andamento ou falhar por erro de validação/rede,
- **Então** a interface deve exibir claramente indicadores de carregamento (`loading` / botões desabilitados durante o envio) e mensagens de feedback visual (sucesso ou erro amigável) sem quebrar a página.

### CA06 — Autenticação Segura e Bloqueio RBAC (`401` / `403`) — *[Parte 2]*
- **Dado** um endpoint administrativo de espaços (`POST`, `PATCH` ou `DELETE /api/espacos`),
  - **Quando** requisitado sem token válido, **Então** a API deve retornar `401 Unauthorized`.
  - **Quando** requisitado com token de perfil `USUARIO` comum, **Então** a API deve retornar `403 Forbidden`.
  - **Quando** requisitado com token de perfil `ADMIN`, **Então** a operação deve ser autorizada (`200` ou `201`).

### CA07 — Expiração Automática de Reservas Vencidas — *[Parte 2]*
- **Dado** uma reserva `ATIVA` ou `EM_ANDAMENTO` cuja `dataHoraFimPrevista` já esteja no passado,
- **Quando** o painel de espaços ou reservas for consultado (ou uma nova reserva for solicitada naquele assento),
- **Então** o sistema deve encerrar automaticamente a reserva vencida (`CONCLUIDA` se havia check-in, ou `CANCELADA` se não houve check-in), liberando o assento imediatamente.

### CA08 — Integridade na Edição e Exclusão de Espaços (`CRUD`) — *[Parte 2]*
- **Dado** um espaço com `3` reservas ativas no momento,
- **Quando** um `ADMIN` tentar editar `capacidadeTotal` para `2` (`PATCH /api/espacos/:id`),
- **Então** a API deve rejeitar com `400 Bad Request` informando que a nova capacidade é inferior ao total de assentos atualmente ocupados.

### CA09 — Validação Estrita de Filtros e Ordenação — *[Parte 2]*
- **Dado** que o cliente envie `?corSemaforo=AZUL` ou `?ordenarPor=ALEATORIO` em `GET /api/espacos`,
- **Então** a API deve rejeitar a consulta com `400 Bad Request` e mensagem clara listando os valores permitidos.

### CA10 — Integridade Transacional e Proteção contra Concorrência (*Overbooking Zero*) — *[Refinamento]*
- **Dado** duas requisições concorrentes de `POST /api/reservas` tentando reservar o mesmo assento simultaneamente no mesmo espaço,
- **Então** apenas uma delas deve ser confirmada (`201 Created`) e a outra deve ser rejeitada (`400 Bad Request` ou `409 Conflict`), preservada por transação ACID e índice único parcial no PostgreSQL.

### CA11 — Privacidade de E-mails e Restrição de Mutação por Papel nas Reservas — *[Refinamento]*
- **Dado** uma consulta de reservas feita por um visitante ou por outro estudante comum,
- **Então** o campo `emailUsuario` de terceiros deve ser retornado mascarado, tentativas de um `USUARIO` comum alterar reserva sem titular (`usuarioId: null`) devem retornar `403 Forbidden`, e um `ADMIN` pode apenas cancelar reservas de terceiros (recebendo `403 Forbidden` em `checkin` ou `checkout` de reservas que não sejam suas).

### CA12 — Validação de Valores Numéricos, Headers de Segurança e *Rate Limiting* — *[Refinamento]*
- **Dado** um `POST` ou `PATCH /api/espacos` com `valorConsumoMinimo` negativo ou inválido (`NaN`), **Então** a API deve retornar `400 Bad Request`.
- **Dado** excesso de tentativas nas rotas `/api/auth/login` ou `/api/auth/registro` a partir do mesmo IP dentro da janela configurada, **Então** a API deve responder `429 Too Many Requests`.

### CA13 — Privacidade Estrita de Reservas e Visão Irrestrita do `ADMIN` — *[Parte 2 / Social]*
- **Dado** um visitante deslogado requisitando `GET /api/reservas`, **Então** nenhuma reserva de terceiros deve ser exposta (`reservas: []`).
- **Dado** um `USUARIO` comum requisitando `GET /api/reservas`, **Então** apenas suas próprias reservas devem ser retornadas.
- **Dado** um `ADMIN` requisitando `GET /api/reservas`, **Então** todas as reservas da plataforma devem ser retornadas com `emailUsuario` completo sem censura.

### CA14 — Suspensões Temporárias e Banimentos por Quebra de Regra — *[Parte 2 / Social]*
- **Dado** um usuário suspenso (`SUSPENSA` com `suspensoAte` futuro), **Quando** tentar criar reserva, aviso ou curtida, **Então** a API deve responder `403 Forbidden` informando o motivo e o prazo da suspensão.
- **Dado** um usuário banido (`BANIDA`), **Quando** tentar fazer login ou usar token antigo, **Então** a API deve bloquear imediatamente com `403 Forbidden`.

### CA15 — Perfis Customizáveis e Validação de Imagens (Avatar/Banner) — *[Parte 2 / Social]*
- **Dado** um usuário autenticado atualizando `@username`, bio, posição X/Y e zoom ou enviando uma imagem válida (`PNG`/`JPEG`/`WebP`), **Então** o perfil deve salvar e retornar os dados atualizados (`200`/`201`).
- **Dado** um upload com formato proibido (ex.: SVG/script) ou acima do limite de tamanho, **Então** a API deve rejeitar com `400 Bad Request`.

### CA16 — Likes/Dislikes em Avisos, Curtidas, Seguidores e Amigos — *[Parte 2 / Social]*
- **Dado** um aviso publicado, **Quando** um usuário votar `LIKE`, alternar para `DISLIKE` e depois remover, **Então** os contadores devem refletir exatamente 1 voto por conta.
- **Dado** dois usuários A e B, **Quando** A enviar pedido de amizade e B aceitar, **Então** ambos devem aparecer na lista de amigos mútuos e A deve receber notificação automática.
- **Dado** um usuário seguindo/curtindo um estabelecimento ou outro perfil, **Então** os contadores e o estado booleano devem persistir no banco e atualizar imediatamente.

### CA17 — Etapa 3: Notificações, Feed da Rede, Comunicados, Badges e Presença Opt-in — *[Parte 2 / Social]*
- **Dado** um `ADMIN` publicando um comunicado oficial em um espaço seguido por um estudante, **Então** o estudante deve receber uma notificação não lida e ver o comunicado no `GET /api/feed`.
- **Dado** um usuário com `visibilidadePresenca = 'AMIGOS'` e reserva `EM_ANDAMENTO`, **Então** seus amigos devem visualizar sua presença ativa no espaço, enquanto não-amigos não devem vê-la.

### CA18 — Cadastro de Dono de Loja, Verificação por Admin e Gestão pelo Proprietário — *[Parte 2 / Ecossistema]*
- **Dado** um novo cadastro via `POST /api/auth/registro` com `tipoConta = 'ESTABELECIMENTO'`, `emailContato` e dados iniciais da loja, **Então** a conta deve ser criada com papel `DONO` e `statusVerificacao = 'PENDENTE'` (`201`), a loja deve iniciar como `PENDENTE_VERIFICACAO` (oculta no catálogo público) e o dono não pode criar/editar locais ativos antes da aprovação (`403`).
- **Dado** que um `ADMIN` aprova a verificação (`POST /api/admin/verificacoes/:usuarioId/aprovar`), **Então** a conta `DONO` passa para `APROVADO`, sua loja fica `ATIVO` no catálogo público e o dono pode editar e excluir o próprio espaço (`200`), continuando bloqueado em espaços de terceiros (`403`).

### CA19 — Suspensão e Banimento de Estabelecimentos por Quebra de Regras — *[Parte 2 / Ecossistema]*
- **Dado** um estabelecimento suspenso por `ADMIN` (`POST /api/admin/espacos/:id/suspender`), **Quando** um estudante tentar reservar um assento nesse local, **Então** a API deve rejeitar com `403 Forbidden` informando o motivo e o prazo da suspensão.
- **Dado** um estabelecimento banido por `ADMIN` (`POST /api/admin/espacos/:id/banir`), **Então** ele deve desaparecer da listagem pública (`GET /api/espacos`), cancelar reservas `ATIVA` pendentes, bloquear novas reservas (`403`) e poder ser reativado por `ADMIN` (`POST /api/admin/espacos/:id/reativar`), registrando o histórico completo em `GET /api/admin/espacos/:id/moderacao`.

---

## 6. Requisitos Não-Funcionais (RNF)

- **RNF01 — Runtime Backend:** Node.js versão LTS (entre `22.x` e `24.x`) com Express e `nodemon` para hot-reload em desenvolvimento.
- **RNF02 — Persistência, Reconexão e Containerização:** Banco de dados PostgreSQL (`15` ou `16`) executando em container Docker (`docker-compose.yml` com volume nomeado) ou serviço local, com fallback resiliente em memória capaz de reconectar automaticamente e transparência de `modoPersistencia` em `/api/health`.
- **RNF03 — ORM, Atomicidade e Integridade Referencial:** Prisma ORM gerenciando o schema, transações ACID reais (`$transaction` interativa), índice único parcial de assentos ativos e chaves estrangeiras (`1:N`) entre `Espaco -> Reserva`, `Espaco -> AvaliacaoCrowdsourcing` e vínculo opcional `Usuario -> Reserva / AvaliacaoCrowdsourcing`.
- **RNF04 — Arquitetura e Tratamento de Erros:** Separação estrita em camadas (`routes`, `middlewares`, `controllers`, `services`), blocos `try/catch` em todos os controllers, códigos HTTP semânticos (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `429`, `500`) e omissão de detalhes internos em `NODE_ENV=production`.
- **RNF05 — Usabilidade, Acessibilidade (A11y) e Responsividade:** Interface web responsiva (Mobile-First e Desktop) consumindo a API via `Fetch API` nativa, com suporte a Modo Escuro de alto contraste, fechamento de modais por `Escape`/backdrop e atributos ARIA semânticos.
- **RNF06 — Segurança Criptográfica Nativa e Proteção HTTP:** Hashing de senhas com `crypto.scrypt` + *salt* aleatório de 16 bytes, comparação `timingSafeEqual`, tokens assinados via `HMAC-SHA256` (`AUTH_SECRET` obrigatório em produção), headers defensivos (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) e *rate limiting* nativo em autenticação.
