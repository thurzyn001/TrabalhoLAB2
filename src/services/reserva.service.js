const prisma = require('../lib/prisma');
const {
  criarErroDominio,
  sanitizarReservaParaExibicao,
  reconciliarSuspensoesEspacos,
  reconciliarReservasExpiradas,
  buscarEspacoPorId,
  NIVEIS_SILENCIO_VALIDOS,
  PERCEPCOES_LOTACAO_VALIDAS,
} = require('./espaco.service');
const { formatarDataPtBr } = require('./auth.service');

const STATUS_RESERVA_VALIDOS = ['ATIVA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA'];
const DURACOES_PERMITIDAS_HORAS = [2, 3, 4];

/**
 * Calcula o tempo restante em minutos para reservas ativas (RN06).
 */
function enriquecerReservaComTempoRestante(reserva) {
  if (!reserva) return null;
  const ativaOuEmAndamento =
    reserva.status === 'ATIVA' || reserva.status === 'EM_ANDAMENTO';

  let tempoRestanteMinutos = 0;
  if (ativaOuEmAndamento && reserva.dataHoraFimPrevista) {
    const diffMs = new Date(reserva.dataHoraFimPrevista).getTime() - Date.now();
    tempoRestanteMinutos = Math.max(0, Math.ceil(diffMs / 60000));
  }

  return {
    ...reserva,
    tempoRestanteMinutos,
  };
}

/**
 * Garante o controle estrito de propriedade e papel nas mutações de reserva (RN05.3 / CA11):
 * - Qualquer mutação exige autenticação válida (401);
 * - Check-in e Check-out (com avaliação opcional) são exclusivos do titular da reserva;
 * - ADMIN pode cancelar reservas de terceiros ou sem titular (usuarioId null), mas recebe 403
 *   caso tente realizar check-in ou check-out/avaliação em reserva que não seja sua.
 */
function validarPermissaoMutacaoReserva(reserva, usuarioAutenticado, tipoAcao = 'GERAL') {
  if (!usuarioAutenticado) {
    throw criarErroDominio(
      'Autenticação obrigatória. Faça login para realizar check-in, check-out ou cancelar reservas.',
      401
    );
  }

  const ehTitular =
    reserva.usuarioId !== null &&
    reserva.usuarioId !== undefined &&
    Number(usuarioAutenticado.id) === Number(reserva.usuarioId);

  if (ehTitular) {
    return;
  }

  if (usuarioAutenticado.papel === 'ADMIN') {
    if (tipoAcao === 'CANCELAR') {
      return;
    }
    throw criarErroDominio(
      'Acesso negado: administradores podem apenas cancelar reservas de outros usuários; check-in, check-out e avaliação são exclusivos do titular.',
      403
    );
  }

  if (reserva.usuarioId === null || reserva.usuarioId === undefined) {
    throw criarErroDominio(
      'Acesso negado: reservas sem titular vinculado só podem ser canceladas por administradores.',
      403
    );
  }

  throw criarErroDominio(
    'Acesso negado: você só pode realizar check-in, check-out ou cancelamento nas suas próprias reservas.',
    403
  );
}

/**
 * Lista reservas com privacidade estrita (RN05.3 / CA13):
 * - Visitante deslogado: retorna [] (não expõe reservas de ninguém);
 * - USUARIO comum: enxerga EXCLUSIVAMENTE as próprias reservas (usuarioId === seu id);
 * - ADMIN: enxerga TODAS as reservas com e-mail completo sem censura (com filtro opcional apenasMinhas).
 */
