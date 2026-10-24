const prisma = require('../lib/prisma');

const TIPOS_ESPACO_VALIDOS = ['BIBLIOTECA', 'CAFETERIA', 'COWORKING'];
const NIVEIS_SILENCIO_VALIDOS = ['SILENCIOSO', 'MODERADO', 'MOVIMENTADO'];
const PERCEPCOES_LOTACAO_VALIDAS = ['VAZIO', 'MODERADO', 'LOTADO'];

const PESO_PERCEPCAO_LOTACAO = {
  VAZIO: 20,
  MODERADO: 65,
  LOTADO: 95,
};

/**
 * Cria um erro de domínio padronizado com código de status HTTP semântico.
 * @param {string} mensagem
 * @param {number} statusCode
 * @returns {Error}
 */
function criarErroDominio(mensagem, statusCode = 400) {
  const erro = new Error(mensagem);
  erro.statusCode = statusCode;
  return erro;
}

/**
 * Classifica o indicador do Semáforo Visual segundo a RN01 (SPEC.md):
 * - Verde (Vagas sobrando): < 60%
 * - Amarelo (Lotando): 60% a 89%
 * - Vermelho (Lotado): >= 90%
 *
 * @param {number} taxaOcupacao Percentual de 0 a 100
 */
function classificarSemaforo(taxaOcupacao) {
  if (taxaOcupacao < 60) {
    return {
      cor: 'VERDE',
      rotulo: 'Vagas sobrando',
      icone: '🟢',
    };
  }

  if (taxaOcupacao <= 89) {
    return {
      cor: 'AMARELO',
      rotulo: 'Lotando',
      icone: '🟡',
    };
  }

  return {
    cor: 'VERMELHO',
    rotulo: 'Lotado',
    icone: '🔴',
  };
}

/**
 * Calcula o status em tempo real de um espaço combinando reservas ativas
 * (ATIVA / EM_ANDAMENTO) e relatos recentes de crowdsourcing (últimas 2 horas).
 *
 * @param {object} espaco Entidade Espaco com reservas e avaliacoes carregadas
 */
function calcularStatusTempoReal(espaco) {
  const reservasAtivas = Array.isArray(espaco.reservas)
    ? espaco.reservas.filter((r) => r.status === 'ATIVA' || r.status === 'EM_ANDAMENTO')
    : [];

  const assentosOcupados = reservasAtivas.length;
  const capacidadeTotal = Math.max(1, espaco.capacidadeTotal);
  const assentosDisponiveis = Math.max(0, capacidadeTotal - assentosOcupados);

  const taxaBase = Math.min(100, Math.round((assentosOcupados / capacidadeTotal) * 100));

  // Avaliações das últimas 2 horas para calibrar percepção em tempo real
  const limiteDuasHorasAtras = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const avaliacoesRecentes = Array.isArray(espaco.avaliacoes)
    ? espaco.avaliacoes.filter((av) => new Date(av.criadoEm) >= limiteDuasHorasAtras)
    : [];

  let taxaOcupacao = taxaBase;

  if (avaliacoesRecentes.length > 0) {
    const somaPesos = avaliacoesRecentes.reduce((acc, av) => {
      const peso = PESO_PERCEPCAO_LOTACAO[av.percepcaoLotacao] ?? taxaBase;
      return acc + peso;
    }, 0);
    const mediaCrowd = somaPesos / avaliacoesRecentes.length;

    // A taxa nunca é menor que a ocupação física de reservas ativas (taxaBase),
    // mas sobe caso a comunidade reporte pico de lotação presencial sem reserva.
    const taxaPonderada = Math.round(0.6 * taxaBase + 0.4 * mediaCrowd);
    taxaOcupacao = Math.min(100, Math.max(taxaBase, taxaPonderada));
  }

  const ultimaAvaliacao =
    Array.isArray(espaco.avaliacoes) && espaco.avaliacoes.length > 0
      ? espaco.avaliacoes[0]
      : null;

  const ultimaAvaliacaoRecente =
    avaliacoesRecentes.length > 0 ? avaliacoesRecentes[0] : null;

  const nivelSilencioAtual = ultimaAvaliacaoRecente
    ? ultimaAvaliacaoRecente.nivelBarulhoReportado
    : espaco.nivelSilencioPadrao;

  const tomadasDisponiveisAgora = !espaco.temTomadas
    ? false
    : ultimaAvaliacaoRecente
      ? Boolean(ultimaAvaliacaoRecente.tomadasDisponiveis)
      : true;

  return {
    assentosOcupados,
    assentosDisponiveis,
    taxaOcupacao,
    semaforo: classificarSemaforo(taxaOcupacao),
    nivelSilencioAtual,
    tomadasDisponiveisAgora,
    ultimoRelatoEm: ultimaAvaliacao ? ultimaAvaliacao.criadoEm : null,
    ultimoRelato: ultimaAvaliacao
      ? {
          id: ultimaAvaliacao.id,
          autor: ultimaAvaliacao.autor,
          nivelBarulhoReportado: ultimaAvaliacao.nivelBarulhoReportado,
          percepcaoLotacao: ultimaAvaliacao.percepcaoLotacao,
          tomadasDisponiveis: ultimaAvaliacao.tomadasDisponiveis,
          comentario: ultimaAvaliacao.comentario,
          criadoEm: ultimaAvaliacao.criadoEm,
        }
      : null,
  };
}

