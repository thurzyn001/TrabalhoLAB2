const prisma = require('../lib/prisma');

const TIPOS_ESPACO_VALIDOS = ['BIBLIOTECA', 'CAFETERIA', 'COWORKING'];
const NIVEIS_SILENCIO_VALIDOS = ['SILENCIOSO', 'MODERADO', 'MOVIMENTADO'];
const PERCEPCOES_LOTACAO_VALIDAS = ['VAZIO', 'MODERADO', 'LOTADO'];
const CORES_SEMAFORO_VALIDAS = ['VERDE', 'AMARELO', 'VERMELHO'];
const ORDENACOES_VALIDAS = ['PADRAO', 'MENOR_LOTACAO', 'MAIS_VAGAS', 'NOME'];
const REGEX_EMAIL_CONTATO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validarEmailContatoEspaco(valor) {
  if (valor === undefined) return undefined;
  if (valor === null || String(valor).trim() === '') return null;
  const limpo = String(valor).trim().toLowerCase();
  if (limpo.length > 160 || !REGEX_EMAIL_CONTATO.test(limpo)) {
    throw criarErroDominio(
      'Informe um e-mail de contato válido para o estabelecimento (até 160 caracteres).',
      400
    );
  }
  return limpo;
}

/**
 * Reconcilia automaticamente suspensões de estabelecimentos cujo prazo já expirou (RN13).
 */
async function reconciliarSuspensoesEspacos(clienteTx = null, espacoId = null) {
  const agora = new Date();
  const where = {
    statusModeracao: 'SUSPENSO',
    suspensoAte: { lte: agora },
    ...(espacoId ? { id: Number(espacoId) } : {}),
  };
  const cliente = clienteTx || prisma;
  await cliente.espaco.updateMany({
    where,
    data: {
      statusModeracao: 'ATIVO',
      suspensoAte: null,
      motivoPunicao: null,
    },
  });
}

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

function validarPosicaoMidia(valor, campo, min, max, padrao) {
  if (valor === undefined || valor === null || valor === '') return padrao;
  const num = Math.round(Number(valor));
  if (!Number.isFinite(num) || num < min || num > max) {
    throw criarErroDominio(`O campo '${campo}' deve estar entre ${min} e ${max}.`, 400);
  }
  return num;
}

function validarUrlMidiaEspaco(url, campo) {
  if (url === null || url === '') return null;
  if (url === undefined) return undefined;
  const texto = String(url).trim();
  if (!texto) return null;
  if (texto.length > 500 || texto.includes('..')) {
    throw criarErroDominio(`URL inválida para ${campo}.`, 400);
  }
  if (texto.startsWith('/uploads/') || texto.startsWith('/images/') || /^https?:\/\//i.test(texto)) {
    return texto;
  }
  throw criarErroDominio(`URL inválida para ${campo}.`, 400);
}

function formatarAvaliacaoEspaco(av, meuId = null) {
  if (!av) return null;
  const reacoes = Array.isArray(av.reacoes) ? av.reacoes : [];
  let totalLikes = 0;
  let totalDislikes = 0;
  let minhaReacao = null;
  for (const r of reacoes) {
    if (r.tipo === 'LIKE') totalLikes += 1;
    if (r.tipo === 'DISLIKE') totalDislikes += 1;
    if (meuId && Number(r.usuarioId) === Number(meuId)) {
      minhaReacao = r.tipo;
    }
  }
  return {
    id: av.id,
    espacoId: av.espacoId,
    usuarioId: av.usuarioId ?? null,
    autor: av.autor,
    nivelBarulhoReportado: av.nivelBarulhoReportado,
    percepcaoLotacao: av.percepcaoLotacao,
    tomadasDisponiveis: av.tomadasDisponiveis,
    comentario: av.comentario,
    criadoEm: av.criadoEm,
    totalLikes,
    totalDislikes,
    saldoLikes: totalLikes - totalDislikes,
    minhaReacao,
    autorPerfil: av.usuario
      ? {
          id: av.usuario.id,
          nome: av.usuario.nome,
          username: av.usuario.username || `usuario_${av.usuario.id}`,
          avatarUrl: av.usuario.avatarUrl || null,
          avatarPosX: av.usuario.avatarPosX ?? 50,
          avatarPosY: av.usuario.avatarPosY ?? 50,
          avatarZoom: av.usuario.avatarZoom ?? 100,
        }
      : null,
  };
}