async function listarReservas(filtros = {}, usuarioAutenticado = null) {
  await reconciliarReservasExpiradas();

  if (!usuarioAutenticado) {
    return [];
  }

  const ehAdmin = usuarioAutenticado.papel === 'ADMIN';
  const where = {};

  if (!ehAdmin) {
    where.usuarioId = Number(usuarioAutenticado.id);
  } else if (String(filtros.apenasMinhas || '').toLowerCase() === 'true') {
    where.usuarioId = Number(usuarioAutenticado.id);
  }

  if (filtros.espacoId !== undefined && filtros.espacoId !== '') {
    const espacoIdNum = Number(filtros.espacoId);
    if (!Number.isInteger(espacoIdNum) || espacoIdNum <= 0) {
      throw criarErroDominio('O filtro espacoId deve ser um número inteiro positivo.', 400);
    }
    where.espacoId = espacoIdNum;
  }

  if (filtros.status) {
    const statusUpper = String(filtros.status).toUpperCase().trim();
    if (statusUpper === 'ATIVAS_AGORA') {
      where.status = { in: ['ATIVA', 'EM_ANDAMENTO'] };
    } else if (STATUS_RESERVA_VALIDOS.includes(statusUpper)) {
      where.status = statusUpper;
    } else {
      throw criarErroDominio(
        `Status de reserva inválido. Valores permitidos: ${STATUS_RESERVA_VALIDOS.join(', ')} ou ATIVAS_AGORA.`,
        400
      );
    }
  }

  if (ehAdmin && filtros.emailUsuario && String(filtros.emailUsuario).trim() !== '') {
    where.emailUsuario = {
      contains: String(filtros.emailUsuario).trim(),
      mode: 'insensitive',
    };
  }

  const reservas = await prisma.reserva.findMany({
    where,
    include: {
      espaco: {
        select: {
          id: true,
          nome: true,
          tipo: true,
          endereco: true,
          horarioFuncionamento: true,
        },
      },
    },
    orderBy: { criadoEm: 'desc' },
    take: 80,
  });

  return reservas.map((r) =>
    sanitizarReservaParaExibicao(enriquecerReservaComTempoRestante(r), usuarioAutenticado)
  );
}

/**
 * Cria uma nova Reserva Rápida de Assento/Bancada (RN03, RN05 & CA10):
 * - Bloco estrito de 2, 3 ou 4 horas;
 * - Lock transacional no espaço (FOR UPDATE) + índice parcial único de assento ativo;
 * - Expiração automática prévia de reservas vencidas (RN06);
 * - Bloqueia overbooking se o espaço estiver 100% ocupado;
 * - Bloqueia colisão no mesmo identificadorAssento no mesmo espaço.
 */
