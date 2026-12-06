const assert = require('assert');
const app = require('../app');
const prisma = require('../lib/prisma');
const {
  classificarSemaforo,
  calcularStatusTempoReal,
} = require('../services/espaco.service');

console.log('==================================================================');
console.log('🧪 INICIANDO SUÍTE DE VALIDAÇÃO DOS CRITÉRIOS DE ACEITAÇÃO (SPEC.md)');
console.log('==================================================================\n');

let testesPassaram = 0;
let totalTestes = 0;

async function executarTeste(nome, fn) {
  totalTestes += 1;
  try {
    await fn();
    testesPassaram += 1;
    console.log(`✅ [PASS] ${nome}`);
  } catch (erro) {
    console.error(`❌ [FAIL] ${nome}`);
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

  try {
    await executarTeste('API 01 — GET /api/health retorna 200 OK', async () => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.status, 'OK');
    });

    await executarTeste('API 02 — GET /api/espacos lista espaços com Semáforo (🟢, 🟡, 🔴)', async () => {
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
  } finally {
    servidorTeste.close();
    await prisma.$disconnect();
  }

  console.log(
    `\n🎉 Resumo Final: ${testesPassaram}/${totalTestes} testes (Domínio + API E2E Parte 1 & Parte 2) aprovados com sucesso!`
  );
  console.log('==================================================================');
}

main();
