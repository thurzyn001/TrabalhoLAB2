const assert = require('assert');
const {
  ehUrlVercelBlob,
  salvarImagemUpload,
  removerArquivoUploadLocal,
} = require('../services/upload.service');
const { ehUrlBancoRemoto } = require('../../scripts/vercel-build');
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

  await executarTeste('DEPLOY 01 — Resolução de URL PostgreSQL remota/pooled e detecção local vs nuvem', () => {
    const urlPooled = prisma.obterUrlBancoRuntime({
      DATABASE_URL: 'postgresql://user:pass@db.exemplo.local:5432/spotstudy',
      DATABASE_URL_POOLED: 'postgresql://user:pass@pooled.db.exemplo.local:6543/spotstudy',
    });
    assert.strictEqual(
      urlPooled,
      'postgresql://user:pass@pooled.db.exemplo.local:6543/spotstudy'
    );

    const destinoLocal = prisma.extrairDestinoPostgres(
      'postgresql://postgres:postgres@localhost:5432/waze_espacos_db'
    );
    assert.deepStrictEqual(destinoLocal, {
      host: 'localhost',
      porta: 5432,
      ehLocal: true,
    });

    const destinoRemoto = prisma.extrairDestinoPostgres(
      'postgresql://user:pass@ep-demo.aws.neon.tech/neondb?sslmode=require'
    );
    assert.deepStrictEqual(destinoRemoto, {
      host: 'ep-demo.aws.neon.tech',
      porta: 5432,
      ehLocal: false,
    });

    assert.strictEqual(prisma.extrairDestinoPostgres('http://nao-postgres.local'), null);
    assert.strictEqual(ehUrlBancoRemoto('postgresql://postgres:postgres@127.0.0.1:5432/db'), false);
    assert.strictEqual(ehUrlBancoRemoto('postgresql://user:pass@db.prisma.io:5432/postgres'), true);
  });

  await executarTeste('DEPLOY 02 — Validação de URL Vercel Blob e proteção contra escrita em disco na Vercel sem token', async () => {
    assert.strictEqual(
      ehUrlVercelBlob('https://abc123.public.blob.vercel-storage.com/uploads/avatar-demo.png'),
      true
    );
    assert.strictEqual(ehUrlVercelBlob('/uploads/avatar-demo.png'), false);
    assert.strictEqual(ehUrlVercelBlob('https://exemplo.local/uploads/avatar.png'), false);

    const vercelAnterior = process.env.VERCEL;
    const tokenAnterior = process.env.BLOB_READ_WRITE_TOKEN;
    try {
      process.env.VERCEL = '1';
      delete process.env.BLOB_READ_WRITE_TOKEN;

      // PNG mínimo válido de 1x1 pixel (68 bytes)
      const pngBase64 =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

      let erroCapturado = null;
      try {
        await salvarImagemUpload({ tipo: 'AVATAR', imagemBase64: pngBase64 });
      } catch (erro) {
        erroCapturado = erro;
      }

      assert.ok(erroCapturado, 'Deve rejeitar upload sem BLOB_READ_WRITE_TOKEN na Vercel');
      assert.strictEqual(erroCapturado.statusCode, 503);
    } finally {
      if (vercelAnterior === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = vercelAnterior;
      if (tokenAnterior === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
      else process.env.BLOB_READ_WRITE_TOKEN = tokenAnterior;
    }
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

    await executarTeste('API 21 — CA13: Reservas privadas (visitante vazio, USUARIO só vê as próprias, ADMIN vê todas sem censura) e 403 sem titular', async () => {
      // Visitante deslogado não vê reservas de terceiros
      const resPublica = await fetch(`${baseUrl}/api/reservas?status=ATIVAS_AGORA`);
      assert.strictEqual(resPublica.status, 200);
      const listaPublica = await resPublica.json();
      assert.strictEqual(listaPublica.length, 0, 'Visitante deslogado não deve ver reservas de terceiros');

      // USUARIO comum vê exclusivamente suas próprias reservas
      const resUsuario = await fetch(`${baseUrl}/api/reservas?status=ATIVAS_AGORA`, {
        headers: { Authorization: `Bearer ${tokenEstudante01}` },
      });
      assert.strictEqual(resUsuario.status, 200);
      const listaUsuario = await resUsuario.json();
      assert.ok(listaUsuario.length > 0, 'Estudante 01 deve visualizar sua reserva ativa');
      listaUsuario.forEach((r) => {
        assert.strictEqual(
          r.emailUsuario,
          'estudante01@spotstudy.local',
          'USUARIO comum só deve enxergar suas próprias reservas'
        );
      });

      // ADMIN vê todas as reservas com e-mail completo sem censura
      const resAdmin = await fetch(`${baseUrl}/api/reservas?status=ATIVAS_AGORA`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(resAdmin.status, 200);
      const listaAdmin = await resAdmin.json();
      assert.ok(listaAdmin.length >= 2, 'ADMIN deve enxergar reservas de múltiplos usuários');
      const temEmailCompleto = listaAdmin.some(
        (r) => r.emailUsuario === 'estudante01@spotstudy.local'
      );
      assert.ok(temEmailCompleto, 'ADMIN deve visualizar e-mails completos sem censura');
      assert.ok(
        listaAdmin.every((r) => !String(r.emailUsuario).includes('***@')),
        'ADMIN não deve ver e-mails censurados'
      );

      // No detalhe do espaço, visitantes não veem nome/e-mail de terceiros nos assentos ocupados
      const resEspacoPublico = await fetch(`${baseUrl}/api/espacos/1`);
      assert.strictEqual(resEspacoPublico.status, 200);
      const bodyEspacoPublico = await resEspacoPublico.json();
      assert.ok(bodyEspacoPublico.reservasAtivas.length > 0);
      bodyEspacoPublico.reservasAtivas.forEach((r) => {
        assert.strictEqual(r.emailUsuario, undefined, 'Visitante não deve ver e-mail em reservasAtivas');
        assert.strictEqual(r.nomeUsuario, undefined, 'Visitante não deve ver nome de terceiro em reservasAtivas');
      });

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

    // ========================================================================
    // TESTES DA EVOLUÇÃO SOCIAL, MODERAÇÃO, PERFIS, UPLOADS E ETAPA 3 (CA14–CA17)
    // ========================================================================
    const uploadsTemporarios = [];
    const comunicadosTemporariosIds = [];
    let usuarioSocialA = null;
    let tokenSocialA = null;
    let usuarioSocialB = null;
    let tokenSocialB = null;

    await executarTeste('API 26 — CA14: Moderação (Suspensão temporária bloqueia escrita, Banimento bloqueia login/token, Reativação e proteção de auto-ban)', async () => {
      const emailMod = `moderacao.e2e.${Date.now()}@spotstudy.local`;
      const regMod = await fetch(`${baseUrl}/api/auth/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: 'Usuário Teste Moderação', email: emailMod, senha: 'User@123' }),
      });
      assert.strictEqual(regMod.status, 201);
      const bodyRegMod = await regMod.json();
      const idMod = bodyRegMod.usuario.id;
      const tokenMod = bodyRegMod.token;
      usuariosTemporariosIds.push(idMod);

      // ADMIN suspende usuário por 24h
      const resSusp = await fetch(`${baseUrl}/api/admin/usuarios/${idMod}/suspender`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ duracaoHoras: 24, motivo: 'Spam em relatos colaborativos.' }),
      });
      assert.strictEqual(resSusp.status, 200);
      assert.strictEqual((await resSusp.json()).usuario.statusConta, 'SUSPENSA');

      // Usuário suspenso não pode criar reserva nem curtir espaço -> 403
      const resBloqReserva = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenMod}` },
        body: JSON.stringify({ espacoId: 5, identificadorAssento: 'Assento Suspenso 01', duracaoHoras: 2 }),
      });
      assert.strictEqual(resBloqReserva.status, 403);

      const resBloqLike = await fetch(`${baseUrl}/api/espacos/1/curtir`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenMod}` },
      });
      assert.strictEqual(resBloqLike.status, 403);

      // Histórico de moderação acessível pelo ADMIN
      const resHist = await fetch(`${baseUrl}/api/admin/usuarios/${idMod}/moderacao`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(resHist.status, 200);
      assert.ok((await resHist.json()).registros.length >= 1);

      // ADMIN bane permanentemente
      const resBan = await fetch(`${baseUrl}/api/admin/usuarios/${idMod}/banir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ motivo: 'Reincidência grave nas regras da plataforma.' }),
      });
      assert.strictEqual(resBan.status, 200);

      // Token antigo e novo login são bloqueados com 403
      const resMeBan = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${tokenMod}` },
      });
      assert.strictEqual(resMeBan.status, 403);

      const resLoginBan = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailMod, senha: 'User@123' }),
      });
      assert.strictEqual(resLoginBan.status, 403);

      // ADMIN não pode banir a si mesmo (id 1) -> 400
      const resAutoBan = await fetch(`${baseUrl}/api/admin/usuarios/1/banir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ motivo: 'Tentativa inválida de auto-banimento.' }),
      });
      assert.strictEqual(resAutoBan.status, 400);

      // ADMIN reativa a conta -> volta a funcionar
      const resReativar = await fetch(`${baseUrl}/api/admin/usuarios/${idMod}/reativar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ motivo: 'Revisão concluída.' }),
      });
      assert.strictEqual(resReativar.status, 200);
      assert.strictEqual((await resReativar.json()).usuario.statusConta, 'ATIVA');
    });

    await executarTeste('API 27 — CA15: Upload de imagem valida magic bytes (PNG válido -> 201; SVG/falso -> 400)', async () => {
      // PNG válido 1x1 transparente (67 bytes reais)
      const pngValidoBase64 =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

      const resOk = await fetch(`${baseUrl}/api/uploads/imagem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenNovoUsuario}` },
        body: JSON.stringify({ tipo: 'AVATAR', imagemBase64: pngValidoBase64 }),
      });
      assert.strictEqual(resOk.status, 201);
      const bodyOk = await resOk.json();
      assert.ok(bodyOk.url.startsWith('/uploads/avatar-'));
      uploadsTemporarios.push(bodyOk.url);

      // Rejeita SVG (risco XSS) -> 400
      const svgBase64 = `data:image/svg+xml;base64,${Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64')}`;
      const resSvg = await fetch(`${baseUrl}/api/uploads/imagem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenNovoUsuario}` },
        body: JSON.stringify({ tipo: 'AVATAR', imagemBase64: svgBase64 }),
      });
      assert.strictEqual(resSvg.status, 400);

      // Rejeita arquivo texto disfarçado de PNG -> 400
      const falsoPng = `data:image/png;base64,${Buffer.from('ISTO NAO E UM PNG REAL 123456789012345678901234567890').toString('base64')}`;
      const resFalso = await fetch(`${baseUrl}/api/uploads/imagem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenNovoUsuario}` },
        body: JSON.stringify({ tipo: 'BANNER', imagemBase64: falsoPng }),
      });
      assert.strictEqual(resFalso.status, 400);
    });

    await executarTeste('API 28 — CA15: Perfil customizável (@username, bio, posição X/Y/zoom, presença) e validação de conflito', async () => {
      const sufixo = Date.now().toString().slice(-6);
      const [regA, regB] = await Promise.all([
        fetch(`${baseUrl}/api/auth/registro`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: 'Perfil Social A',
            username: `social_a_${sufixo}`,
            email: `social.a.${sufixo}@spotstudy.local`,
            senha: 'User@123',
          }),
        }),
        fetch(`${baseUrl}/api/auth/registro`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nome: 'Perfil Social B',
            username: `social_b_${sufixo}`,
            email: `social.b.${sufixo}@spotstudy.local`,
            senha: 'User@123',
          }),
        }),
      ]);
      assert.strictEqual(regA.status, 201);
      assert.strictEqual(regB.status, 201);
      const bA = await regA.json();
      const bB = await regB.json();
      usuarioSocialA = bA.usuario;
      tokenSocialA = bA.token;
      usuarioSocialB = bB.usuario;
      tokenSocialB = bB.token;
      usuariosTemporariosIds.push(usuarioSocialA.id, usuarioSocialB.id);

      // Atualiza bio, tags, enquadramento X/Y/zoom e presença
      const resPatch = await fetch(`${baseUrl}/api/perfis/meu`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({
          bio: 'Focado em laboratório de programação e pesquisa aplicada.',
          tagsEstudo: 'Computação, Pesquisa, Café',
          avatarPosX: 35,
          avatarPosY: 65,
          avatarZoom: 125,
          bannerPosX: 40,
          bannerPosY: 20,
          bannerZoom: 115,
          visibilidadePresenca: 'AMIGOS',
        }),
      });
      assert.strictEqual(resPatch.status, 200);
      const bodyPatch = await resPatch.json();
      assert.strictEqual(bodyPatch.perfil.avatarPosX, 35);
      assert.strictEqual(bodyPatch.perfil.avatarZoom, 125);
      assert.strictEqual(bodyPatch.perfil.visibilidadePresenca, 'AMIGOS');

      // Rejeita zoom inválido (> 200) -> 400
      const resZoomInv = await fetch(`${baseUrl}/api/perfis/meu`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({ avatarZoom: 350 }),
      });
      assert.strictEqual(resZoomInv.status, 400);

      // Rejeita @username duplicado -> 409
      const resUserDup = await fetch(`${baseUrl}/api/perfis/meu`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({ username: usuarioSocialB.username }),
      });
      assert.strictEqual(resUserDup.status, 409);

      // Consulta pública pelo @username
      const resGetUser = await fetch(`${baseUrl}/api/perfis/${usuarioSocialA.username}`);
      assert.strictEqual(resGetUser.status, 200);
      const bodyGetUser = await resGetUser.json();
      assert.strictEqual(bodyGetUser.perfil.id, usuarioSocialA.id);
      assert.strictEqual(bodyGetUser.perfil.email, undefined, 'Visitante não deve receber e-mail no perfil público');
    });

    await executarTeste('API 29 — CA16: Likes e Dislikes em avisos (unicidade + alternância) e proteção na exclusão', async () => {
      const resCriarAv = await fetch(`${baseUrl}/api/espacos/1/avaliacoes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({
          nivelBarulhoReportado: 'SILENCIOSO',
          percepcaoLotacao: 'VAZIO',
          tomadasDisponiveis: true,
          comentario: 'Aviso de teste para validar likes e dislikes.',
        }),
      });
      assert.strictEqual(resCriarAv.status, 201);
      const avId = (await resCriarAv.json()).avaliacao.id;
      avaliacoesTemporariasIds.push(avId);

      // B dá LIKE
      const rLike = await fetch(`${baseUrl}/api/avaliacoes/${avId}/reacao`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialB}` },
        body: JSON.stringify({ tipo: 'LIKE' }),
      });
      assert.strictEqual(rLike.status, 200);
      const bLike = await rLike.json();
      assert.strictEqual(bLike.totalLikes, 1);
      assert.strictEqual(bLike.totalDislikes, 0);

      // B alterna para DISLIKE (1 voto único por conta)
      const rDislike = await fetch(`${baseUrl}/api/avaliacoes/${avId}/reacao`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialB}` },
        body: JSON.stringify({ tipo: 'DISLIKE' }),
      });
      assert.strictEqual(rDislike.status, 200);
      const bDislike = await rDislike.json();
      assert.strictEqual(bDislike.totalLikes, 0);
      assert.strictEqual(bDislike.totalDislikes, 1);

      // B envia DISLIKE novamente -> toggle remove a reação
      const rRemove = await fetch(`${baseUrl}/api/avaliacoes/${avId}/reacao`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialB}` },
        body: JSON.stringify({ tipo: 'DISLIKE' }),
      });
      assert.strictEqual(rRemove.status, 200);
      assert.strictEqual((await rRemove.json()).totalDislikes, 0);

      // Terceiro (B) tenta excluir aviso de A -> 403; autor (A) exclui -> 200
      const rDelTerceiro = await fetch(`${baseUrl}/api/avaliacoes/${avId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenSocialB}` },
      });
      assert.strictEqual(rDelTerceiro.status, 403);

      const rDelAutor = await fetch(`${baseUrl}/api/avaliacoes/${avId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rDelAutor.status, 200);
    });

    await executarTeste('API 30 — CA16: Curtidas e seguidores em perfis de pessoas e estabelecimentos (bloqueando auto-interação)', async () => {
      // Auto-curtida e auto-seguimento bloqueados -> 400
      const rAutoLike = await fetch(`${baseUrl}/api/perfis/${usuarioSocialA.id}/curtir`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rAutoLike.status, 400);

      const rAutoFollow = await fetch(`${baseUrl}/api/perfis/${usuarioSocialA.id}/seguir`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rAutoFollow.status, 400);

      // A curte e segue perfil de B
      const rCurtirB = await fetch(`${baseUrl}/api/perfis/${usuarioSocialB.id}/curtir`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rCurtirB.status, 200);
      assert.strictEqual((await rCurtirB.json()).curtiu, true);

      const rSeguirB = await fetch(`${baseUrl}/api/perfis/${usuarioSocialB.id}/seguir`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rSeguirB.status, 200);
      assert.strictEqual((await rSeguirB.json()).seguindo, true);

      // A curte e segue espaço 5
      const rCurtirEsp = await fetch(`${baseUrl}/api/espacos/5/curtir`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rCurtirEsp.status, 200);
      assert.strictEqual((await rCurtirEsp.json()).curtiu, true);

      const rSeguirEsp = await fetch(`${baseUrl}/api/espacos/5/seguir`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rSeguirEsp.status, 200);
      assert.strictEqual((await rSeguirEsp.json()).seguindo, true);

      const rEspaco = await fetch(`${baseUrl}/api/espacos/5`, {
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      const bEspaco = await rEspaco.json();
      assert.strictEqual(bEspaco.social.euCurti, true);
      assert.strictEqual(bEspaco.social.euSigo, true);
    });

    await executarTeste('API 31 — CA16: Sistema bilateral de amigos (solicitar, duplicado 409, aceitar e remover)', async () => {
      const rSol = await fetch(`${baseUrl}/api/amizades/solicitar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({ destinatarioId: usuarioSocialB.id }),
      });
      assert.strictEqual(rSol.status, 201);
      const amizadeId = (await rSol.json()).amizade.id;

      // Pedido duplicado -> 409
      const rDup = await fetch(`${baseUrl}/api/amizades/solicitar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialB}` },
        body: JSON.stringify({ destinatarioId: usuarioSocialA.id }),
      });
      assert.strictEqual(rDup.status, 409);

      // Solicitante tentando aceitar próprio pedido -> 403
      const rAutoAceite = await fetch(`${baseUrl}/api/amizades/${amizadeId}/responder`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({ acao: 'ACEITAR' }),
      });
      assert.strictEqual(rAutoAceite.status, 403);

      // Destinatário B aceita -> 200
      const rAceite = await fetch(`${baseUrl}/api/amizades/${amizadeId}/responder`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialB}` },
        body: JSON.stringify({ acao: 'ACEITAR' }),
      });
      assert.strictEqual(rAceite.status, 200);

      const rListaA = await fetch(`${baseUrl}/api/amizades`, {
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      const bListaA = await rListaA.json();
      assert.ok(bListaA.amigos.some((a) => a.usuario.id === usuarioSocialB.id));
    });

    await executarTeste('API 32 — CA17 (Etapa 3): Comunicado oficial notifica seguidores, aparece no Feed e presença opt-in respeita privacidade', async () => {
      // ADMIN publica comunicado no espaço 5 (seguido por Social A no teste anterior)
      const rCom = await fetch(`${baseUrl}/api/espacos/5/comunicados`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({
          titulo: 'Comunicado Teste E2E',
          conteudo: 'Horário estendido na semana de avaliações.',
          fixado: true,
        }),
      });
      assert.strictEqual(rCom.status, 201);
      const comunicadoId = (await rCom.json()).comunicado.id;
      comunicadosTemporariosIds.push(comunicadoId);

      // Social A recebeu notificação não lida e vê o comunicado no Feed
      const rNotif = await fetch(`${baseUrl}/api/notificacoes`, {
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rNotif.status, 200);
      const bNotif = await rNotif.json();
      assert.ok(bNotif.naoLidas >= 1);
      assert.ok(bNotif.notificacoes.some((n) => n.tipo === 'COMUNICADO_ESPACO'));

      const rFeed = await fetch(`${baseUrl}/api/feed`, {
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rFeed.status, 200);
      const bFeed = await rFeed.json();
      assert.ok(bFeed.itens.some((i) => i.tipoItem === 'COMUNICADO' && i.comunicado.id === comunicadoId));

      // Marca todas as notificações como lidas -> naoLidas === 0
      const rLerTodas = await fetch(`${baseUrl}/api/notificacoes/ler-todas`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual(rLerTodas.status, 200);

      const rNotifDepois = await fetch(`${baseUrl}/api/notificacoes`, {
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });
      assert.strictEqual((await rNotifDepois.json()).naoLidas, 0);

      // Presença opt-in (Social A tem visibilidadePresenca = AMIGOS e é amigo de Social B)
      const rResA = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({
          espacoId: 5,
          identificadorAssento: `Bancada Presença OptIn - ${Date.now()}`,
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(rResA.status, 201);
      const idResA = (await rResA.json()).reserva.id;
      reservasTemporariasIds.push(idResA);

      await fetch(`${baseUrl}/api/reservas/${idResA}/checkin`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${tokenSocialA}` },
      });

      // Amigo B vê presença ativa no perfil de A; visitante não vê
      const rPerfilParaAmigo = await fetch(`${baseUrl}/api/perfis/${usuarioSocialA.id}`, {
        headers: { Authorization: `Bearer ${tokenSocialB}` },
      });
      const bPerfilAmigo = await rPerfilParaAmigo.json();
      assert.ok(bPerfilAmigo.presencaAtual, 'Amigo aceito deve visualizar presença AMIGOS');
      assert.strictEqual(bPerfilAmigo.presencaAtual.espacoId, 5);

      const rPerfilVisitante = await fetch(`${baseUrl}/api/perfis/${usuarioSocialA.id}`);
      const bPerfilVisitante = await rPerfilVisitante.json();
      assert.strictEqual(bPerfilVisitante.presencaAtual, null, 'Visitante não deve ver presença restrita a AMIGOS');
    });

    await executarTeste('API 33 — CA18: Cadastro de dono de loja (PENDENTE), verificação Admin e CRUD exclusivo do proprietário', async () => {
      const sufixo = Date.now();
      // 1. Dono registra conta de estabelecimento com e-mail de contato + primeira loja
      const rRegLoja = await fetch(`${baseUrl}/api/auth/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipoConta: 'ESTABELECIMENTO',
          nome: 'Gestor Loja Teste E2E',
          email: `dono.e2e.${sufixo}@spotstudy.local`,
          emailContato: `contato.e2e.${sufixo}@spotstudy.local`,
          senha: 'Loja@123',
          estabelecimento: {
            nome: `Cafeteria E2E ${sufixo}`,
            tipo: 'CAFETERIA',
            endereco: 'Rua das Acácias, 900 - Setor E2E',
            capacidadeTotal: 10,
            horarioFuncionamento: '08:00 às 20:00',
            descricao: 'Estabelecimento criado no teste E2E para verificação administrativa.',
          },
        }),
      });
      assert.strictEqual(rRegLoja.status, 201);
      const bRegLoja = await rRegLoja.json();
      assert.strictEqual(bRegLoja.usuario.papel, 'DONO');
      assert.strictEqual(bRegLoja.usuario.statusVerificacao, 'PENDENTE');
      assert.strictEqual(bRegLoja.usuario.emailContato, `contato.e2e.${sufixo}@spotstudy.local`);
      assert.ok(bRegLoja.espacoPendente?.id);
      assert.strictEqual(bRegLoja.espacoPendente.statusModeracao, 'PENDENTE_VERIFICACAO');

      const tokenDono = bRegLoja.token;
      const donoId = bRegLoja.usuario.id;
      const lojaInicialId = bRegLoja.espacoPendente.id;
      usuariosTemporariosIds.push(donoId);
      espacosTemporariosIds.push(lojaInicialId);

      // 2. Loja pendente NÃO aparece no catálogo público, mas aparece em ?apenasMeus=true
      const rPublicoAntes = await fetch(`${baseUrl}/api/espacos`);
      const listaPublicaAntes = await rPublicoAntes.json();
      assert.ok(
        !listaPublicaAntes.some((e) => e.id === lojaInicialId),
        'Loja pendente de verificação não deve aparecer no catálogo público'
      );

      const rMeusAntes = await fetch(`${baseUrl}/api/espacos?apenasMeus=true`, {
        headers: { Authorization: `Bearer ${tokenDono}` },
      });
      const listaMeusAntes = await rMeusAntes.json();
      assert.ok(listaMeusAntes.some((e) => e.id === lojaInicialId));

      // 3. Dono pendente NÃO consegue criar/editar locais (403) e estudante NÃO consegue reservar (403)
      const rCriarPendente = await fetch(`${baseUrl}/api/espacos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDono}` },
        body: JSON.stringify({
          nome: 'Tentativa Antes de Aprovar',
          tipo: 'COWORKING',
          endereco: 'Av. Teste, 100',
          capacidadeTotal: 8,
          horarioFuncionamento: '09:00 às 18:00',
        }),
      });
      assert.strictEqual(rCriarPendente.status, 403);

      const rReservaPendente = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({
          espacoId: lojaInicialId,
          identificadorAssento: 'Mesa Pendente 01',
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(rReservaPendente.status, 403);

      // 4. ADMIN consulta verificações pendentes e aprova o dono
      const rVerifs = await fetch(`${baseUrl}/api/admin/verificacoes`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(rVerifs.status, 200);
      const bVerifs = await rVerifs.json();
      assert.ok(bVerifs.verificacoes.some((v) => v.id === donoId && v.statusVerificacao === 'PENDENTE'));

      const rAprovar = await fetch(`${baseUrl}/api/admin/verificacoes/${donoId}/aprovar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ observacao: 'Cadastro verificado no teste E2E.' }),
      });
      assert.strictEqual(rAprovar.status, 200);
      const bAprovar = await rAprovar.json();
      assert.strictEqual(bAprovar.usuario.statusVerificacao, 'APROVADO');
      assert.ok(bAprovar.espacosAtivados >= 1);

      // 5. Loja agora aparece no catálogo público; dono pode editar e publicar comunicado no próprio local
      const rPublicoDepois = await fetch(`${baseUrl}/api/espacos`);
      const listaPublicaDepois = await rPublicoDepois.json();
      assert.ok(
        listaPublicaDepois.some((e) => e.id === lojaInicialId && e.statusModeracao === 'ATIVO'),
        'Loja deve aparecer ativa no catálogo público após aprovação do Admin'
      );

      const rEditarProprio = await fetch(`${baseUrl}/api/espacos/${lojaInicialId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDono}` },
        body: JSON.stringify({
          capacidadeTotal: 15,
          emailContato: `atendimento.e2e.${sufixo}@spotstudy.local`,
        }),
      });
      assert.strictEqual(rEditarProprio.status, 200);
      const bEditado = await rEditarProprio.json();
      assert.strictEqual(bEditado.capacidadeTotal, 15);
      assert.strictEqual(bEditado.emailContato, `atendimento.e2e.${sufixo}@spotstudy.local`);

      const rComDono = await fetch(`${baseUrl}/api/espacos/${lojaInicialId}/comunicados`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDono}` },
        body: JSON.stringify({
          titulo: 'Inauguração verificada',
          conteudo: 'Tomadas USB-C disponíveis em todas as mesas.',
        }),
      });
      assert.strictEqual(rComDono.status, 201);

      // 6. Dono NÃO pode editar nem excluir espaço de terceiros (espaço 1 -> 403)
      const rEditTerceiro = await fetch(`${baseUrl}/api/espacos/1`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDono}` },
        body: JSON.stringify({ nome: 'Tentativa Invasão' }),
      });
      assert.strictEqual(rEditTerceiro.status, 403);

      const rDelTerceiro = await fetch(`${baseUrl}/api/espacos/1`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenDono}` },
      });
      assert.strictEqual(rDelTerceiro.status, 403);

      // 7. Dono verificado pode excluir seu próprio estabelecimento (200)
      const rDelProprio = await fetch(`${baseUrl}/api/espacos/${lojaInicialId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenDono}` },
      });
      assert.strictEqual(rDelProprio.status, 200);
    });

    await executarTeste('API 34 — CA19: Suspensão e banimento de estabelecimentos, cancelamento de reservas, reativação e recusa de verificação', async () => {
      const sufixo = Date.now();
      // Cria dono aprovado e estabelecimento próprio para testar moderação de estabelecimento
      const rRegDono = await fetch(`${baseUrl}/api/auth/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipoConta: 'ESTABELECIMENTO',
          nome: 'Gestor Moderação E2E',
          email: `dono.mod.${sufixo}@spotstudy.local`,
          emailContato: `mod.loja.${sufixo}@spotstudy.local`,
          senha: 'Loja@123',
          estabelecimento: {
            nome: `Espaço Moderação ${sufixo}`,
            tipo: 'COWORKING',
            endereco: 'Av. Central, 777 - Bloco Mod',
            capacidadeTotal: 8,
            horarioFuncionamento: '09:00 às 21:00',
          },
        }),
      });
      assert.strictEqual(rRegDono.status, 201);
      const bRegDono = await rRegDono.json();
      const donoId = bRegDono.usuario.id;
      const tokenDono = bRegDono.token;
      const espacoModId = bRegDono.espacoPendente.id;
      usuariosTemporariosIds.push(donoId);
      espacosTemporariosIds.push(espacoModId);

      // ADMIN aprova dono -> espaço fica ATIVO
      const rAprov = await fetch(`${baseUrl}/api/admin/verificacoes/${donoId}/aprovar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({}),
      });
      assert.strictEqual(rAprov.status, 200);

      // Estudante cria reserva ATIVA no espaço antes da punição
      const rResAntes = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialA}` },
        body: JSON.stringify({
          espacoId: espacoModId,
          identificadorAssento: `Estação Mod ${sufixo}`,
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(rResAntes.status, 201);
      const resAntesId = (await rResAntes.json()).reserva.id;
      reservasTemporariasIds.push(resAntesId);

      // 1. ADMIN suspende o estabelecimento temporariamente -> bloqueia novas reservas e edição do dono (403)
      const rSuspEsp = await fetch(`${baseUrl}/api/admin/espacos/${espacoModId}/suspender`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({
          duracaoHoras: 48,
          motivo: 'Infraestrutura divergente da anunciada no perfil.',
        }),
      });
      assert.strictEqual(rSuspEsp.status, 200);

      const rResSusp = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSocialB}` },
        body: JSON.stringify({
          espacoId: espacoModId,
          identificadorAssento: `Estação Bloqueada ${sufixo}`,
          duracaoHoras: 2,
        }),
      });
      assert.strictEqual(rResSusp.status, 403);

      const rEditSusp = await fetch(`${baseUrl}/api/espacos/${espacoModId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDono}` },
        body: JSON.stringify({ nome: 'Tentativa Edit Suspenso' }),
      });
      assert.strictEqual(rEditSusp.status, 403);

      // 2. ADMIN bane o estabelecimento -> desaparece do catálogo público, cancela reserva ATIVA e bloqueia acesso público (404)
      const rBanEsp = await fetch(`${baseUrl}/api/admin/espacos/${espacoModId}/banir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({
          motivo: 'Reincidência grave em descumprimento de reservas confirmadas.',
        }),
      });
      assert.strictEqual(rBanEsp.status, 200);
      const bBanEsp = await rBanEsp.json();
      assert.ok(bBanEsp.reservasCanceladas >= 1, 'Banimento deve cancelar reservas ATIVA pendentes');

      const rPublicoBan = await fetch(`${baseUrl}/api/espacos`);
      const listaBan = await rPublicoBan.json();
      assert.ok(!listaBan.some((e) => e.id === espacoModId), 'Estabelecimento banido não deve aparecer no catálogo público');

      const rDetalheVisitanteBan = await fetch(`${baseUrl}/api/espacos/${espacoModId}`);
      assert.strictEqual(rDetalheVisitanteBan.status, 404);

      const rAdminEspacos = await fetch(`${baseUrl}/api/admin/espacos`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(rAdminEspacos.status, 200);
      const bAdminEsp = await rAdminEspacos.json();
      assert.ok(bAdminEsp.espacos.some((e) => e.id === espacoModId && e.statusModeracao === 'BANIDO'));

      // 3. ADMIN reativa o estabelecimento e confere histórico completo (SUSPENSAO, BANIMENTO, REATIVACAO)
      const rReativEsp = await fetch(`${baseUrl}/api/admin/espacos/${espacoModId}/reativar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ motivo: 'Adequação comprovada após vistoria.' }),
      });
      assert.strictEqual(rReativEsp.status, 200);

      const rHistEsp = await fetch(`${baseUrl}/api/admin/espacos/${espacoModId}/moderacao`, {
        headers: { Authorization: `Bearer ${tokenAdmin}` },
      });
      assert.strictEqual(rHistEsp.status, 200);
      const bHistEsp = await rHistEsp.json();
      assert.ok(bHistEsp.registros.length >= 3, 'Histórico deve conter SUSPENSAO, BANIMENTO e REATIVACAO');

      // 4. Recusa de verificação de outro dono pendente
      const rRegRej = await fetch(`${baseUrl}/api/auth/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipoConta: 'ESTABELECIMENTO',
          nome: 'Gestor Recusado E2E',
          email: `dono.rej.${sufixo}@spotstudy.local`,
          emailContato: `rej.${sufixo}@spotstudy.local`,
          senha: 'Loja@123',
        }),
      });
      assert.strictEqual(rRegRej.status, 201);
      const donoRejId = (await rRegRej.json()).usuario.id;
      usuariosTemporariosIds.push(donoRejId);

      const rRej = await fetch(`${baseUrl}/api/admin/verificacoes/${donoRejId}/rejeitar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenAdmin}` },
        body: JSON.stringify({ motivo: 'Endereço comercial incompleto para validação.' }),
      });
      assert.strictEqual(rRej.status, 200);
      assert.strictEqual((await rRej.json()).usuario.statusVerificacao, 'REJEITADO');
    });

    // Limpeza dos comunicados e uploads temporários criados nos novos testes
    for (const idCom of comunicadosTemporariosIds) {
      await prisma.comunicadoEspaco.delete({ where: { id: idCom } }).catch(() => {});
    }
    for (const urlUpload of uploadsTemporarios) {
      await removerArquivoUploadLocal(urlUpload);
    }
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