/**
 * Formata o objeto de retorno do espaço conforme o contrato da API em arquitetura.md.
 */
function formatarEspacoParaResposta(espaco, incluirDetalhes = false) {
  const statusTempoReal = calcularStatusTempoReal(espaco);

  const base = {
    id: espaco.id,
    nome: espaco.nome,
    tipo: espaco.tipo,
    endereco: espaco.endereco,
    descricao: espaco.descricao,
    capacidadeTotal: espaco.capacidadeTotal,
    temTomadas: espaco.temTomadas,
    wifiRapido: espaco.wifiRapido,
    nivelSilencioPadrao: espaco.nivelSilencioPadrao,
    consumoMinimo: espaco.consumoMinimo,
    valorConsumoMinimo: espaco.valorConsumoMinimo,
    horarioFuncionamento: espaco.horarioFuncionamento,
    criadoEm: espaco.criadoEm,
    atualizadoEm: espaco.atualizadoEm,
    statusTempoReal,
  };

  if (incluirDetalhes) {
    base.reservasAtivas = (espaco.reservas || []).filter(
      (r) => r.status === 'ATIVA' || r.status === 'EM_ANDAMENTO'
    );
    base.avaliacoesRecentes = espaco.avaliacoes || [];
  }

  return base;
}

/**
 * Converte string de query param ("true" / "false") para booleano ou undefined.
 */
function parseFiltroBooleano(valor, nomeCampo) {
  if (valor === undefined || valor === null || valor === '') {
    return undefined;
  }
  const normalizado = String(valor).toLowerCase().trim();
  if (normalizado === 'true') return true;
  if (normalizado === 'false') return false;
  throw criarErroDominio(
    `O filtro '${nomeCampo}' deve receber 'true' ou 'false'. Valor recebido: '${valor}'.`,
    400
  );
}

/**
 * Lista todos os espaços aplicando os filtros inteligentes (RN02) e calculando o Semáforo (RN01).
 */