function formatarReservaParaMapaEspaco(reserva, usuarioAutenticado = null) {
  if (!reserva) return null;
  const ehAdmin = usuarioAutenticado?.papel === 'ADMIN';
  const ehTitular =
    usuarioAutenticado?.id !== undefined &&
    reserva.usuarioId !== null &&
    reserva.usuarioId !== undefined &&
    Number(usuarioAutenticado.id) === Number(reserva.usuarioId);

  if (ehAdmin || ehTitular) {
    return {
      ...reserva,
      ehMinha: ehTitular,
    };
  }

  // Privacidade estrita (RN05.3 / CA13): expõe apenas o assento ocupado para o mapa visual
  return {
    id: reserva.id,
    espacoId: reserva.espacoId,
    identificadorAssento: reserva.identificadorAssento,
    status: reserva.status,
    ehMinha: false,
  };
}

/**
 * Formata o objeto de retorno do espaço conforme o contrato da API em arquitetura.md.
 */
function formatarEspacoParaResposta(
  espaco,
  incluirDetalhes = false,
  usuarioAutenticado = null,
  amigosPorEspaco = null
) {
  const statusTempoReal = calcularStatusTempoReal(espaco);
  const meuId = usuarioAutenticado?.id ? Number(usuarioAutenticado.id) : null;

  const avaliacoesFormatadas = (espaco.avaliacoes || []).map((av) =>
    formatarAvaliacaoEspaco(av, meuId)
  );
  if (avaliacoesFormatadas.length > 0 && statusTempoReal.ultimoRelato) {
    statusTempoReal.ultimoRelato = avaliacoesFormatadas[0];
  }

  const curtidas = Array.isArray(espaco.curtidas) ? espaco.curtidas : [];
  const seguidores = Array.isArray(espaco.seguidores) ? espaco.seguidores : [];
  const comunicados = Array.isArray(espaco.comunicados) ? espaco.comunicados : [];
  const amigosAqui = amigosPorEspaco ? amigosPorEspaco.get(Number(espaco.id)) || [] : [];
  const ehAdmin = usuarioAutenticado?.papel === 'ADMIN';
  const ehDonoDoLocal =
    Boolean(meuId) &&
    espaco.donoId !== null &&
    espaco.donoId !== undefined &&
    Number(espaco.donoId) === meuId;
  const ehDonoVerificado =
    ehDonoDoLocal &&
    usuarioAutenticado?.papel === 'DONO' &&
    usuarioAutenticado?.statusVerificacao === 'APROVADO' &&
    usuarioAutenticado?.statusConta === 'ATIVA';
  const statusModeracao = espaco.statusModeracao || 'ATIVO';

  const base = {
    id: espaco.id,
    donoId: espaco.donoId ?? null,
    nome: espaco.nome,
    tipo: espaco.tipo,
    endereco: espaco.endereco,
    emailContato: espaco.emailContato || null,
    descricao: espaco.descricao,
    regrasLocal: espaco.regrasLocal || null,
    statusModeracao,
    suspensoAte: espaco.suspensoAte || null,
    motivoPunicao: espaco.motivoPunicao || null,
    punidoEm: espaco.punidoEm || null,
    podeGerenciar:
      ehAdmin || (ehDonoVerificado && statusModeracao !== 'BANIDO' && statusModeracao !== 'SUSPENSO'),
    podeExcluir: ehAdmin || ehDonoVerificado,
    dono: espaco.dono
      ? {
          id: espaco.dono.id,
          nome: espaco.dono.nome,
          username: espaco.dono.username || `usuario_${espaco.dono.id}`,
          statusVerificacao: espaco.dono.statusVerificacao || 'APROVADO',
          ...(ehAdmin || ehDonoDoLocal ? { email: espaco.dono.email } : {}),
        }
      : null,
    avatarUrl: espaco.avatarUrl || null,
    avatarPosX: Number.isFinite(espaco.avatarPosX) ? espaco.avatarPosX : 50,
    avatarPosY: Number.isFinite(espaco.avatarPosY) ? espaco.avatarPosY : 50,
    avatarZoom: Number.isFinite(espaco.avatarZoom) ? espaco.avatarZoom : 100,
    bannerUrl: espaco.bannerUrl || null,
    bannerPosX: Number.isFinite(espaco.bannerPosX) ? espaco.bannerPosX : 50,
    bannerPosY: Number.isFinite(espaco.bannerPosY) ? espaco.bannerPosY : 50,
    bannerZoom: Number.isFinite(espaco.bannerZoom) ? espaco.bannerZoom : 100,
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
    social: {
      totalCurtidas: curtidas.length,
      totalSeguidores: seguidores.length,
      euCurti: meuId ? curtidas.some((c) => Number(c.usuarioId) === meuId) : false,
      euSigo: meuId ? seguidores.some((s) => Number(s.usuarioId) === meuId) : false,
      totalComunicados: comunicados.length,
      amigosEstudandoAgora: amigosAqui,
    },
  };

  if (incluirDetalhes) {
    base.reservasAtivas = (espaco.reservas || [])
      .filter((r) => r.status === 'ATIVA' || r.status === 'EM_ANDAMENTO')
      .map((r) => formatarReservaParaMapaEspaco(r, usuarioAutenticado));
    base.avaliacoesRecentes = avaliacoesFormatadas;
    base.comunicados = comunicados;
  }

  return base;
}