async function criarReserva(dados = {}, usuarioAutenticado = null) {
  if (!usuarioAutenticado) {
    throw criarErroDominio(
      'Autenticação obrigatória. Faça login para reservar um assento.',
      401
    );
  }

  const {
    espacoId,
    nomeUsuario,
    emailUsuario,
    identificadorAssento,
    duracaoHoras,
  } = dados;

  const espacoIdNum = Number(espacoId);
  if (!Number.isInteger(espacoIdNum) || espacoIdNum <= 0) {
    throw criarErroDominio('O campo espacoId é obrigatório e deve ser um inteiro positivo.', 400);
  }

  const nomeResolvido =
    nomeUsuario && String(nomeUsuario).trim() !== ''
      ? String(nomeUsuario).trim()
      : usuarioAutenticado?.nome || '';

  const emailResolvido =
    emailUsuario && String(emailUsuario).trim() !== ''
      ? String(emailUsuario).trim()
      : usuarioAutenticado?.email || '';

  if (!nomeResolvido || nomeResolvido.length < 2 || nomeResolvido.length > 120) {
    throw criarErroDominio(
      'O nome do estudante/profissional é obrigatório (entre 2 e 120 caracteres).',
      400
    );
  }

  if (!emailResolvido || emailResolvido.length < 3 || emailResolvido.length > 160) {
    throw criarErroDominio(
      'O e-mail ou matrícula do usuário é obrigatório (entre 3 e 160 caracteres).',
      400
    );
  }

  const assentoLimpo = String(identificadorAssento || '').trim();
  if (assentoLimpo.length < 2 || assentoLimpo.length > 80) {
    throw criarErroDominio(
      'A identificação do assento/posição na bancada é obrigatória (entre 2 e 80 caracteres, ex: Bancada A - Assento 04).',
      400
    );
  }

  const duracaoInt = Number(duracaoHoras);
  if (!Number.isInteger(duracaoInt) || !DURACOES_PERMITIDAS_HORAS.includes(duracaoInt)) {
    throw criarErroDominio(
      'A duração da reserva rápida deve ser obrigatoriamente um bloco de 2, 3 ou 4 horas.',
      400
    );
  }

  let novaReserva;
  try {
    novaReserva = await prisma.$transaction(async (tx) => {
      // Lock pessimista por linha no espaço no PostgreSQL para serializar reservas concorrentes (CA10)
      await tx.$queryRaw`SELECT id FROM espacos WHERE id = ${espacoIdNum} FOR UPDATE`;

      await reconciliarSuspensoesEspacos(tx, espacoIdNum);
      await reconciliarReservasExpiradas(tx, espacoIdNum);

      const espaco = await tx.espaco.findUnique({
        where: { id: espacoIdNum },
        include: {
          reservas: {
            where: {
              status: { in: ['ATIVA', 'EM_ANDAMENTO'] },
            },
          },
        },
      });

      if (!espaco) {
        throw criarErroDominio(`Espaço com ID ${espacoIdNum} não encontrado.`, 404);
      }

      if (espaco.statusModeracao === 'PENDENTE_VERIFICACAO') {
        throw criarErroDominio(
          'Este estabelecimento ainda aguarda verificação administrativa e não aceita reservas no momento.',
          403
        );
      }

      if (espaco.statusModeracao === 'BANIDO') {
        const motivo = espaco.motivoPunicao ? ` Motivo: ${espaco.motivoPunicao}` : '';
        throw criarErroDominio(
          `Este estabelecimento foi banido por quebra de regras e não aceita reservas.${motivo}`,
          403
        );
      }

      if (espaco.statusModeracao === 'SUSPENSO') {
        const prazo = espaco.suspensoAte ? ` até ${formatarDataPtBr(espaco.suspensoAte)}` : '';
        const motivo = espaco.motivoPunicao ? ` Motivo: ${espaco.motivoPunicao}` : '';
        throw criarErroDominio(
          `Este estabelecimento está temporariamente suspenso${prazo} e não aceita novas reservas.${motivo}`,
          403
        );
      }

      const reservasAtivas = espaco.reservas || [];

      // Regra CA03: Bloqueio de Lotação Máxima (Overbooking Zero)
      if (reservasAtivas.length >= espaco.capacidadeTotal) {
        throw criarErroDominio(
          `O espaço '${espaco.nome}' atingiu 100% da capacidade (${espaco.capacidadeTotal} assentos ocupados). Não há vagas disponíveis no momento.`,
          400
        );
      }

      // Verifica se o assento específico já está reservado/ocupado neste espaço
      const assentoNormalizado = assentoLimpo.toLowerCase();
      const assentoEmUso = reservasAtivas.some(
        (r) => r.identificadorAssento.trim().toLowerCase() === assentoNormalizado
      );

      if (assentoEmUso) {
        throw criarErroDominio(
          `O assento/posição '${assentoLimpo}' já está ocupado ou reservado neste espaço. Escolha outra posição.`,
          409
        );
      }

      const agora = new Date();
      const dataHoraFimPrevista = new Date(agora.getTime() + duracaoInt * 60 * 60 * 1000);

      return tx.reserva.create({
        data: {
          espacoId: espacoIdNum,
          usuarioId: usuarioAutenticado?.id ? Number(usuarioAutenticado.id) : null,
          nomeUsuario: nomeResolvido,
          emailUsuario: emailResolvido,
          identificadorAssento: assentoLimpo,
          duracaoHoras: duracaoInt,
          status: 'ATIVA',
          dataHoraInicio: agora,
          dataHoraFimPrevista,
        },
        include: {
          espaco: {
            select: {
              id: true,
              nome: true,
              tipo: true,
            },
          },
        },
      });
    });
  } catch (erro) {
    if (erro?.code === 'P2002') {
      throw criarErroDominio(
        `O assento/posição '${assentoLimpo}' acabou de ser reservado por outro usuário.`,
        409
      );
    }
    throw erro;
  }

  const espacoAtualizado = await buscarEspacoPorId(espacoIdNum, usuarioAutenticado);

  return {
    mensagem: 'Reserva de assento garantida com sucesso!',
    reserva: sanitizarReservaParaExibicao(
      enriquecerReservaComTempoRestante(novaReserva),
      usuarioAutenticado
    ),
    espacoAtualizado,
  };
}