async function listarEspacos(filtros = {}) {
  const where = {};

  const temTomadas = parseFiltroBooleano(filtros.temTomadas, 'temTomadas');
  if (temTomadas !== undefined) {
    where.temTomadas = temTomadas;
  }

  const wifiRapido = parseFiltroBooleano(filtros.wifiRapido, 'wifiRapido');
  if (wifiRapido !== undefined) {
    where.wifiRapido = wifiRapido;
  }

  const consumoMinimo = parseFiltroBooleano(filtros.consumoMinimo, 'consumoMinimo');
  if (consumoMinimo !== undefined) {
    where.consumoMinimo = consumoMinimo;
  }

  if (filtros.tipo) {
    const tipoUpper = String(filtros.tipo).toUpperCase().trim();
    if (!TIPOS_ESPACO_VALIDOS.includes(tipoUpper)) {
      throw criarErroDominio(
        `Tipo de espaço inválido. Valores permitidos: ${TIPOS_ESPACO_VALIDOS.join(', ')}.`,
        400
      );
    }
    where.tipo = tipoUpper;
  }

  if (filtros.nivelSilencio) {
    const silencioUpper = String(filtros.nivelSilencio).toUpperCase().trim();
    if (!NIVEIS_SILENCIO_VALIDOS.includes(silencioUpper)) {
      throw criarErroDominio(
        `Nível de silêncio inválido. Valores permitidos: ${NIVEIS_SILENCIO_VALIDOS.join(', ')}.`,
        400
      );
    }
  }

  if (filtros.busca && String(filtros.busca).trim() !== '') {
    const termo = String(filtros.busca).trim();
    where.OR = [
      { nome: { contains: termo, mode: 'insensitive' } },
      { endereco: { contains: termo, mode: 'insensitive' } },
      { descricao: { contains: termo, mode: 'insensitive' } },
    ];
  }

  const espacos = await prisma.espaco.findMany({
    where,
    include: {
      reservas: {
        where: {
          status: { in: ['ATIVA', 'EM_ANDAMENTO'] },
        },
        orderBy: { criadoEm: 'desc' },
      },
      avaliacoes: {
        orderBy: { criadoEm: 'desc' },
        take: 10,
      },
    },
    orderBy: { id: 'asc' },
  });

  let resultado = espacos.map((espaco) => formatarEspacoParaResposta(espaco, true));

  // Filtro pelo nível de silêncio considera tanto o padrão quanto o nível atual em tempo real
  if (filtros.nivelSilencio) {
    const silencioAlvo = String(filtros.nivelSilencio).toUpperCase().trim();
    resultado = resultado.filter(
      (esp) =>
        esp.statusTempoReal.nivelSilencioAtual === silencioAlvo ||
        esp.nivelSilencioPadrao === silencioAlvo
    );
  }

  // Filtro opcional por cor do semáforo (VERDE, AMARELO, VERMELHO)
  if (filtros.corSemaforo) {
    const corAlvo = String(filtros.corSemaforo).toUpperCase().trim();
    resultado = resultado.filter((esp) => esp.statusTempoReal.semaforo.cor === corAlvo);
  }

  return resultado;
}

/**
 * Busca os detalhes completos de um espaço específico pelo ID.
 */
async function buscarEspacoPorId(id) {
  const idNumerico = Number(id);
  if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
    throw criarErroDominio('ID do espaço inválido. Informe um número inteiro positivo.', 400);
  }

  const espaco = await prisma.espaco.findUnique({
    where: { id: idNumerico },
    include: {
      reservas: {
        where: {
          status: { in: ['ATIVA', 'EM_ANDAMENTO'] },
        },
        orderBy: { criadoEm: 'desc' },
      },
      avaliacoes: {
        orderBy: { criadoEm: 'desc' },
        take: 15,
      },
    },
  });

  if (!espaco) {
    throw criarErroDominio(`Espaço com ID ${idNumerico} não encontrado.`, 404);
  }

  return formatarEspacoParaResposta(espaco, true);
}

/**
 * Cadastra um novo espaço parceiro na plataforma.
 */
async function criarEspaco(dados = {}) {
  const {
    nome,
    tipo,
    endereco,
    descricao,
    capacidadeTotal,
    temTomadas = true,
    wifiRapido = true,
    nivelSilencioPadrao = 'SILENCIOSO',
    consumoMinimo = false,
    valorConsumoMinimo = null,
    horarioFuncionamento,
  } = dados;

  if (!nome || String(nome).trim().length < 3) {
    throw criarErroDominio('O nome do espaço é obrigatório (mínimo de 3 caracteres).', 400);
  }

  if (!endereco || String(endereco).trim().length < 5) {
    throw criarErroDominio('O endereço do espaço é obrigatório.', 400);
  }

  const tipoUpper = String(tipo || '').toUpperCase().trim();
  if (!TIPOS_ESPACO_VALIDOS.includes(tipoUpper)) {
    throw criarErroDominio(
      `Tipo de espaço inválido. Valores aceitos: ${TIPOS_ESPACO_VALIDOS.join(', ')}.`,
      400
    );
  }

  const silencioUpper = String(nivelSilencioPadrao || 'SILENCIOSO').toUpperCase().trim();
  if (!NIVEIS_SILENCIO_VALIDOS.includes(silencioUpper)) {
    throw criarErroDominio(
      `Nível de silêncio padrão inválido. Valores aceitos: ${NIVEIS_SILENCIO_VALIDOS.join(', ')}.`,
      400
    );
  }

  const capacidadeInt = Number(capacidadeTotal);
  if (!Number.isInteger(capacidadeInt) || capacidadeInt <= 0) {
    throw criarErroDominio(
      'A capacidadeTotal deve ser um número inteiro maior que zero.',
      400
    );
  }

  if (!horarioFuncionamento || String(horarioFuncionamento).trim() === '') {
    throw criarErroDominio('O horário de funcionamento é obrigatório.', 400);
  }

  const novoEspaco = await prisma.espaco.create({
    data: {
      nome: String(nome).trim(),
      tipo: tipoUpper,
      endereco: String(endereco).trim(),
      descricao: descricao ? String(descricao).trim() : null,
      capacidadeTotal: capacidadeInt,
      temTomadas: Boolean(temTomadas),
      wifiRapido: Boolean(wifiRapido),
      nivelSilencioPadrao: silencioUpper,
      consumoMinimo: Boolean(consumoMinimo),
      valorConsumoMinimo:
        Boolean(consumoMinimo) && valorConsumoMinimo !== null && valorConsumoMinimo !== ''
          ? Number(valorConsumoMinimo)
          : null,
      horarioFuncionamento: String(horarioFuncionamento).trim(),
    },
    include: {
      reservas: true,
      avaliacoes: true,
    },
  });

  return formatarEspacoParaResposta(novoEspaco, true);
}

