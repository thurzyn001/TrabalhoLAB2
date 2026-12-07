const assert = require('assert');
const app = require('../app');
const prisma = require('../lib/prisma');
const { obterSegredoAuth } = require('../lib/seguranca');
const { criarRateLimiter } = require('../middlewares/seguranca.middleware');
const {
  classificarSemaforo,
  calcularStatusTempoReal,
} = require('../services/espaco.service');

console.log('==================================================================');
console.log('[TEST] INICIANDO SUÍTE DE VALIDAÇÃO DOS CRITÉRIOS DE ACEITAÇÃO (SPEC.md)');
console.log('==================================================================\n');

let testesPassaram = 0;
let totalTestes = 0;

async function executarTeste(nome, fn) {
  totalTestes += 1;
  try {
    await fn();
    testesPassaram += 1;
    console.log(`[PASS] ${nome}`);
  } catch (erro) {
    console.error(`[FAIL] ${nome}`);
    console.error('   Detalhe:', erro.message);
    process.exitCode = 1;
  }
}

async function main() {
  // --------------------------------------------------------------------------
  // 1. TESTES DETERMINÍSTICOS DE DOMÍNIO (CA01 e RN01 - Semáforo Visual)
  // --------------------------------------------------------------------------

  await executarTeste('CA01.1 — Ocupação < 60% deve retornar Semáforo VERDE (Vagas sobrando)', () => {
    const s0 = classificarSemaforo(0);
    const s50 = classificarSemaforo(50);
    const s59 = classificarSemaforo(59);

    assert.strictEqual(s0.cor, 'VERDE');
    assert.strictEqual(s50.cor, 'VERDE');
    assert.strictEqual(s59.cor, 'VERDE');
    assert.strictEqual(s50.rotulo, 'Vagas sobrando');
  });

  await executarTeste('CA01.2 — Ocupação entre 60% e 89% deve retornar Semáforo AMARELO (Lotando)', () => {
    const s60 = classificarSemaforo(60);
    const s75 = classificarSemaforo(75);
    const s89 = classificarSemaforo(89);

    assert.strictEqual(s60.cor, 'AMARELO');
    assert.strictEqual(s75.cor, 'AMARELO');
    assert.strictEqual(s89.cor, 'AMARELO');
    assert.strictEqual(s75.rotulo, 'Lotando');
  });

  await executarTeste('CA01.3 — Ocupação >= 90% deve retornar Semáforo VERMELHO (Lotado)', () => {
    const s90 = classificarSemaforo(90);
    const s100 = classificarSemaforo(100);

    assert.strictEqual(s90.cor, 'VERMELHO');
    assert.strictEqual(s100.cor, 'VERMELHO');
    assert.strictEqual(s90.rotulo, 'Lotado');
  });

  await executarTeste('CA01.4 — Cálculo em tempo real com 5/10 reservas (50%) -> 6/10 (60%) -> 9/10 (90%)', () => {
    const criarEspacoMock = (qtdReservasAtivas) => ({
      id: 1,
      capacidadeTotal: 10,
      temTomadas: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      reservas: Array.from({ length: qtdReservasAtivas }, (_, i) => ({
        id: i + 1,
        status: 'ATIVA',
      })),
      avaliacoes: [],
    });

    const status5 = calcularStatusTempoReal(criarEspacoMock(5));
    assert.strictEqual(status5.taxaOcupacao, 50);
    assert.strictEqual(status5.assentosDisponiveis, 5);
    assert.strictEqual(status5.semaforo.cor, 'VERDE');

    const status6 = calcularStatusTempoReal(criarEspacoMock(6));
    assert.strictEqual(status6.taxaOcupacao, 60);
    assert.strictEqual(status6.assentosDisponiveis, 4);
    assert.strictEqual(status6.semaforo.cor, 'AMARELO');

    const status9 = calcularStatusTempoReal(criarEspacoMock(9));
    assert.strictEqual(status9.taxaOcupacao, 90);
    assert.strictEqual(status9.assentosDisponiveis, 1);
    assert.strictEqual(status9.semaforo.cor, 'VERMELHO');
  });

  // --------------------------------------------------------------------------
  // 2. TESTES END-TO-END DA API RESTFUL (PARTE 1 + PARTE 2)
  // --------------------------------------------------------------------------

  const servidorTeste = app.listen(0);
  const porta = servidorTeste.address().port;
  const baseUrl = `http://localhost:${porta}`;

  // Rastreamento de registros temporários para limpeza automática no finally (isolamento de banco)
  const avaliacoesTemporariasIds = [];
  const reservasTemporariasIds = [];
  const espacosTemporariosIds = [];
  const usuariosTemporariosIds = [];

  try {
    await executarTeste('API 01 — GET /api/health retorna 200 OK', async () => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.status, 'OK');
    });

    await executarTeste('API 02 — GET /api/espacos lista espaços com Semáforo (VERDE, AMARELO, VERMELHO)', async () => {
      const res = await fetch(`${baseUrl}/api/espacos`);
      assert.strictEqual(res.status, 200);
      const espacos = await res.json();
      assert.ok(espacos.length >= 5, 'Deve retornar os 5 espaços iniciais');

      const cores = espacos.map((e) => e.statusTempoReal.semaforo.cor);
      assert.ok(cores.includes('VERDE'), 'Deve conter espaço VERDE');
      assert.ok(cores.includes('AMARELO'), 'Deve conter espaço AMARELO');
      assert.ok(cores.includes('VERMELHO'), 'Deve conter espaço VERMELHO');
    });

    await executarTeste('API 03 — RN02: Filtros inteligentes (?temTomadas=true&nivelSilencio=SILENCIOSO&consumoMinimo=false)', async () => {
      const res = await fetch(
        `${baseUrl}/api/espacos?temTomadas=true&nivelSilencio=SILENCIOSO&consumoMinimo=false`
      );
      assert.strictEqual(res.status, 200);
      const filtrados = await res.json();
      assert.ok(filtrados.length > 0);
      filtrados.forEach((esp) => {
        assert.strictEqual(esp.temTomadas, true);
        assert.strictEqual(esp.consumoMinimo, false);
      });
    });

    // Autentica conta demo para operações protegidas de reserva, check-in e check-out
    const resLoginBase = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'estudante01@spotstudy.local',
        senha: 'Aluno@123',
      }),
    });
    const tokenAutenticadoBase = (await resLoginBase.json()).token;

    await executarTeste('API 04 — CA02 & RN05: POST /api/reservas bloqueia sem login (401) e rejeita duracaoHoras = 5 (400)', async () => {
      const resSemToken = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacoId: 1,
          identificadorAssento: 'Bancada Sem Login 01',
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(resSemToken.status, 401);

      const res = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAutenticadoBase}`,
        },
        body: JSON.stringify({
          espacoId: 1,
          nomeUsuario: 'Teste Duracao Invalida',
          emailUsuario: 'teste@spotstudy.local',
          identificadorAssento: 'Bancada Teste 99',
          duracaoHoras: 5,
        }),
      });
      assert.strictEqual(res.status, 400);
      const body = await res.json();
      assert.strictEqual(body.erro, true);
    });

    let idReservaCriada = null;

    await executarTeste('API 05 — UC03: POST /api/reservas autenticado com bloco de 3 horas cria reserva (201 Created)', async () => {
      const res = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAutenticadoBase}`,
        },
        body: JSON.stringify({
          espacoId: 1,
          nomeUsuario: 'Estudante Teste E2E',
          emailUsuario: 'e2e@spotstudy.local',
          identificadorAssento: 'Bancada E2E - Assento 10',
          duracaoHoras: 3,
        }),
      });
      assert.strictEqual(res.status, 201);
      const body = await res.json();
      assert.strictEqual(body.reserva.status, 'ATIVA');
      assert.strictEqual(body.reserva.duracaoHoras, 3);
      assert.ok(body.reserva.tempoRestanteMinutos > 0, 'Deve calcular tempoRestanteMinutos');
      idReservaCriada = body.reserva.id;
      reservasTemporariasIds.push(idReservaCriada);
    });

    await executarTeste('API 06 — UC04 & RN05: Check-in exige login (401 sem token) e altera status para EM_ANDAMENTO (200 OK com token)', async () => {
      const resSemToken = await fetch(`${baseUrl}/api/reservas/${idReservaCriada}/checkin`, {
        method: 'PATCH',
      });
      assert.strictEqual(resSemToken.status, 401);

      const res = await fetch(`${baseUrl}/api/reservas/${idReservaCriada}/checkin`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${tokenAutenticadoBase}` },
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.reserva.status, 'EM_ANDAMENTO');
    });

    await executarTeste('API 07 — CA04, RN04 & RN05: Check-out exige login (401 sem token) e libera vaga + avaliação (200 OK com token)', async () => {
      const resSemToken = await fetch(`${baseUrl}/api/reservas/${idReservaCriada}/checkout`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.strictEqual(resSemToken.status, 401);

      const res = await fetch(`${baseUrl}/api/reservas/${idReservaCriada}/checkout`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAutenticadoBase}`,
        },
        body: JSON.stringify({
          avaliacao: {
            nivelBarulhoReportado: 'SILENCIOSO',
            percepcaoLotacao: 'VAZIO',
            tomadasDisponiveis: true,
            comentario: 'Teste automatizado de check-out colaborativo concluído!',
          },
        }),
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.reserva.status, 'CONCLUIDA');
      assert.ok(body.avaliacaoCriada, 'Avaliação crowdsourcing deve ser criada no check-out');
      avaliacoesTemporariasIds.push(body.avaliacaoCriada.id);
    });

    await executarTeste('API 08 — GET /api/espacos/999999 retorna 404 Not Found', async () => {
      const res = await fetch(`${baseUrl}/api/espacos/999999`);
      assert.strictEqual(res.status, 404);
    });

    // ------------------------------------------------------------------------
    // 3. NOVOS TESTES E2E DA PARTE 2 (AUTH RBAC, CRUD ESPAÇOS, EXPIRAÇÃO, UX)
    // ------------------------------------------------------------------------

    let tokenAdmin = null;
    let tokenEstudante01 = null;
    let tokenNovoUsuario = null;

    await executarTeste('API 09 — RN05 & CA06: POST /api/auth/login autentica ADMIN do Seed sem expor senhaHash (200 OK)', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@spotstudy.local',
          senha: 'Admin@123',
        }),
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.ok(body.token, 'Deve retornar token JWT assinado');
      assert.strictEqual(body.usuario.papel, 'ADMIN');
      assert.strictEqual(body.usuario.senhaHash, undefined, 'Nunca deve vazar senhaHash');
      tokenAdmin = body.token;
    });

    await executarTeste('API 10 — RN05: POST /api/auth/login rejeita credenciais inválidas com 401 Unauthorized', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@spotstudy.local',
          senha: 'SenhaIncorreta999',
        }),
      });
      assert.strictEqual(res.status, 401);

      const resEstudante = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'estudante01@spotstudy.local',
          senha: 'Aluno@123',
        }),
      });
      assert.strictEqual(resEstudante.status, 200);
      const bodyEstudante = await resEstudante.json();
      tokenEstudante01 = bodyEstudante.token;
    });

    await executarTeste('API 11 — RN05: POST /api/auth/registro impede auto-promoção a ADMIN (201) e bloqueia e-mail duplicado (409)', async () => {
      const emailUnico = `estudante.e2e.${Date.now()}@spotstudy.local`;
      const res = await fetch(`${baseUrl}/api/auth/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: 'Estudante Cadastro E2E',
          email: emailUnico,
          senha: 'Aluno@123',
          papel: 'ADMIN', // Tentativa maliciosa de escalonamento de privilégio
        }),
      });
      assert.strictEqual(res.status, 201);
      const body = await res.json();
      assert.strictEqual(body.usuario.papel, 'USUARIO', 'Deve forçar papel USUARIO');
      tokenNovoUsuario = body.token;
      usuariosTemporariosIds.push(body.usuario.id);

      const resDuplicado = await fetch(`${baseUrl}/api/auth/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: 'Estudante Duplicado',
          email: emailUnico,
          senha: 'Aluno@123',
        }),
      });
      assert.strictEqual(resDuplicado.status, 409);
    });

    let idEspacoCriadoAdmin = null;

    await executarTeste('API 12 — CA06: POST /api/espacos exige ADMIN (401 sem token, 403 para USUARIO, 201 para ADMIN)', async () => {
      const payloadEspaco = {
        nome: 'Sala Silenciosa Experimental',
        tipo: 'BIBLIOTECA',
        endereco: 'Setor Acadêmico Leste - Sala 12',
        descricao: 'Espaço temporário criado pela suíte automatizada E2E.',
        capacidadeTotal: 6,
        temTomadas: true,
        wifiRapido: true,
        nivelSilencioPadrao: 'SILENCIOSO',
        consumoMinimo: false,
        horarioFuncionamento: '08:00 às 21:00',
      };

      const resSemToken = await fetch(`${baseUrl}/api/espacos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadEspaco),
      });
      assert.strictEqual(resSemToken.status, 401);

      const resUsuarioComum = await fetch(`${baseUrl}/api/espacos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenEstudante01}`,
        },
        body: JSON.stringify(payloadEspaco),
      });
      assert.strictEqual(resUsuarioComum.status, 403);

      const resAdmin = await fetch(`${baseUrl}/api/espacos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAdmin}`,
        },
        body: JSON.stringify(payloadEspaco),
      });
      assert.strictEqual(resAdmin.status, 201);
      const criado = await resAdmin.json();
      assert.strictEqual(criado.nome, 'Sala Silenciosa Experimental');
      idEspacoCriadoAdmin = criado.id;
      espacosTemporariosIds.push(idEspacoCriadoAdmin);
    });

    await executarTeste('API 13 — CA08 & RN07: PATCH /api/espacos/:id edita espaço (200) e bloqueia capacidade menor que reservas ativas (400)', async () => {
      const resEdicao = await fetch(`${baseUrl}/api/espacos/${idEspacoCriadoAdmin}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAdmin}`,
        },
        body: JSON.stringify({
          capacidadeTotal: 14,
          horarioFuncionamento: '07:30 às 22:00',
        }),
      });
      assert.strictEqual(resEdicao.status, 200);
      const editado = await resEdicao.json();
      assert.strictEqual(editado.capacidadeTotal, 14);

      // Espaço 1 possui 3 reservas ativas do seed -> tentar reduzir capacidade para 2 deve falhar com 400
      const resInvalido = await fetch(`${baseUrl}/api/espacos/1`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAdmin}`,
        },
        body: JSON.stringify({ capacidadeTotal: 2 }),
      });
      assert.strictEqual(resInvalido.status, 400);
    });

    await executarTeste('API 14 — RN07: DELETE /api/espacos/:id remove espaço como ADMIN (200 OK) e subsequente GET retorna 404', async () => {
      const resDelete = await fetch(`${baseUrl}/api/espacos/${idEspacoCriadoAdmin}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(resDelete.status, 200);

      const resConsulta = await fetch(`${baseUrl}/api/espacos/${idEspacoCriadoAdmin}`);
      assert.strictEqual(resConsulta.status, 404);
    });

    await executarTeste('API 15 — RN05: GET /api/auth/usuarios bloqueia USUARIO comum (403) e lista contas sanitizadas para ADMIN (200)', async () => {
      const resProibido = await fetch(`${baseUrl}/api/auth/usuarios`, {
        headers: { Authorization: `Bearer ${tokenEstudante01}` },
      });
      assert.strictEqual(resProibido.status, 403);

      const resAdmin = await fetch(`${baseUrl}/api/auth/usuarios`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(resAdmin.status, 200);
      const lista = await resAdmin.json();
      assert.ok(Array.isArray(lista) && lista.length >= 5);
      lista.forEach((u) => {
        assert.strictEqual(u.senhaHash, undefined, 'Nenhum usuário listado pode expor senhaHash');
      });
    });

    await executarTeste('API 16 — RN05.3: Reserva vinculada a usuário bloqueia cancelamento por terceiro (403) e permite pelo titular (200)', async () => {
      const resCriar = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenEstudante01}`,
        },
        body: JSON.stringify({
          espacoId: 5,
          identificadorAssento: 'Bancada Protegida RBAC 09',
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(resCriar.status, 201);
      const criada = await resCriar.json();
      const idReservaProtegida = criada.reserva.id;
      reservasTemporariasIds.push(idReservaProtegida);

      // Outro estudante autenticado tenta cancelar a reserva alheia -> 403 Forbidden
      const resOutroUsuario = await fetch(
        `${baseUrl}/api/reservas/${idReservaProtegida}/cancelar`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${tokenNovoUsuario}` },
        }
      );
      assert.strictEqual(resOutroUsuario.status, 403);

      // O próprio titular cancela com sucesso -> 200 OK
      const resTitular = await fetch(
        `${baseUrl}/api/reservas/${idReservaProtegida}/cancelar`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${tokenEstudante01}` },
        }
      );
      assert.strictEqual(resTitular.status, 200);
    });

    await executarTeste('API 17 — CA07 & RN06: Reserva com horário expirado é encerrada automaticamente e libera o assento', async () => {
      const assentoExpiravel = 'Bancada Expiracao Automatica 11';
      const passadoInicio = new Date(Date.now() - 3 * 60 * 60 * 1000);
      const passadoFim = new Date(Date.now() - 5 * 60 * 1000);

      const reservaVencida = await prisma.reserva.create({
        data: {
          espacoId: 5,
          nomeUsuario: 'Estudante Sessao Expirada',
          emailUsuario: 'expirado@spotstudy.local',
          identificadorAssento: assentoExpiravel,
          duracaoHoras: 2,
          status: 'EM_ANDAMENTO',
          dataHoraInicio: passadoInicio,
          dataHoraFimPrevista: passadoFim,
          dataHoraCheckIn: passadoInicio,
        },
      });
      reservasTemporariasIds.push(reservaVencida.id);

      // Ao tentar reservar o mesmo assento autenticado, a reconciliação automática conclui a vencida e libera a vaga
      const resNovaReserva = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenEstudante01}`,
        },
        body: JSON.stringify({
          espacoId: 5,
          nomeUsuario: 'Novo Ocupante Pos Expiracao',
          emailUsuario: 'ocupante@spotstudy.local',
          identificadorAssento: assentoExpiravel,
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(resNovaReserva.status, 201);
      const novaBody = await resNovaReserva.json();
      reservasTemporariasIds.push(novaBody.reserva.id);

      const verificacaoVencida = await prisma.reserva.findUnique({
        where: { id: reservaVencida.id },
      });
      assert.strictEqual(verificacaoVencida.status, 'CONCLUIDA');

      // Limpa a reserva recém-criada para manter o banco limpo (usando token ADMIN)
      const resLimpeza = await fetch(`${baseUrl}/api/reservas/${novaBody.reserva.id}/cancelar`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(resLimpeza.status, 200);
    });

    await executarTeste('API 18 — CA09 & RN08: Valida corSemaforo/ordenarPor inválidos (400) e ordena por MENOR_LOTACAO (200)', async () => {
      const resCorInvalida = await fetch(`${baseUrl}/api/espacos?corSemaforo=AZUL`);
      assert.strictEqual(resCorInvalida.status, 400);

      const resOrdemInvalida = await fetch(`${baseUrl}/api/espacos?ordenarPor=ALEATORIO`);
      assert.strictEqual(resOrdemInvalida.status, 400);

      const resOrdenado = await fetch(`${baseUrl}/api/espacos?ordenarPor=MENOR_LOTACAO`);
      assert.strictEqual(resOrdenado.status, 200);
      const espacosOrdenados = await resOrdenado.json();
      for (let i = 1; i < espacosOrdenados.length; i += 1) {
        assert.ok(
          espacosOrdenados[i].statusTempoReal.taxaOcupacao >=
            espacosOrdenados[i - 1].statusTempoReal.taxaOcupacao,
          'Os espaços devem estar ordenados por taxaOcupacao crescente'
        );
      }
    });

    // ------------------------------------------------------------------------
    // 4. TESTES DE HARDENING, CONCORRÊNCIA, PRIVACIDADE E TRANSAÇÕES (FASE 11)
    // ------------------------------------------------------------------------

    await executarTeste('API 19 — Healthcheck expõe modoPersistencia e headers defensivos de segurança HTTP', async () => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');
      assert.strictEqual(res.headers.get('x-frame-options'), 'DENY');
      assert.strictEqual(res.headers.get('x-powered-by'), null);

      const body = await res.json();
      assert.ok(
        body.modoPersistencia === 'POSTGRESQL' ||
          body.modoPersistencia === 'MEMORIA_SEED_FALLBACK',
        `modoPersistencia inesperado: ${body.modoPersistencia}`
      );
      assert.ok(
        body.bancoDeDados === 'CONECTADO' || body.bancoDeDados === 'FALLBACK_MEMORIA',
        `bancoDeDados inesperado: ${body.bancoDeDados}`
      );
    });

    await executarTeste('API 20 — CA10: Duas reservas simultâneas no mesmo assento aprovam apenas 1 (201) e rejeitam 1 (409)', async () => {
      const assentoConcorrente = `Bancada Concorrente CA10 - ${Date.now()}`;
      const requisitar = (token) =>
        fetch(`${baseUrl}/api/reservas`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            espacoId: 5,
            identificadorAssento: assentoConcorrente,
            duracaoHoras: 2,
          }),
        });

      const [r1, r2] = await Promise.all([
        requisitar(tokenEstudante01),
        requisitar(tokenNovoUsuario),
      ]);

      const [b1, b2] = await Promise.all([r1.json(), r2.json()]);
      const statusLista = [r1.status, r2.status].sort((a, b) => a - b);

      assert.deepStrictEqual(
        statusLista,
        [201, 409],
        `Esperado [201, 409] em corrida no mesmo assento, recebido [${statusLista.join(', ')}]`
      );

      if (r1.status === 201 && b1?.reserva?.id) reservasTemporariasIds.push(b1.reserva.id);
      if (r2.status === 201 && b2?.reserva?.id) reservasTemporariasIds.push(b2.reserva.id);
    });

    await executarTeste('API 21 — CA11: E-mails mascarados para visitantes e bloqueio 403 para USUARIO em reserva sem titular', async () => {
      const resPublica = await fetch(`${baseUrl}/api/reservas?status=ATIVAS_AGORA`);
      assert.strictEqual(resPublica.status, 200);
      const listaPublica = await resPublica.json();
      assert.ok(listaPublica.length > 0);
      listaPublica.forEach((r) => {
        assert.ok(
          r.emailUsuario.includes('***@'),
          `E-mail deveria estar mascarado para visitante: ${r.emailUsuario}`
        );
      });

      const resAdmin = await fetch(`${baseUrl}/api/reservas?status=ATIVAS_AGORA`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(resAdmin.status, 200);
      const listaAdmin = await resAdmin.json();
      const temEmailCompleto = listaAdmin.some(
        (r) => r.emailUsuario === 'estudante01@spotstudy.local'
      );
      assert.ok(temEmailCompleto, 'ADMIN deve visualizar e-mails completos');

      const reservaSemTitular = await prisma.reserva.create({
        data: {
          espacoId: 5,
          usuarioId: null,
          nomeUsuario: 'Estudante Sem Titular CA11',
          emailUsuario: 'semtitular@spotstudy.local',
          identificadorAssento: `Bancada Sem Titular CA11 - ${Date.now()}`,
          duracaoHoras: 2,
          status: 'ATIVA',
          dataHoraInicio: new Date(),
          dataHoraFimPrevista: new Date(Date.now() + 2 * 60 * 60 * 1000),
        },
      });
      reservasTemporariasIds.push(reservaSemTitular.id);

      const resBloqueioUsuario = await fetch(
        `${baseUrl}/api/reservas/${reservaSemTitular.id}/cancelar`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${tokenNovoUsuario}` },
        }
      );
      assert.strictEqual(resBloqueioUsuario.status, 403);
    });

    await executarTeste('API 22 — CA12: Validação estrita rejeita valorConsumoMinimo negativo/NaN e capacidade > 500 (400)', async () => {
      const basePayload = {
        nome: 'Espaço Validação Numérica',
        tipo: 'CAFETERIA',
        endereco: 'Rua das Validações, 99 - Centro',
        capacidadeTotal: 10,
        horarioFuncionamento: '08:00 às 20:00',
        consumoMinimo: true,
      };

      const resNegativo = await fetch(`${baseUrl}/api/espacos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAdmin}`,
        },
        body: JSON.stringify({ ...basePayload, valorConsumoMinimo: -15 }),
      });
      assert.strictEqual(resNegativo.status, 400);

      const resNaN = await fetch(`${baseUrl}/api/espacos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAdmin}`,
        },
        body: JSON.stringify({ ...basePayload, valorConsumoMinimo: 'invalido' }),
      });
      assert.strictEqual(resNaN.status, 400);

      const resCapExcessiva = await fetch(`${baseUrl}/api/espacos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenAdmin}`,
        },
        body: JSON.stringify({ ...basePayload, capacidadeTotal: 999, valorConsumoMinimo: 10 }),
      });
      assert.strictEqual(resCapExcessiva.status, 400);
    });

    await executarTeste('API 23 — Transação ACID real executa rollback integral ao lançar exceção', async () => {
      const marcadorUnico = `ROLLBACK_TEST_${Date.now()}`;
      let capturouErro = false;

      try {
        await prisma.$transaction(async (tx) => {
          await tx.avaliacaoCrowdsourcing.create({
            data: {
              espacoId: 1,
              autor: 'Teste Rollback ACID',
              nivelBarulhoReportado: 'SILENCIOSO',
              percepcaoLotacao: 'VAZIO',
              tomadasDisponiveis: true,
              comentario: marcadorUnico,
            },
          });
          throw new Error('ROLLBACK_SIMULADO');
        });
      } catch (erro) {
        if (erro.message === 'ROLLBACK_SIMULADO') {
          capturouErro = true;
        } else {
          throw erro;
        }
      }

      assert.strictEqual(capturouErro, true, 'Transação deveria propagar exceção de rollback');

      const avaliacoes = await prisma.avaliacaoCrowdsourcing.findMany({
        where: { espacoId: 1 },
        take: 30,
      });
      const vazou = avaliacoes.some((av) => av.comentario === marcadorUnico);
      assert.strictEqual(vazou, false, 'Registro inserido antes do erro não pode persistir');
    });

    await executarTeste('API 24 — CA12: Rate limiter bloqueia excesso com 429 e AUTH_SECRET exige 32+ chars em produção', () => {
      const limiter = criarRateLimiter({ janelaMs: 60000, maxRequisicoes: 2 });
      let chamadasNext = 0;
      let statusRecebido = 200;
      let corpoRecebido = null;

      const reqMock = { ip: '127.0.0.1', headers: {} };
      const resMock = {
        setHeader() {},
        status(code) {
          statusRecebido = code;
          return {
            json(payload) {
              corpoRecebido = payload;
            },
          };
        },
      };

      limiter(reqMock, resMock, () => {
        chamadasNext += 1;
      });
      limiter(reqMock, resMock, () => {
        chamadasNext += 1;
      });
      limiter(reqMock, resMock, () => {
        chamadasNext += 1;
      });

      assert.strictEqual(chamadasNext, 2, 'Deve permitir exatamente 2 requisições na janela');
      assert.strictEqual(statusRecebido, 429, 'Terceira requisição deve retornar 429');
      assert.strictEqual(corpoRecebido?.erro, true);

      // Fail-fast de AUTH_SECRET em NODE_ENV=production
      const nodeEnvAnterior = process.env.NODE_ENV;
      const secretAnterior = process.env.AUTH_SECRET;
      try {
        process.env.NODE_ENV = 'production';
        process.env.AUTH_SECRET = 'curto_demais';
        assert.throws(
          () => obterSegredoAuth(),
          /AUTH_SECRET/,
          'Produção sem segredo >= 32 caracteres deve lançar erro fatal'
        );

        process.env.AUTH_SECRET = 'segredo_producao_valido_com_mais_de_trinta_e_dois_caracteres_1234';
        assert.strictEqual(obterSegredoAuth(), process.env.AUTH_SECRET);
      } finally {
        if (nodeEnvAnterior === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = nodeEnvAnterior;
        if (secretAnterior === undefined) delete process.env.AUTH_SECRET;
        else process.env.AUTH_SECRET = secretAnterior;
      }
    });

    await executarTeste('API 25 — RN05.3: ADMIN só cancela reserva alheia (403 em checkin/checkout) e titular faz check-out sem avaliação', async () => {
      // 1. Estudante cria reserva própria
      const resCriar1 = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenEstudante01}`,
        },
        body: JSON.stringify({
          espacoId: 5,
          identificadorAssento: `Bancada Admin Bloqueio - ${Date.now()}`,
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(resCriar1.status, 201);
      const idReservaAlheia = (await resCriar1.json()).reserva.id;
      reservasTemporariasIds.push(idReservaAlheia);

      // ADMIN tenta check-in em reserva de terceiro -> 403 Forbidden
      const resAdminCheckIn = await fetch(
        `${baseUrl}/api/reservas/${idReservaAlheia}/checkin`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${tokenAdmin}` },
        }
      );
      assert.strictEqual(resAdminCheckIn.status, 403);

      // ADMIN tenta check-out + avaliação em reserva de terceiro -> 403 Forbidden
      const resAdminCheckOut = await fetch(
        `${baseUrl}/api/reservas/${idReservaAlheia}/checkout`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenAdmin}`,
          },
          body: JSON.stringify({
            avaliacao: {
              nivelBarulhoReportado: 'SILENCIOSO',
              percepcaoLotacao: 'VAZIO',
            },
          }),
        }
      );
      assert.strictEqual(resAdminCheckOut.status, 403);

      // ADMIN cancela reserva de terceiro -> 200 OK
      const resAdminCancelar = await fetch(
        `${baseUrl}/api/reservas/${idReservaAlheia}/cancelar`,
        {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${tokenAdmin}` },
        }
      );
      assert.strictEqual(resAdminCancelar.status, 200);

      // 2. Titular cria reserva e faz Check-out direto sem avaliação -> 200 OK (avaliacaoCriada === null)
      const resCriar2 = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenEstudante01}`,
        },
        body: JSON.stringify({
          espacoId: 5,
          identificadorAssento: `Bancada Checkout Direto - ${Date.now()}`,
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(resCriar2.status, 201);
      const idReservaDireta = (await resCriar2.json()).reserva.id;
      reservasTemporariasIds.push(idReservaDireta);

      const resCheckoutDireto = await fetch(
        `${baseUrl}/api/reservas/${idReservaDireta}/checkout`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokenEstudante01}`,
          },
          body: JSON.stringify({}),
        }
      );
      assert.strictEqual(resCheckoutDireto.status, 200);
      const bodyCheckoutDireto = await resCheckoutDireto.json();
      assert.strictEqual(bodyCheckoutDireto.reserva.status, 'CONCLUIDA');
      assert.strictEqual(bodyCheckoutDireto.avaliacaoCriada, null);
    });
  } finally {
    // Limpeza determinística dos dados temporários criados pela suíte E2E (ordem segura de FKs)
    for (const id of avaliacoesTemporariasIds) {
      await prisma.avaliacaoCrowdsourcing.delete({ where: { id } }).catch(() => {});
    }
    for (const id of reservasTemporariasIds) {
      await prisma.reserva.delete({ where: { id } }).catch(() => {});
    }
    for (const id of espacosTemporariosIds) {
      await prisma.espaco.delete({ where: { id } }).catch(() => {});
    }
    for (const id of usuariosTemporariosIds) {
      await prisma.usuario.delete({ where: { id } }).catch(() => {});
    }

    servidorTeste.close();
    await prisma.$disconnect();
  }

  console.log(
    `\n[OK] Resumo Final: ${testesPassaram}/${totalTestes} testes (Domínio + API E2E + Hardening) aprovados com sucesso!`
  );
  console.log('==================================================================');
}

main();