/**
 * Realiza o Check-in do usuário no assento reservado (ATIVA -> EM_ANDAMENTO).
 */
async function realizarCheckIn(reservaId, usuarioAutenticado = null) {
  const idNum = Number(reservaId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID da reserva inválido.', 400);
  }

  await reconciliarReservasExpiradas();

  const reserva = await prisma.reserva.findUnique({
    where: { id: idNum },
  });

  if (!reserva) {
    throw criarErroDominio(`Reserva com ID ${idNum} não encontrada.`, 404);
  }

  validarPermissaoMutacaoReserva(reserva, usuarioAutenticado, 'CHECKIN');

  if (reserva.status !== 'ATIVA') {
    throw criarErroDominio(
      `Não é possível realizar check-in: a reserva está com status '${reserva.status}' (esperado: 'ATIVA').`,
      400
    );
  }

  const reservaAtualizada = await prisma.reserva.update({
    where: { id: idNum },
    data: {
      status: 'EM_ANDAMENTO',
      dataHoraCheckIn: new Date(),
    },
    include: {
      espaco: {
        select: { id: true, nome: true, tipo: true },
      },
    },
  });

  const espacoAtualizado = await buscarEspacoPorId(reserva.espacoId, usuarioAutenticado);

  return {
    mensagem: 'Check-in realizado com sucesso! Bons estudos/trabalho.',
    reserva: sanitizarReservaParaExibicao(
      enriquecerReservaComTempoRestante(reservaAtualizada),
      usuarioAutenticado
    ),
    espacoAtualizado,
  };
}

/**
 * Realiza o Check-out da reserva (ATIVA ou EM_ANDAMENTO -> CONCLUIDA),
 * liberando imediatamente o assento e salvando opcionalmente a avaliação
 * colaborativa (Crowdsourcing) em transação atômica.
 */