/**
 * Lista os relatos colaborativos (crowdsourcing) de um espaço específico.
 */
async function listarAvaliacoesPorEspaco(espacoId) {
  const idNumerico = Number(espacoId);
  if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  const espacoExiste = await prisma.espaco.findUnique({
    where: { id: idNumerico },
    select: { id: true, nome: true },
  });

  if (!espacoExiste) {
    throw criarErroDominio(`Espaço com ID ${idNumerico} não encontrado.`, 404);
  }

  return prisma.avaliacaoCrowdsourcing.findMany({
    where: { espacoId: idNumerico },
    orderBy: { criadoEm: 'desc' },
    take: 30,
  });
}

/**
 * Registra um novo relato colaborativo (Crowdsourcing - RN04) para um espaço
 * e retorna o relato criado acompanhado do status atualizado em tempo real.
 */
async function criarAvaliacaoCrowdsourcing(espacoId, dados = {}) {
  const idNumerico = Number(espacoId);
  if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  const espacoExiste = await prisma.espaco.findUnique({
    where: { id: idNumerico },
  });

  if (!espacoExiste) {
    throw criarErroDominio(`Espaço com ID ${idNumerico} não encontrado.`, 404);
  }

  const {
    autor,
    nivelBarulhoReportado,
    percepcaoLotacao,
    tomadasDisponiveis = true,
    comentario,
  } = dados;

  const barulhoUpper = String(nivelBarulhoReportado || '').toUpperCase().trim();
  if (!NIVEIS_SILENCIO_VALIDOS.includes(barulhoUpper)) {
    throw criarErroDominio(
      `nivelBarulhoReportado inválido. Valores aceitos: ${NIVEIS_SILENCIO_VALIDOS.join(', ')}.`,
      400
    );
  }

  const lotacaoUpper = String(percepcaoLotacao || '').toUpperCase().trim();
  if (!PERCEPCOES_LOTACAO_VALIDAS.includes(lotacaoUpper)) {
    throw criarErroDominio(
      `percepcaoLotacao inválida. Valores aceitos: ${PERCEPCOES_LOTACAO_VALIDAS.join(', ')}.`,
      400
    );
  }

  if (comentario && String(comentario).length > 280) {
    throw criarErroDominio('O comentário deve ter no máximo 280 caracteres.', 400);
  }

  const novaAvaliacao = await prisma.avaliacaoCrowdsourcing.create({
    data: {
      espacoId: idNumerico,
      autor: autor && String(autor).trim() !== '' ? String(autor).trim() : 'Estudante Anônimo',
      nivelBarulhoReportado: barulhoUpper,
      percepcaoLotacao: lotacaoUpper,
      tomadasDisponiveis: Boolean(tomadasDisponiveis),
      comentario: comentario && String(comentario).trim() !== '' ? String(comentario).trim() : null,
    },
  });

  const espacoAtualizado = await buscarEspacoPorId(idNumerico);

  return {
    avaliacao: novaAvaliacao,
    espacoAtualizado,
  };
}

module.exports = {
  criarErroDominio,
  classificarSemaforo,
  calcularStatusTempoReal,
  formatarEspacoParaResposta,
  listarEspacos,
  buscarEspacoPorId,
  criarEspaco,
  listarAvaliacoesPorEspaco,
  criarAvaliacaoCrowdsourcing,
  NIVEIS_SILENCIO_VALIDOS,
  PERCEPCOES_LOTACAO_VALIDAS,
};