async function mapearAmigosEstudandoPorEspaco(usuarioAutenticado) {
  const mapa = new Map();
  if (!usuarioAutenticado?.id) return mapa;
  const meuId = Number(usuarioAutenticado.id);

  const amizades = await prisma.amizade.findMany({
    where: {
      status: 'ACEITA',
      OR: [{ solicitanteId: meuId }, { destinatarioId: meuId }],
    },
  });

  const idsAmigos = amizades.map((a) =>
    Number(a.solicitanteId) === meuId ? Number(a.destinatarioId) : Number(a.solicitanteId)
  );
  if (idsAmigos.length === 0) return mapa;

  const reservasAtivasAmigos = await prisma.reserva.findMany({
    where: {
      usuarioId: { in: idsAmigos },
      status: 'EM_ANDAMENTO',
    },
    include: {
      usuario: {
        select: {
          id: true,
          nome: true,
          username: true,
          avatarUrl: true,
          avatarPosX: true,
          avatarPosY: true,
          avatarZoom: true,
          visibilidadePresenca: true,
        },
      },
    },
  });

  const agoraMs = Date.now();
  for (const r of reservasAtivasAmigos) {
    if (!r.usuario || new Date(r.dataHoraFimPrevista).getTime() <= agoraMs) continue;
    if (
      r.usuario.visibilidadePresenca !== 'AMIGOS' &&
      r.usuario.visibilidadePresenca !== 'PUBLICO'
    ) {
      continue;
    }
    const lista = mapa.get(Number(r.espacoId)) || [];
    if (!lista.some((a) => a.id === r.usuario.id)) {
      lista.push({
        id: r.usuario.id,
        nome: r.usuario.nome,
        username: r.usuario.username || `usuario_${r.usuario.id}`,
        avatarUrl: r.usuario.avatarUrl || null,
        avatarPosX: r.usuario.avatarPosX ?? 50,
        avatarPosY: r.usuario.avatarPosY ?? 50,
        avatarZoom: r.usuario.avatarZoom ?? 100,
      });
    }
    mapa.set(Number(r.espacoId), lista);
  }

  return mapa;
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

  const apenasMeus = String(filtros.apenasMeus || '').toLowerCase() === 'true';
  if (apenasMeus) {
    if (!usuarioAutenticado?.id) {
      return [];
    }
    where.donoId = Number(usuarioAutenticado.id);
  } else {
    where.statusModeracao = { in: ['ATIVO', 'SUSPENSO'] };
  }

  await reconciliarSuspensoesEspacos();
  await reconciliarReservasExpiradas();

  const espacos = await prisma.espaco.findMany({
    where,
    include: {
      dono: {
        select: {
          id: true,
          nome: true,
          username: true,
          email: true,
          statusVerificacao: true,
        },
      },
      reservas: {
        where: {
          status: { in: ['ATIVA', 'EM_ANDAMENTO'] },
        },
        orderBy: { criadoEm: 'desc' },
      },
      avaliacoes: {
        include: {
          reacoes: true,
          usuario: {
            select: {
              id: true,
              nome: true,
              username: true,
              avatarUrl: true,
              avatarPosX: true,
              avatarPosY: true,
              avatarZoom: true,
            },
          },
        },
        orderBy: { criadoEm: 'desc' },
        take: 10,
      },
      curtidas: true,
      seguidores: true,
      comunicados: {
        include: {
          autor: { select: { id: true, nome: true, username: true } },
        },
        orderBy: [{ fixado: 'desc' }, { criadoEm: 'desc' }],
        take: 5,
      },
    },
    orderBy: { id: 'asc' },
  });

  const amigosPorEspaco = await mapearAmigosEstudandoPorEspaco(usuarioAutenticado);

  let resultado = espacos.map((espaco) =>
    formatarEspacoParaResposta(espaco, true, usuarioAutenticado, amigosPorEspaco)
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

  await reconciliarSuspensoesEspacos(null, idNumerico);
  await reconciliarReservasExpiradas();

  const espaco = await prisma.espaco.findUnique({
    where: { id: idNumerico },
    include: {
      dono: {
        select: {
          id: true,
          nome: true,
          username: true,
          email: true,
          statusVerificacao: true,
        },
      },
      reservas: {
        where: {
          status: { in: ['ATIVA', 'EM_ANDAMENTO'] },
        },
        orderBy: { criadoEm: 'desc' },
      },
      avaliacoes: {
        include: {
          reacoes: true,
          usuario: {
            select: {
              id: true,
              nome: true,
              username: true,
              avatarUrl: true,
              avatarPosX: true,
              avatarPosY: true,
              avatarZoom: true,
            },
          },
        },
        orderBy: { criadoEm: 'desc' },
        take: 25,
      },
      curtidas: true,
      seguidores: true,
      comunicados: {
        include: {
          autor: { select: { id: true, nome: true, username: true } },
        },
        orderBy: [{ fixado: 'desc' }, { criadoEm: 'desc' }],
        take: 15,
      },
    },
  });

  if (!espaco) {
    throw criarErroDominio(`Espaço com ID ${idNumerico} não encontrado.`, 404);
  }

  const statusMod = espaco.statusModeracao || 'ATIVO';
  const ehAdmin = usuarioAutenticado?.papel === 'ADMIN';
  const ehDono =
    Boolean(usuarioAutenticado?.id) &&
    espaco.donoId !== null &&
    espaco.donoId !== undefined &&
    Number(espaco.donoId) === Number(usuarioAutenticado.id);

  if ((statusMod === 'PENDENTE_VERIFICACAO' || statusMod === 'BANIDO') && !ehAdmin && !ehDono) {
    throw criarErroDominio(`Espaço com ID ${idNumerico} não encontrado.`, 404);
  }

  const amigosPorEspaco = await mapearAmigosEstudandoPorEspaco(usuarioAutenticado);
  return formatarEspacoParaResposta(espaco, true, usuarioAutenticado, amigosPorEspaco);
}

/**
 * Cadastra um novo espaço parceiro na plataforma (ADMIN ou DONO verificado - RN05/RN07/RN13).
 */
async function criarEspaco(dados = {}, usuarioAutenticado = null) {
  const {
    nome,
    tipo,
    endereco,
    emailContato,
    descricao,
    capacidadeTotal,
    temTomadas = true,
    wifiRapido = true,
    nivelSilencioPadrao = 'SILENCIOSO',
    consumoMinimo = false,
    valorConsumoMinimo = null,
    horarioFuncionamento,
  } = dados;

  if (usuarioAutenticado && usuarioAutenticado.papel === 'DONO') {
    if (usuarioAutenticado.statusVerificacao !== 'APROVADO') {
      throw criarErroDominio(
        'Sua conta de estabelecimento precisa ser verificada por um administrador antes de cadastrar locais.',
        403
      );
    }
  }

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
  const emailContatoValidado = validarEmailContatoEspaco(emailContato);
  const regrasLocalLimpa =
    dados.regrasLocal && String(dados.regrasLocal).trim() !== ''
      ? String(dados.regrasLocal).trim().slice(0, 400)
      : null;

  const avatarUrl = validarUrlMidiaEspaco(dados.avatarUrl, 'avatar do espaço') ?? null;
  const bannerUrl = validarUrlMidiaEspaco(dados.bannerUrl, 'banner do espaço') ?? null;

  let donoIdFinal = null;
  let emailContatoFinal = emailContatoValidado ?? null;
  if (usuarioAutenticado?.papel === 'DONO') {
    donoIdFinal = Number(usuarioAutenticado.id);
    if (!emailContatoFinal) {
      emailContatoFinal = usuarioAutenticado.emailContato || usuarioAutenticado.email || null;
    }
  } else if (dados.donoId !== undefined && dados.donoId !== null && dados.donoId !== '') {
    const donoNum = Number(dados.donoId);
    if (!Number.isInteger(donoNum) || donoNum <= 0) {
      throw criarErroDominio('donoId inválido.', 400);
    }
    donoIdFinal = donoNum;
  }

  const novoEspaco = await prisma.espaco.create({
    data: {
      donoId: donoIdFinal,
      nome: nomeLimpo,
      tipo: tipoUpper,
      endereco: enderecoLimpo,
      emailContato: emailContatoFinal,
      descricao: descricaoLimpa,
      regrasLocal: regrasLocalLimpa,
      statusModeracao: 'ATIVO',
      avatarUrl,
      avatarPosX: validarPosicaoMidia(dados.avatarPosX, 'avatarPosX', 0, 100, 50),
      avatarPosY: validarPosicaoMidia(dados.avatarPosY, 'avatarPosY', 0, 100, 50),
      avatarZoom: validarPosicaoMidia(dados.avatarZoom, 'avatarZoom', 100, 200, 100),
      bannerUrl,
      bannerPosX: validarPosicaoMidia(dados.bannerPosX, 'bannerPosX', 0, 100, 50),
      bannerPosY: validarPosicaoMidia(dados.bannerPosY, 'bannerPosY', 0, 100, 50),
      bannerZoom: validarPosicaoMidia(dados.bannerZoom, 'bannerZoom', 100, 200, 100),
      capacidadeTotal: capacidadeInt,
      temTomadas: Boolean(temTomadas),
      wifiRapido: Boolean(wifiRapido),
      nivelSilencioPadrao: silencioUpper,
      consumoMinimo: Boolean(consumoMinimo),
      valorConsumoMinimo: valorConsumoValidado,
      horarioFuncionamento: horarioLimpo,
    },
    include: {
      dono: {
        select: { id: true, nome: true, username: true, email: true, statusVerificacao: true },
      },
      reservas: true,
      avaliacoes: true,
      curtidas: true,
      seguidores: true,
      comunicados: true,
    },
  });

  return formatarEspacoParaResposta(novoEspaco, true, usuarioAutenticado);
}

/**
 * Atualiza parcialmente os dados de um espaço existente (RN07 / CA08 - ADMIN ou DONO proprietário verificado).
 */
async function atualizarEspaco(id, dados = {}, usuarioAutenticado = null) {
  const idNumerico = Number(id);
  if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  await reconciliarSuspensoesEspacos(null, idNumerico);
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

  if (usuarioAutenticado && usuarioAutenticado.papel !== 'ADMIN') {
    const ehProprietario =
      usuarioAutenticado.papel === 'DONO' &&
      usuarioAutenticado.statusVerificacao === 'APROVADO' &&
      espacoAtual.donoId !== null &&
      Number(espacoAtual.donoId) === Number(usuarioAutenticado.id);

    if (!ehProprietario) {
      throw criarErroDominio(
        'Acesso negado: você só pode editar estabelecimentos vinculados à sua própria conta verificada.',
        403
      );
    }

    if (espacoAtual.statusModeracao === 'BANIDO') {
      throw criarErroDominio(
        `Este estabelecimento está banido por quebra de regras e não pode ser editado.${espacoAtual.motivoPunicao ? ` Motivo: ${espacoAtual.motivoPunicao}` : ''}`,
        403
      );
    }

    if (espacoAtual.statusModeracao === 'SUSPENSO') {
      throw criarErroDominio(
        `Este estabelecimento está suspenso temporariamente e não pode ser editado até o fim da punição.${espacoAtual.motivoPunicao ? ` Motivo: ${espacoAtual.motivoPunicao}` : ''}`,
        403
      );
    }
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

  if (dados.emailContato !== undefined) {
    dataAtualizacao.emailContato = validarEmailContatoEspaco(dados.emailContato);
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

  if (dados.regrasLocal !== undefined) {
    const regrasLimpa = String(dados.regrasLocal || '').trim();
    if (regrasLimpa.length > 400) {
      throw criarErroDominio('As regras do local devem ter no máximo 400 caracteres.', 400);
    }
    dataAtualizacao.regrasLocal = regrasLimpa || null;
  }

  const avatarEspaco = validarUrlMidiaEspaco(dados.avatarUrl, 'avatar do espaço');
  if (avatarEspaco !== undefined) dataAtualizacao.avatarUrl = avatarEspaco;

  const bannerEspaco = validarUrlMidiaEspaco(dados.bannerUrl, 'banner do espaço');
  if (bannerEspaco !== undefined) dataAtualizacao.bannerUrl = bannerEspaco;

  if (dados.avatarPosX !== undefined) {
    dataAtualizacao.avatarPosX = validarPosicaoMidia(dados.avatarPosX, 'avatarPosX', 0, 100, 50);
  }
  if (dados.avatarPosY !== undefined) {
    dataAtualizacao.avatarPosY = validarPosicaoMidia(dados.avatarPosY, 'avatarPosY', 0, 100, 50);
  }
  if (dados.avatarZoom !== undefined) {
    dataAtualizacao.avatarZoom = validarPosicaoMidia(dados.avatarZoom, 'avatarZoom', 100, 200, 100);
  }
  if (dados.bannerPosX !== undefined) {
    dataAtualizacao.bannerPosX = validarPosicaoMidia(dados.bannerPosX, 'bannerPosX', 0, 100, 50);
  }
  if (dados.bannerPosY !== undefined) {
    dataAtualizacao.bannerPosY = validarPosicaoMidia(dados.bannerPosY, 'bannerPosY', 0, 100, 50);
  }
  if (dados.bannerZoom !== undefined) {
    dataAtualizacao.bannerZoom = validarPosicaoMidia(dados.bannerZoom, 'bannerZoom', 100, 200, 100);
  }

  if (Object.keys(dataAtualizacao).length === 0) {
    throw criarErroDominio('Informe ao menos um campo válido para atualizar o espaço.', 400);
  }

  const atualizado = await prisma.espaco.update({
    where: { id: idNumerico },
    data: dataAtualizacao,
    include: {
      dono: {
        select: { id: true, nome: true, username: true, email: true, statusVerificacao: true },
      },
      reservas: {
        where: {
          status: { in: ['ATIVA', 'EM_ANDAMENTO'] },
        },
        orderBy: { criadoEm: 'desc' },
      },
      avaliacoes: {
        include: { reacoes: true, usuario: { select: { id: true, nome: true, username: true, avatarUrl: true, avatarPosX: true, avatarPosY: true, avatarZoom: true } } },
        orderBy: { criadoEm: 'desc' },
        take: 15,
      },
      curtidas: true,
      seguidores: true,
      comunicados: {
        include: { autor: { select: { id: true, nome: true, username: true } } },
        orderBy: [{ fixado: 'desc' }, { criadoEm: 'desc' }],
        take: 15,
      },
    },
  });

  return formatarEspacoParaResposta(atualizado, true, usuarioAutenticado);
}

/**
 * Remove um espaço parceiro e seus vínculos em cascata (RN07/RN13 - ADMIN ou DONO proprietário verificado).
 */
async function excluirEspaco(id, usuarioAutenticado = null) {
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

  if (usuarioAutenticado && usuarioAutenticado.papel !== 'ADMIN') {
    const ehProprietario =
      usuarioAutenticado.papel === 'DONO' &&
      usuarioAutenticado.statusVerificacao === 'APROVADO' &&
      espaco.donoId !== null &&
      Number(espaco.donoId) === Number(usuarioAutenticado.id);

    if (!ehProprietario) {
      throw criarErroDominio(
        'Acesso negado: você só pode excluir estabelecimentos vinculados à sua própria conta verificada.',
        403
      );
    }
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
  if (usuarioAutenticado && usuarioAutenticado.statusConta === 'SUSPENSA') {
    const motivo = usuarioAutenticado.motivoPunicao
      ? ` Motivo: ${usuarioAutenticado.motivoPunicao}`
      : '';
    throw criarErroDominio(
      `Sua conta está temporariamente suspensa e não pode publicar avisos.${motivo}`,
      403
    );
  }

  const idNumerico = Number(espacoId);
  if (!Number.isInteger(idNumerico) || idNumerico <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  await reconciliarSuspensoesEspacos(null, idNumerico);

  const espacoExiste = await prisma.espaco.findUnique({
    where: { id: idNumerico },
  });

  if (!espacoExiste) {
    throw criarErroDominio(`Espaço com ID ${idNumerico} não encontrado.`, 404);
  }

  if (
    espacoExiste.statusModeracao === 'BANIDO' ||
    espacoExiste.statusModeracao === 'PENDENTE_VERIFICACAO'
  ) {
    throw criarErroDominio(
      'Este estabelecimento não está disponível para receber avaliações no momento.',
      403
    );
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
  validarEmailContatoEspaco,
  reconciliarSuspensoesEspacos,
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
