const assert = require('assert');
const app = require('../app');
const {
  classificarSemaforo,
  calcularStatusTempoReal,
} = require('../services/espaco.service');

console.log('==================================================================');
console.log('🧪 INICIANDO SUÍTE DE VALIDAÇÃO DOS CRITÉRIOS DE ACEITAÇÃO (SPEC.md)');
console.log('==================================================================\n');

let testesPassaram = 0;

async function executarTeste(nome, fn) {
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
  // 2. TESTES END-TO-END DA API RESTFUL (HTTP STATUS 200, 201, 400, 404)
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

    await executarTeste('API 04 — CA02: POST /api/reservas com duracaoHoras = 5 deve rejeitar com 400 Bad Request', async () => {
      const res = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacoId: 1,
          nomeUsuario: 'Teste Duracao Invalida',
          emailUsuario: 'teste@unifacvest.edu.br',
          identificadorAssento: 'Bancada Teste 99',
          duracaoHoras: 5,
        }),
      });
      assert.strictEqual(res.status, 400);
      const body = await res.json();
      assert.strictEqual(body.erro, true);
    });

    let idReservaCriada = null;

    await executarTeste('API 05 — UC03: POST /api/reservas com bloco de 3 horas cria reserva (201 Created)', async () => {
      const res = await fetch(`${baseUrl}/api/reservas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacoId: 1,
          nomeUsuario: 'Estudante Teste E2E',
          emailUsuario: 'e2e@unifacvest.edu.br',
          identificadorAssento: 'Bancada E2E - Assento 10',
          duracaoHoras: 3,
        }),
      });
      assert.strictEqual(res.status, 201);
      const body = await res.json();
      assert.strictEqual(body.reserva.status, 'ATIVA');
      assert.strictEqual(body.reserva.duracaoHoras, 3);
      idReservaCriada = body.reserva.id;
    });

    await executarTeste('API 06 — UC04: PATCH /api/reservas/:id/checkin altera status para EM_ANDAMENTO (200 OK)', async () => {
      const res = await fetch(`${baseUrl}/api/reservas/${idReservaCriada}/checkin`, {
        method: 'PATCH',
      });
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.reserva.status, 'EM_ANDAMENTO');
    });

    await executarTeste('API 07 — CA04 & RN04: PATCH /api/reservas/:id/checkout libera vaga e salva avaliação crowdsourcing (200 OK)', async () => {
      const res = await fetch(`${baseUrl}/api/reservas/${idReservaCriada}/checkout`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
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
  } finally {
    servidorTeste.close();
  }

  console.log(`\n🎉 Resumo Final: ${testesPassaram}/12 testes (Domínio + API E2E) aprovados com sucesso!`);
  console.log('==================================================================');
}

main();