async function realizarCheckOut(reservaId, corpoRequisicao = {}, usuarioAutenticado = null) {
  const idNum = Number(reservaId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID da reserva inválido.', 400);
  }

  const reserva = await prisma.reserva.findUnique({
    where: { id: idNum },
  });

  if (!reserva) {
    throw criarErroDominio(`Reserva com ID ${idNum} não encontrada.`, 404);
  }

  validarPermissaoMutacaoReserva(reserva, usuarioAutenticado, 'CHECKOUT');

  if (reserva.status !== 'ATIVA' && reserva.status !== 'EM_ANDAMENTO') {
    throw criarErroDominio(
      `Não é possível realizar check-out: a reserva já está '${reserva.status}'.`,
      400
    );
  }

  // Suporta receber { avaliacao: { ... } } ou os campos diretamente no body
  const dadosAvaliacao =
    corpoRequisicao.avaliacao ||
    (corpoRequisicao.nivelBarulhoReportado || corpoRequisicao.percepcaoLotacao
      ? corpoRequisicao
      : null);

  let dadosAvaliacaoValidados = null;

  if (dadosAvaliacao) {
    const barulhoUpper = String(dadosAvaliacao.nivelBarulhoReportado || '')
      .toUpperCase()
      .trim();
    const lotacaoUpper = String(dadosAvaliacao.percepcaoLotacao || '')
      .toUpperCase()
      .trim();

    if (!NIVEIS_SILENCIO_VALIDOS.includes(barulhoUpper)) {
      throw criarErroDominio(
        `nivelBarulhoReportado inválido na avaliação de check-out. Valores aceitos: ${NIVEIS_SILENCIO_VALIDOS.join(', ')}.`,
        400
      );
    }

    if (!PERCEPCOES_LOTACAO_VALIDAS.includes(lotacaoUpper)) {
      throw criarErroDominio(
        `percepcaoLotacao inválida na avaliação de check-out. Valores aceitos: ${PERCEPCOES_LOTACAO_VALIDAS.join(', ')}.`,
        400
      );
    }

    dadosAvaliacaoValidados = {
      espacoId: reserva.espacoId,
      usuarioId: usuarioAutenticado?.id
        ? Number(usuarioAutenticado.id)
        : reserva.usuarioId ?? null,
      autor: usuarioAutenticado?.nome || reserva.nomeUsuario,
      nivelBarulhoReportado: barulhoUpper,
      percepcaoLotacao: lotacaoUpper,
      tomadasDisponiveis:
        dadosAvaliacao.tomadasDisponiveis !== undefined
          ? Boolean(dadosAvaliacao.tomadasDisponiveis)
          : true,
      comentario:
        dadosAvaliacao.comentario && String(dadosAvaliacao.comentario).trim() !== ''
          ? String(dadosAvaliacao.comentario).trim().slice(0, 280)
          : null,
    };
  }

  const agora = new Date();
  let reservaConcluida;
  let avaliacaoCriada = null;

  if (dadosAvaliacaoValidados) {
    const [reservaTransacao, avaliacaoTransacao] = await prisma.$transaction(async (tx) => {
      const atualizada = await tx.reserva.update({
        where: { id: idNum },
        data: {
          status: 'CONCLUIDA',
          dataHoraCheckIn: reserva.dataHoraCheckIn || agora,
          dataHoraCheckOut: agora,
        },
        include: {
          espaco: { select: { id: true, nome: true, tipo: true } },
        },
      });
      const criada = await tx.avaliacaoCrowdsourcing.create({
        data: dadosAvaliacaoValidados,
      });
      return [atualizada, criada];
    });

    reservaConcluida = reservaTransacao;
    avaliacaoCriada = avaliacaoTransacao;
  } else {
    reservaConcluida = await prisma.reserva.update({
      where: { id: idNum },
      data: {
        status: 'CONCLUIDA',
        dataHoraCheckIn: reserva.dataHoraCheckIn || agora,
        dataHoraCheckOut: agora,
      },
      include: {
        espaco: { select: { id: true, nome: true, tipo: true } },
      },
    });
  }

  const espacoAtualizado = await buscarEspacoPorId(reserva.espacoId, usuarioAutenticado);

  return {
    mensagem: avaliacaoCriada
      ? 'Check-out concluído e relato colaborativo registrado! A vaga foi liberada.'
      : 'Check-out concluído com sucesso! A vaga foi liberada.',
    reserva: sanitizarReservaParaExibicao(
      enriquecerReservaComTempoRestante(reservaConcluida),
      usuarioAutenticado
    ),
    avaliacaoCriada,
    espacoAtualizado,
  };
}

/**
 * Cancela uma reserva ativa/em andamento, liberando imediatamente o assento.
 */
async function cancelarReserva(reservaId, usuarioAutenticado = null) {
  const idNum = Number(reservaId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID da reserva inválido.', 400);
  }

  const reserva = await prisma.reserva.findUnique({
    where: { id: idNum },
  });

  if (!reserva) {
    throw criarErroDominio(`Reserva com ID ${idNum} não encontrada.`, 404);
  }

  validarPermissaoMutacaoReserva(reserva, usuarioAutenticado, 'CANCELAR');

  if (reserva.status === 'CONCLUIDA' || reserva.status === 'CANCELADA') {
    throw criarErroDominio(
      `Não é possível cancelar uma reserva que já está '${reserva.status}'.`,
      400
    );
  }

  const reservaCancelada = await prisma.reserva.update({
    where: { id: idNum },
    data: {
      status: 'CANCELADA',
    },
    include: {
      espaco: { select: { id: true, nome: true, tipo: true } },
    },
  });

  const espacoAtualizado = await buscarEspacoPorId(reserva.espacoId, usuarioAutenticado);

  return {
    mensagem: 'Reserva cancelada com sucesso. O assento foi liberado.',
    reserva: sanitizarReservaParaExibicao(
      enriquecerReservaComTempoRestante(reservaCancelada),
      usuarioAutenticado
    ),
    espacoAtualizado,
  };
}

module.exports = {
  enriquecerReservaComTempoRestante,
  listarReservas,
  criarReserva,
  realizarCheckIn,
  realizarCheckOut,
  cancelarReserva,
};
