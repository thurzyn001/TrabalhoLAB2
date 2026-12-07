const prisma = require('../lib/prisma');

const TIPOS_ESPACO_VALIDOS = ['BIBLIOTECA', 'CAFETERIA', 'COWORKING'];
const NIVEIS_SILENCIO_VALIDOS = ['SILENCIOSO', 'MODERADO', 'MOVIMENTADO'];
const PERCEPCOES_LOTACAO_VALIDAS = ['VAZIO', 'MODERADO', 'LOTADO'];
const CORES_SEMAFORO_VALIDAS = ['VERDE', 'AMARELO', 'VERMELHO'];
const ORDENACOES_VALIDAS = ['PADRAO', 'MENOR_LOTACAO', 'MAIS_VAGAS', 'NOME'];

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
 * Mascara e-mail para privacidade de terceiros (ex.: estudante01@spotstudy.local -> es***@spotstudy.local).
 */
function mascararEmail(email) {
  if (!email || typeof email !== 'string') return '';
  const partes = email.split('@');
  if (partes.length !== 2) return '***';
  const [local, dominio] = partes;
  const prefixo = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${prefixo}***@${dominio}`;
}

/**
 * Retorna a reserva com e-mail completo apenas para o titular ou ADMIN,
 * mascarando o e-mail para visitantes e demais usuários (RN05.3 / CA11).
 */
function sanitizarReservaParaExibicao(reserva, usuarioAutenticado = null) {
  if (!reserva) return null;
  const ehAdmin = usuarioAutenticado?.papel === 'ADMIN';
  const ehTitular =
    usuarioAutenticado?.id !== undefined &&
    reserva.usuarioId !== null &&
    reserva.usuarioId !== undefined &&
    Number(usuarioAutenticado.id) === Number(reserva.usuarioId);

  if (ehAdmin || ehTitular) {
    return { ...reserva };
  }

  return {
    ...reserva,
    emailUsuario: mascararEmail(reserva.emailUsuario),
  };
}

/**
 * Valida e normaliza valorConsumoMinimo (RN07 / CA12).
 */
function parseValorConsumoMinimo(consumoMinimo, valor) {
  if (valor === null || valor === undefined || valor === '') {
    return null;
  }
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero < 0 || numero > 10000) {
    throw criarErroDominio(
      'O valorConsumoMinimo deve ser um número válido entre 0 e 10000.',
      400
    );
  }
  if (!Boolean(consumoMinimo)) {
    return null;
  }
  return Math.round(numero * 100) / 100;
}

/**
 * Reconcilia automaticamente reservas cujo bloco de horário já expirou (RN06 / CA07):
 * - Reservas EM_ANDAMENTO vencidas passam para CONCLUIDA (liberando o assento).
 * - Reservas ATIVA vencidas sem check-in passam para CANCELADA (no-show).
 */
async function reconciliarReservasExpiradas(clienteTx = null, espacoId = null) {
  const agora = new Date();
  const filtroEspaco = espacoId ? { espacoId: Number(espacoId) } : {};

  const executar = async (tx) => {
    const concluidas = await tx.reserva.updateMany({
      where: {
        ...filtroEspaco,
        status: 'EM_ANDAMENTO',
        dataHoraFimPrevista: { lte: agora },
      },
      data: {
        status: 'CONCLUIDA',
        dataHoraCheckOut: agora,
      },
    });

    const canceladas = await tx.reserva.updateMany({
      where: {
        ...filtroEspaco,
        status: 'ATIVA',
        dataHoraFimPrevista: { lte: agora },
      },
      data: {
        status: 'CANCELADA',
      },
    });

    return {
      concluidasAutomaticamente: concluidas?.count || 0,
      canceladasPorExpiracao: canceladas?.count || 0,
    };
  };

  if (clienteTx) {
    return executar(clienteTx);
  }

  return prisma.$transaction(executar);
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
      icone: 'status-verde',
    };
  }

  if (taxaOcupacao <= 89) {
    return {
      cor: 'AMARELO',
      rotulo: 'Lotando',
      icone: 'status-amarelo',
    };
  }

  return {
    cor: 'VERMELHO',
    rotulo: 'Lotado',
    icone: 'status-vermelho',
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
function formatarEspacoParaResposta(
  espaco,
  incluirDetalhes = false,
  usuarioAutenticado = null
) {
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
    base.reservasAtivas = (espaco.reservas || [])
      .filter((r) => r.status === 'ATIVA' || r.status === 'EM_ANDAMENTO')
      .map((r) => sanitizarReservaParaExibicao(r, usuarioAutenticado));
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
 * Lista todos os espaços aplicando os filtros inteligentes (RN02), ordenação (RN08)
 * e calculando o Semáforo em Tempo Real (RN01) após expirar reservas vencidas (RN06).
 */
async function listarEspacos(filtros = {}, usuarioAutenticado = null) {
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

  let corAlvo = null;
  if (filtros.corSemaforo !== undefined && filtros.corSemaforo !== '') {
    corAlvo = String(filtros.corSemaforo).toUpperCase().trim();
    if (!CORES_SEMAFORO_VALIDAS.includes(corAlvo)) {
      throw criarErroDominio(
        `Cor do semáforo inválida. Valores permitidos: ${CORES_SEMAFORO_VALIDAS.join(', ')}.`,
        400
      );
    }
  }

  let ordenacaoAlvo = 'PADRAO';
  if (filtros.ordenarPor !== undefined && filtros.ordenarPor !== '') {
    ordenacaoAlvo = String(filtros.ordenarPor).toUpperCase().trim();
    if (!ORDENACOES_VALIDAS.includes(ordenacaoAlvo)) {
      throw criarErroDominio(
        `Critério de ordenação inválido. Valores permitidos: ${ORDENACOES_VALIDAS.join(', ')}.`,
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

  await reconciliarReservasExpiradas();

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

  let resultado = espacos.map((espaco) =>
    formatarEspacoParaResposta(espaco, true, usuarioAutenticado)
  );

  // Filtro pelo nível de silêncio considera tanto o padrão quanto o nível atual em tempo real
  if (filtros.nivelSilencio) {
    const silencioAlvo = String(filtros.nivelSilencio).toUpperCase().trim();
    resultado = resultado.filter(
      (esp) =>
        esp.statusTempoReal.nivelSilencioAtual === silencioAlvo ||
        esp.nivelSilencioPadrao === silencioAlvo
    );
  }

  // Filtro por cor do semáforo (VERDE, AMARELO, VERMELHO)
  if (corAlvo) {
    resultado = resultado.filter((esp) => esp.statusTempoReal.semaforo.cor === corAlvo);
  }

  // Ordenação inteligente (RN08)
  if (ordenacaoAlvo === 'MENOR_LOTACAO') {
    resultado.sort((a, b) => {
      if (a.statusTempoReal.taxaOcupacao !== b.statusTempoReal.taxaOcupacao) {
        return a.statusTempoReal.taxaOcupacao - b.statusTempoReal.taxaOcupacao;
      }
      return b.statusTempoReal.assentosDisponiveis - a.statusTempoReal.assentosDisponiveis;
    });
  } else if (ordenacaoAlvo === 'MAIS_VAGAS') {
    resultado.sort((a, b) => {
      if (b.statusTempoReal.assentosDisponiveis !== a.statusTempoReal.assentosDisponiveis) {
        return b.statusTempoReal.assentosDisponiveis - a.statusTempoReal.assentosDisponiveis;
      }
      return a.statusTempoReal.taxaOcupacao - b.statusTempoReal.taxaOcupacao;
    });
  } else if (ordenacaoAlvo === 'NOME') {
    resultado.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  return resultado;
}

/**
 * Busca os detalhes completos de um espaço específico pelo ID.
 */
async function buscarEspacoPorId(id, usuarioAutenticado = null) {
  const idNumerico = Number(id);
  if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
    throw criarErroDominio('ID do espaço inválido. Informe um número inteiro positivo.', 400);
  }

  await reconciliarReservasExpiradas();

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

  return formatarEspacoParaResposta(espaco, true, usuarioAutenticado);
}

/**
 * Cadastra um novo espaço parceiro na plataforma (exclusivo ADMIN).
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

  const nomeLimpo = String(nome || '').trim();
  if (nomeLimpo.length < 3 || nomeLimpo.length > 120) {
    throw criarErroDominio(
      'O nome do espaço é obrigatório e deve ter entre 3 e 120 caracteres.',
      400
    );
  }

  const enderecoLimpo = String(endereco || '').trim();
  if (enderecoLimpo.length < 5 || enderecoLimpo.length > 200) {
    throw criarErroDominio(
      'O endereço do espaço é obrigatório e deve ter entre 5 e 200 caracteres.',
      400
    );
  }

  const descricaoLimpa =
    descricao && String(descricao).trim() !== '' ? String(descricao).trim() : null;
  if (descricaoLimpa && descricaoLimpa.length > 500) {
    throw criarErroDominio('A descrição do espaço deve ter no máximo 500 caracteres.', 400);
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
  if (!Number.isInteger(capacidadeInt) || capacidadeInt < 1 || capacidadeInt > 500) {
    throw criarErroDominio(
      'A capacidadeTotal deve ser um número inteiro entre 1 e 500.',
      400
    );
  }

  const horarioLimpo = String(horarioFuncionamento || '').trim();
  if (horarioLimpo === '' || horarioLimpo.length > 80) {
    throw criarErroDominio(
      'O horário de funcionamento é obrigatório (máximo de 80 caracteres).',
      400
    );
  }

  const valorConsumoValidado = parseValorConsumoMinimo(consumoMinimo, valorConsumoMinimo);

  const novoEspaco = await prisma.espaco.create({
    data: {
      nome: nomeLimpo,
      tipo: tipoUpper,
      endereco: enderecoLimpo,
      descricao: descricaoLimpa,
      capacidadeTotal: capacidadeInt,
      temTomadas: Boolean(temTomadas),
      wifiRapido: Boolean(wifiRapido),
      nivelSilencioPadrao: silencioUpper,
      consumoMinimo: Boolean(consumoMinimo),
      valorConsumoMinimo: valorConsumoValidado,
      horarioFuncionamento: horarioLimpo,
    },
    include: {
      reservas: true,
      avaliacoes: true,
    },
  });

  return formatarEspacoParaResposta(novoEspaco, true);
}

/**
 * Atualiza parcialmente os dados de um espaço existente (RN07 / CA08 - exclusivo ADMIN).
 */
async function atualizarEspaco(id, dados = {}) {
  const idNumerico = Number(id);
  if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  await reconciliarReservasExpiradas();

  const espacoAtual = await prisma.espaco.findUnique({
    where: { id: idNumerico },
    include: {
      reservas: {
        where: {
          status: { in: ['ATIVA', 'EM_ANDAMENTO'] },
        },
      },
    },
  });

  if (!espacoAtual) {
    throw criarErroDominio(`Espaço com ID ${idNumerico} não encontrado.`, 404);
  }

  const dataAtualizacao = {};

  if (dados.nome !== undefined) {
    const nomeLimpo = String(dados.nome || '').trim();
    if (nomeLimpo.length < 3 || nomeLimpo.length > 120) {
      throw criarErroDominio('O nome do espaço deve ter entre 3 e 120 caracteres.', 400);
    }
    dataAtualizacao.nome = nomeLimpo;
  }

  if (dados.endereco !== undefined) {
    const enderecoLimpo = String(dados.endereco || '').trim();
    if (enderecoLimpo.length < 5 || enderecoLimpo.length > 200) {
      throw criarErroDominio('O endereço do espaço deve ter entre 5 e 200 caracteres.', 400);
    }
    dataAtualizacao.endereco = enderecoLimpo;
  }

  if (dados.descricao !== undefined) {
    const descricaoLimpa =
      dados.descricao && String(dados.descricao).trim() !== ''
        ? String(dados.descricao).trim()
        : null;
    if (descricaoLimpa && descricaoLimpa.length > 500) {
      throw criarErroDominio('A descrição do espaço deve ter no máximo 500 caracteres.', 400);
    }
    dataAtualizacao.descricao = descricaoLimpa;
  }

  if (dados.tipo !== undefined) {
    const tipoUpper = String(dados.tipo).toUpperCase().trim();
    if (!TIPOS_ESPACO_VALIDOS.includes(tipoUpper)) {
      throw criarErroDominio(
        `Tipo de espaço inválido. Valores aceitos: ${TIPOS_ESPACO_VALIDOS.join(', ')}.`,
        400
      );
    }
    dataAtualizacao.tipo = tipoUpper;
  }

  if (dados.nivelSilencioPadrao !== undefined) {
    const silencioUpper = String(dados.nivelSilencioPadrao).toUpperCase().trim();
    if (!NIVEIS_SILENCIO_VALIDOS.includes(silencioUpper)) {
      throw criarErroDominio(
        `Nível de silêncio padrão inválido. Valores aceitos: ${NIVEIS_SILENCIO_VALIDOS.join(', ')}.`,
        400
      );
    }
    dataAtualizacao.nivelSilencioPadrao = silencioUpper;
  }

  if (dados.capacidadeTotal !== undefined) {
    const capacidadeInt = Number(dados.capacidadeTotal);
    if (!Number.isInteger(capacidadeInt) || capacidadeInt < 1 || capacidadeInt > 500) {
      throw criarErroDominio('A capacidadeTotal deve ser um número inteiro entre 1 e 500.', 400);
    }

    const ocupadosAgora = (espacoAtual.reservas || []).length;
    if (capacidadeInt < ocupadosAgora) {
      throw criarErroDominio(
        `Não é possível reduzir a capacidadeTotal para ${capacidadeInt}: há ${ocupadosAgora} assento(s) ocupado(s) por reservas ativas neste momento.`,
        400
      );
    }

    dataAtualizacao.capacidadeTotal = capacidadeInt;
  }

  if (dados.horarioFuncionamento !== undefined) {
    const horarioLimpo = String(dados.horarioFuncionamento || '').trim();
    if (horarioLimpo === '' || horarioLimpo.length > 80) {
      throw criarErroDominio(
        'O horário de funcionamento não pode ficar vazio (máximo de 80 caracteres).',
        400
      );
    }
    dataAtualizacao.horarioFuncionamento = horarioLimpo;
  }

  if (dados.temTomadas !== undefined) {
    dataAtualizacao.temTomadas = Boolean(dados.temTomadas);
  }

  if (dados.wifiRapido !== undefined) {
    dataAtualizacao.wifiRapido = Boolean(dados.wifiRapido);
  }

  if (dados.consumoMinimo !== undefined) {
    dataAtualizacao.consumoMinimo = Boolean(dados.consumoMinimo);
    if (!dataAtualizacao.consumoMinimo) {
      dataAtualizacao.valorConsumoMinimo = null;
    }
  }

  if (dados.valorConsumoMinimo !== undefined) {
    const exigeConsumo =
      dataAtualizacao.consumoMinimo !== undefined
        ? dataAtualizacao.consumoMinimo
        : espacoAtual.consumoMinimo;

    dataAtualizacao.valorConsumoMinimo = parseValorConsumoMinimo(
      exigeConsumo,
      dados.valorConsumoMinimo
    );
  }

  if (Object.keys(dataAtualizacao).length === 0) {
    throw criarErroDominio('Informe ao menos um campo válido para atualizar o espaço.', 400);
  }

  const atualizado = await prisma.espaco.update({
    where: { id: idNumerico },
    data: dataAtualizacao,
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

  return formatarEspacoParaResposta(atualizado, true);
}

/**
 * Remove um espaço parceiro e seus vínculos em cascata (RN07 - exclusivo ADMIN).
 */
async function excluirEspaco(id) {
  const idNumerico = Number(id);
  if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  const espaco = await prisma.espaco.findUnique({
    where: { id: idNumerico },
  });

  if (!espaco) {
    throw criarErroDominio(`Espaço com ID ${idNumerico} não encontrado.`, 404);
  }

  await prisma.espaco.delete({
    where: { id: idNumerico },
  });

  return {
    mensagem: `Espaço '${espaco.nome}' removido com sucesso.`,
    espacoRemovidoId: idNumerico,
  };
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
async function criarAvaliacaoCrowdsourcing(espacoId, dados = {}, usuarioAutenticado = null) {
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

  const autorResolvido =
    autor && String(autor).trim() !== ''
      ? String(autor).trim()
      : usuarioAutenticado?.nome || 'Estudante Anônimo';

  if (autorResolvido.length > 120) {
    throw criarErroDominio('O nome do autor deve ter no máximo 120 caracteres.', 400);
  }

  const novaAvaliacao = await prisma.avaliacaoCrowdsourcing.create({
    data: {
      espacoId: idNumerico,
      usuarioId: usuarioAutenticado?.id ? Number(usuarioAutenticado.id) : null,
      autor: autorResolvido,
      nivelBarulhoReportado: barulhoUpper,
      percepcaoLotacao: lotacaoUpper,
      tomadasDisponiveis: Boolean(tomadasDisponiveis),
      comentario: comentario && String(comentario).trim() !== '' ? String(comentario).trim() : null,
    },
  });

  const espacoAtualizado = await buscarEspacoPorId(idNumerico, usuarioAutenticado);

  return {
    avaliacao: novaAvaliacao,
    espacoAtualizado,
  };
}

module.exports = {
  criarErroDominio,
  mascararEmail,
  sanitizarReservaParaExibicao,
  parseValorConsumoMinimo,
  reconciliarReservasExpiradas,
  classificarSemaforo,
  calcularStatusTempoReal,
  formatarEspacoParaResposta,
  listarEspacos,
  buscarEspacoPorId,
  criarEspaco,
  atualizarEspaco,
  excluirEspaco,
  listarAvaliacoesPorEspaco,
  criarAvaliacaoCrowdsourcing,
  NIVEIS_SILENCIO_VALIDOS,
  PERCEPCOES_LOTACAO_VALIDAS,
  CORES_SEMAFORO_VALIDAS,
  ORDENACOES_VALIDAS,
};
