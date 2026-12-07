const prisma = require('../lib/prisma');
const { criarErroDominio } = require('./espaco.service');
const {
  REGEX_USERNAME,
  sanitizarUsuarioPublico,
  reconciliarStatusContaUsuario,
} = require('./auth.service');
const { removerArquivoUploadLocal } = require('./upload.service');

const VISIBILIDADES_PRESENCA_VALIDAS = ['NINGUEM', 'AMIGOS', 'PUBLICO'];
const TIPOS_REACAO_VALIDOS = ['LIKE', 'DISLIKE', 'REMOVER'];

function validarInteiroIntervalo(valor, nomeCampo, min, max, padrao) {
  if (valor === undefined || valor === null || valor === '') return padrao;
  const num = Math.round(Number(valor));
  if (!Number.isFinite(num) || num < min || num > max) {
    throw criarErroDominio(
      `O campo '${nomeCampo}' deve estar entre ${min} e ${max}.`,
      400
    );
  }
  return num;
}

function validarUrlMidia(url, nomeCampo = 'imagem') {
  if (url === null || url === '') return null;
  if (url === undefined) return undefined;
  const texto = String(url).trim();
  if (!texto) return null;
  if (texto.length > 500) {
    throw criarErroDominio(`A URL de ${nomeCampo} é muito longa (máximo 500 caracteres).`, 400);
  }
  if (texto.startsWith('/uploads/') || texto.startsWith('/images/')) {
    if (texto.includes('..')) {
      throw criarErroDominio(`Caminho inválido para ${nomeCampo}.`, 400);
    }
    return texto;
  }
  if (/^https?:\/\//i.test(texto)) {
    return texto;
  }
  throw criarErroDominio(
    `URL inválida para ${nomeCampo}. Envie uma imagem pelo editor ou informe um endereço https:// válido.`,
    400
  );
}

function formatarAvaliacaoComReacoes(av, usuarioAutenticadoId = null) {
  const reacoes = Array.isArray(av.reacoes) ? av.reacoes : [];
  let totalLikes = 0;
  let totalDislikes = 0;
  let minhaReacao = null;

  for (const r of reacoes) {
    if (r.tipo === 'LIKE') totalLikes += 1;
    if (r.tipo === 'DISLIKE') totalDislikes += 1;
    if (usuarioAutenticadoId && Number(r.usuarioId) === Number(usuarioAutenticadoId)) {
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
    espaco: av.espaco || undefined,
  };
}

async function obterIdsAmigosAceitos(usuarioId) {
  if (!usuarioId) return new Set();
  const idNum = Number(usuarioId);
  const amizades = await prisma.amizade.findMany({
    where: {
      status: 'ACEITA',
      OR: [{ solicitanteId: idNum }, { destinatarioId: idNum }],
    },
  });
  const ids = new Set();
  for (const a of amizades) {
    ids.add(Number(a.solicitanteId) === idNum ? Number(a.destinatarioId) : Number(a.solicitanteId));
  }
  return ids;
}

function calcularBadgesUsuario({
  horasEstudadas = 0,
  totalAvisos = 0,
  likesRecebidos = 0,
  espacosVisitados = 0,
  totalAmigos = 0,
  reservasConcluidas = 0,
}) {
  const badges = [];

  if (reservasConcluidas >= 1 || horasEstudadas >= 2) {
    badges.push({
      id: 'primeiro-passo',
      titulo: 'Primeiro Passo',
      descricao: 'Concluiu sessões de estudo verificadas na plataforma.',
      icone: 'checkCircle',
      cor: 'emerald',
    });
  }
  if (totalAvisos >= 1 && likesRecebidos >= 2) {
    badges.push({
      id: 'colaborador-confiavel',
      titulo: 'Colaborador Confiável',
      descricao: 'Relatos colaborativos bem avaliados pela comunidade.',
      icone: 'sparkles',
      cor: 'indigo',
    });
  }
  if (espacosVisitados >= 2) {
    badges.push({
      id: 'explorador-espacos',
      titulo: 'Explorador de Espaços',
      descricao: 'Acompanha ou frequenta diversos locais de estudo.',
      icone: 'mapPin',
      cor: 'amber',
    });
  }
  if (horasEstudadas >= 10) {
    badges.push({
      id: 'veterano-foco',
      titulo: 'Veterano de Foco',
      descricao: 'Acumulou 10 horas ou mais em sessões de foco.',
      icone: 'clock',
      cor: 'emerald',
    });
  }
  if (totalAmigos >= 1) {
    badges.push({
      id: 'conector-comunidade',
      titulo: 'Conector da Comunidade',
      descricao: 'Conectado com colegas e grupos de estudo.',
      icone: 'users',
      cor: 'indigo',
    });
  }

  return badges;
}

async function criarNotificacaoSegura({
  usuarioId,
  tipo,
  titulo,
  mensagem,
  referenciaTipo = null,
  referenciaId = null,
}) {
  if (!usuarioId) return;
  try {
    await prisma.notificacao.create({
      data: {
        usuarioId: Number(usuarioId),
        tipo,
        titulo,
        mensagem,
        referenciaTipo,
        referenciaId: referenciaId ? Number(referenciaId) : null,
      },
    });
  } catch (erro) {
    console.warn('[WARN] Falha não bloqueante ao gravar notificação:', erro.message);
  }
}

// ============================================================================
// PERFIS DE PESSOAS (BUSCA, VISUALIZAÇÃO, EDIÇÃO, CURTIR E SEGUIR)
// ============================================================================

async function buscarPerfis(filtros = {}, usuarioAutenticado = null) {
  const busca = String(filtros.busca || '').trim();
  const where = {
    statusConta: { not: 'BANIDA' },
  };

  if (busca) {
    const termoSemArroba = busca.replace(/^@+/, '');
    where.OR = [
      { nome: { contains: termoSemArroba, mode: 'insensitive' } },
      { username: { contains: termoSemArroba, mode: 'insensitive' } },
      { bio: { contains: termoSemArroba, mode: 'insensitive' } },
      { tagsEstudo: { contains: termoSemArroba, mode: 'insensitive' } },
    ];
  }

  const usuarios = await prisma.usuario.findMany({
    where,
    include: {
      _count: {
        select: {
          reservas: true,
          avaliacoes: true,
          seguidoresUsuarios: true,
          curtidasRecebidas: true,
        },
      },
    },
    orderBy: { id: 'asc' },
    take: 40,
  });

  const meuId = usuarioAutenticado?.id ? Number(usuarioAutenticado.id) : null;
  let minhasCurtidas = new Set();
  let meusSeguidos = new Set();
  const mapaAmizade = new Map();

  if (meuId) {
    const [curtidas, seguidos, amizades] = await Promise.all([
      prisma.curtidaPerfilUsuario.findMany({ where: { autorId: meuId } }),
      prisma.seguidorUsuario.findMany({ where: { seguidorId: meuId } }),
      prisma.amizade.findMany({
        where: { OR: [{ solicitanteId: meuId }, { destinatarioId: meuId }] },
      }),
    ]);

    minhasCurtidas = new Set(curtidas.map((c) => Number(c.alvoUsuarioId)));
    meusSeguidos = new Set(seguidos.map((s) => Number(s.seguidoId)));
    for (const a of amizades) {
      const outroId = Number(a.solicitanteId) === meuId ? Number(a.destinatarioId) : Number(a.solicitanteId);
      mapaAmizade.set(outroId, {
        id: a.id,
        status: a.status,
        souSolicitante: Number(a.solicitanteId) === meuId,
      });
    }
  }

  const ehAdmin = usuarioAutenticado?.papel === 'ADMIN';

  return usuarios.map((u) => {
    const ehProprio = meuId !== null && Number(u.id) === meuId;
    const base = sanitizarUsuarioPublico(u, { incluirEmail: ehProprio || ehAdmin });
    return {
      ...base,
      relacaoComigo: {
        ehProprio,
        euCurti: minhasCurtidas.has(Number(u.id)),
        euSigo: meusSeguidos.has(Number(u.id)),
        amizade: mapaAmizade.get(Number(u.id)) || null,
      },
    };
  });
}

async function obterPerfilUsuario(identificador, usuarioAutenticado = null) {
  const texto = String(identificador || '').trim();
  if (!texto) {
    throw criarErroDominio('Identificador de perfil inválido.', 400);
  }

  let usuario = null;
  if (/^\d+$/.test(texto)) {
    usuario = await prisma.usuario.findUnique({ where: { id: Number(texto) } });
  } else {
    const userLimpo = texto.replace(/^@+/, '').toLowerCase();
    usuario = await prisma.usuario.findUnique({ where: { username: userLimpo } });
  }

  if (!usuario) {
    throw criarErroDominio('Perfil de usuário não encontrado.', 404);
  }

  usuario = await reconciliarStatusContaUsuario(usuario);

  const meuId = usuarioAutenticado?.id ? Number(usuarioAutenticado.id) : null;
  const ehProprio = meuId !== null && meuId === Number(usuario.id);
  const ehAdmin = usuarioAutenticado?.papel === 'ADMIN';

  if (usuario.statusConta === 'BANIDA' && !ehAdmin) {
    throw criarErroDominio('Este perfil está indisponível no momento.', 404);
  }

  const [
    totalCurtidas,
    totalSeguidores,
    totalSeguindo,
    amizadesAceitas,
    espacosSeguidosReg,
    avaliacoesUsuario,
    reservasUsuario,
  ] = await Promise.all([
    prisma.curtidaPerfilUsuario.count({ where: { alvoUsuarioId: usuario.id } }),
    prisma.seguidorUsuario.count({ where: { seguidoId: usuario.id } }),
    prisma.seguidorUsuario.count({ where: { seguidorId: usuario.id } }),
    prisma.amizade.findMany({
      where: {
        status: 'ACEITA',
        OR: [{ solicitanteId: usuario.id }, { destinatarioId: usuario.id }],
      },
    }),
    prisma.seguidorEspaco.findMany({
      where: { usuarioId: usuario.id },
      include: {
        espaco: {
          select: {
            id: true,
            nome: true,
            tipo: true,
            endereco: true,
            avatarUrl: true,
            bannerUrl: true,
          },
        },
      },
      orderBy: { criadoEm: 'desc' },
      take: 12,
    }),
    prisma.avaliacaoCrowdsourcing.findMany({
      where: { usuarioId: usuario.id },
      include: {
        reacoes: true,
        espaco: { select: { id: true, nome: true, tipo: true } },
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
      take: 15,
    }),
    prisma.reserva.findMany({
      where: { usuarioId: usuario.id },
      include: {
        espaco: { select: { id: true, nome: true, tipo: true } },
      },
      orderBy: { criadoEm: 'desc' },
      take: 60,
    }),
  ]);

  let euCurti = false;
  let euSigo = false;
  let amizadeComigo = null;

  if (meuId && !ehProprio) {
    const [curtida, seguimento, amizade] = await Promise.all([
      prisma.curtidaPerfilUsuario.findUnique({
        where: { autorId_alvoUsuarioId: { autorId: meuId, alvoUsuarioId: usuario.id } },
      }),
      prisma.seguidorUsuario.findUnique({
        where: { seguidorId_seguidoId: { seguidorId: meuId, seguidoId: usuario.id } },
      }),
      prisma.amizade.findFirst({
        where: {
          OR: [
            { solicitanteId: meuId, destinatarioId: usuario.id },
            { solicitanteId: usuario.id, destinatarioId: meuId },
          ],
        },
      }),
    ]);

    euCurti = Boolean(curtida);
    euSigo = Boolean(seguimento);
    if (amizade) {
      amizadeComigo = {
        id: amizade.id,
        status: amizade.status,
        souSolicitante: Number(amizade.solicitanteId) === meuId,
      };
    }
  }

  const reservasConcluidas = reservasUsuario.filter((r) => r.status === 'CONCLUIDA');
  const horasEstudadas = reservasConcluidas.reduce((acc, r) => acc + Number(r.duracaoHoras || 0), 0);
  const espacosDistintos = new Set([
    ...reservasUsuario.map((r) => r.espacoId),
    ...espacosSeguidosReg.map((s) => s.espacoId),
  ]);

  const avisosFormatados = avaliacoesUsuario.map((av) => formatarAvaliacaoComReacoes(av, meuId));
  const likesRecebidos = avisosFormatados.reduce((acc, av) => acc + av.totalLikes, 0);

  // Presença opt-in ("Estudando agora") respeitando visibilidadePresenca (RN12)
  const ehAmigoAceito = amizadeComigo?.status === 'ACEITA';
  const podeVerPresenca =
    ehProprio ||
    usuario.visibilidadePresenca === 'PUBLICO' ||
    (usuario.visibilidadePresenca === 'AMIGOS' && ehAmigoAceito);

  let presencaAtual = null;
  if (podeVerPresenca) {
    const ativaAgora = reservasUsuario.find(
      (r) =>
        r.status === 'EM_ANDAMENTO' &&
        new Date(r.dataHoraFimPrevista).getTime() > Date.now()
    );
    if (ativaAgora && ativaAgora.espaco) {
      presencaAtual = {
        espacoId: ativaAgora.espaco.id,
        espacoNome: ativaAgora.espaco.nome,
        espacoTipo: ativaAgora.espaco.tipo,
        ate: ativaAgora.dataHoraFimPrevista,
      };
    }
  }

  const badges = calcularBadgesUsuario({
    horasEstudadas,
    totalAvisos: avisosFormatados.length,
    likesRecebidos,
    espacosVisitados: espacosDistintos.size,
    totalAmigos: amizadesAceitas.length,
    reservasConcluidas: reservasConcluidas.length,
  });

  return {
    perfil: sanitizarUsuarioPublico(usuario, { incluirEmail: ehProprio || ehAdmin }),
    contadores: {
      totalCurtidas,
      totalSeguidores,
      totalSeguindo,
      totalAmigos: amizadesAceitas.length,
      totalAvisos: avisosFormatados.length,
      likesRecebidos,
      horasEstudadas,
      espacosSeguidos: espacosSeguidosReg.length,
    },
    badges,
    presencaAtual,
    relacaoComigo: {
      ehProprio,
      euCurti,
      euSigo,
      amizade: amizadeComigo,
    },
    espacosSeguidos: espacosSeguidosReg.map((s) => s.espaco).filter(Boolean),
    avisosRecentes: avisosFormatados,
  };
}

async function atualizarMeuPerfil(usuarioId, dados = {}) {
  const idNum = Number(usuarioId);
  const atual = await prisma.usuario.findUnique({ where: { id: idNum } });
  if (!atual) {
    throw criarErroDominio('Usuário não encontrado.', 404);
  }

  const updateData = {};

  if (dados.nome !== undefined) {
    const nomeLimpo = String(dados.nome || '').trim();
    if (nomeLimpo.length < 2 || nomeLimpo.length > 120) {
      throw criarErroDominio('O nome deve ter entre 2 e 120 caracteres.', 400);
    }
    updateData.nome = nomeLimpo;
  }

  if (dados.username !== undefined) {
    const userLimpo = String(dados.username || '')
      .trim()
      .replace(/^@+/, '')
      .toLowerCase();
    if (!REGEX_USERNAME.test(userLimpo)) {
      throw criarErroDominio(
        'O @username deve ter entre 3 e 28 caracteres (apenas letras minúsculas, números e _).',
        400
      );
    }
    if (userLimpo !== String(atual.username || '').toLowerCase()) {
      const conflito = await prisma.usuario.findUnique({ where: { username: userLimpo } });
      if (conflito && Number(conflito.id) !== idNum) {
        throw criarErroDominio(`O @username '@${userLimpo}' já está sendo usado por outro perfil.`, 409);
      }
    }
    updateData.username = userLimpo;
  }

  if (dados.bio !== undefined) {
    const bioLimpa = String(dados.bio || '').trim();
    if (bioLimpa.length > 240) {
      throw criarErroDominio('A descrição (bio) deve ter no máximo 240 caracteres.', 400);
    }
    updateData.bio = bioLimpa || null;
  }

  if (dados.tagsEstudo !== undefined) {
    const lista = Array.isArray(dados.tagsEstudo)
      ? dados.tagsEstudo
      : String(dados.tagsEstudo || '').split(',');
    const normalizadas = lista
      .map((t) => String(t || '').trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((t) => t.slice(0, 26));
    updateData.tagsEstudo = normalizadas.length ? normalizadas.join(',') : null;
  }

  if (dados.visibilidadePresenca !== undefined) {
    const vis = String(dados.visibilidadePresenca || '').toUpperCase().trim();
    if (!VISIBILIDADES_PRESENCA_VALIDAS.includes(vis)) {
      throw criarErroDominio(
        `visibilidadePresenca inválida. Valores permitidos: ${VISIBILIDADES_PRESENCA_VALIDAS.join(', ')}.`,
        400
      );
    }
    updateData.visibilidadePresenca = vis;
  }

  const novoAvatar = validarUrlMidia(dados.avatarUrl, 'avatar');
  if (novoAvatar !== undefined) updateData.avatarUrl = novoAvatar;

  const novoBanner = validarUrlMidia(dados.bannerUrl, 'banner');
  if (novoBanner !== undefined) updateData.bannerUrl = novoBanner;

  if (dados.avatarPosX !== undefined) {
    updateData.avatarPosX = validarInteiroIntervalo(dados.avatarPosX, 'avatarPosX', 0, 100, 50);
  }
  if (dados.avatarPosY !== undefined) {
    updateData.avatarPosY = validarInteiroIntervalo(dados.avatarPosY, 'avatarPosY', 0, 100, 50);
  }
  if (dados.avatarZoom !== undefined) {
    updateData.avatarZoom = validarInteiroIntervalo(dados.avatarZoom, 'avatarZoom', 100, 200, 100);
  }
  if (dados.bannerPosX !== undefined) {
    updateData.bannerPosX = validarInteiroIntervalo(dados.bannerPosX, 'bannerPosX', 0, 100, 50);
  }
  if (dados.bannerPosY !== undefined) {
    updateData.bannerPosY = validarInteiroIntervalo(dados.bannerPosY, 'bannerPosY', 0, 100, 50);
  }
  if (dados.bannerZoom !== undefined) {
    updateData.bannerZoom = validarInteiroIntervalo(dados.bannerZoom, 'bannerZoom', 100, 200, 100);
  }

  const atualizado = await prisma.usuario.update({
    where: { id: idNum },
    data: updateData,
  });

  // Limpa arquivos locais substituídos para não acumular imagens órfãs
  if (novoAvatar !== undefined && atual.avatarUrl && atual.avatarUrl !== novoAvatar) {
    await removerArquivoUploadLocal(atual.avatarUrl);
  }
  if (novoBanner !== undefined && atual.bannerUrl && atual.bannerUrl !== novoBanner) {
    await removerArquivoUploadLocal(atual.bannerUrl);
  }

  const completo = await obterPerfilUsuario(idNum, { ...atualizado, id: idNum });
  return {
    mensagem: 'Perfil atualizado com sucesso!',
    ...completo,
  };
}

async function alternarCurtidaPerfil(alvoUsuarioId, usuarioAutenticado) {
  const alvoId = Number(alvoUsuarioId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(alvoId) || alvoId <= 0) {
    throw criarErroDominio('ID de perfil inválido.', 400);
  }
  if (alvoId === meuId) {
    throw criarErroDominio('Você não pode curtir o próprio perfil.', 400);
  }

  const alvo = await prisma.usuario.findUnique({ where: { id: alvoId } });
  if (!alvo || alvo.statusConta === 'BANIDA') {
    throw criarErroDominio('Perfil de usuário não encontrado.', 404);
  }

  const existente = await prisma.curtidaPerfilUsuario.findUnique({
    where: { autorId_alvoUsuarioId: { autorId: meuId, alvoUsuarioId: alvoId } },
  });

  let curtiu = false;
  if (existente) {
    await prisma.curtidaPerfilUsuario.delete({
      where: { autorId_alvoUsuarioId: { autorId: meuId, alvoUsuarioId: alvoId } },
    });
    curtiu = false;
  } else {
    await prisma.curtidaPerfilUsuario.create({
      data: { autorId: meuId, alvoUsuarioId: alvoId },
    });
    curtiu = true;
    await criarNotificacaoSegura({
      usuarioId: alvoId,
      tipo: 'CURTIDA_PERFIL',
      titulo: 'Nova curtida no seu perfil',
      mensagem: `${usuarioAutenticado.nome} (@${usuarioAutenticado.username}) curtiu o seu perfil.`,
      referenciaTipo: 'USUARIO',
      referenciaId: meuId,
    });
  }

  const totalCurtidas = await prisma.curtidaPerfilUsuario.count({
    where: { alvoUsuarioId: alvoId },
  });

  return {
    mensagem: curtiu ? 'Perfil curtido!' : 'Curtida removida.',
    curtiu,
    totalCurtidas,
  };
}

async function alternarSeguirUsuario(alvoUsuarioId, usuarioAutenticado) {
  const alvoId = Number(alvoUsuarioId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(alvoId) || alvoId <= 0) {
    throw criarErroDominio('ID de perfil inválido.', 400);
  }
  if (alvoId === meuId) {
    throw criarErroDominio('Você não pode seguir o próprio perfil.', 400);
  }

  const alvo = await prisma.usuario.findUnique({ where: { id: alvoId } });
  if (!alvo || alvo.statusConta === 'BANIDA') {
    throw criarErroDominio('Perfil de usuário não encontrado.', 404);
  }

  const existente = await prisma.seguidorUsuario.findUnique({
    where: { seguidorId_seguidoId: { seguidorId: meuId, seguidoId: alvoId } },
  });

  let seguindo = false;
  if (existente) {
    await prisma.seguidorUsuario.delete({
      where: { seguidorId_seguidoId: { seguidorId: meuId, seguidoId: alvoId } },
    });
    seguindo = false;
  } else {
    await prisma.seguidorUsuario.create({
      data: { seguidorId: meuId, seguidoId: alvoId },
    });
    seguindo = true;
    await criarNotificacaoSegura({
      usuarioId: alvoId,
      tipo: 'NOVO_SEGUIDOR',
      titulo: 'Novo seguidor',
      mensagem: `${usuarioAutenticado.nome} (@${usuarioAutenticado.username}) começou a seguir você.`,
      referenciaTipo: 'USUARIO',
      referenciaId: meuId,
    });
  }

  const totalSeguidores = await prisma.seguidorUsuario.count({
    where: { seguidoId: alvoId },
  });

  return {
    mensagem: seguindo ? `Agora você segue ${alvo.nome}!` : `Você deixou de seguir ${alvo.nome}.`,
    seguindo,
    totalSeguidores,
  };
}

// ============================================================================
// CURTIDAS, SEGUIDORES E COMUNICADOS OFICIAIS DE ESTABELECIMENTOS
// ============================================================================

async function alternarCurtidaEspaco(espacoId, usuarioAutenticado) {
  const idEspaco = Number(espacoId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(idEspaco) || idEspaco <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  const espaco = await prisma.espaco.findUnique({ where: { id: idEspaco } });
  if (!espaco) {
    throw criarErroDominio(`Espaço com ID ${idEspaco} não encontrado.`, 404);
  }

  const existente = await prisma.curtidaEspaco.findUnique({
    where: { usuarioId_espacoId: { usuarioId: meuId, espacoId: idEspaco } },
  });

  let curtiu = false;
  if (existente) {
    await prisma.curtidaEspaco.delete({
      where: { usuarioId_espacoId: { usuarioId: meuId, espacoId: idEspaco } },
    });
    curtiu = false;
  } else {
    await prisma.curtidaEspaco.create({
      data: { usuarioId: meuId, espacoId: idEspaco },
    });
    curtiu = true;
  }

  const totalCurtidas = await prisma.curtidaEspaco.count({ where: { espacoId: idEspaco } });

  return {
    mensagem: curtiu ? `Você curtiu ${espaco.nome}!` : `Curtida removida de ${espaco.nome}.`,
    curtiu,
    totalCurtidas,
  };
}

async function alternarSeguirEspaco(espacoId, usuarioAutenticado) {
  const idEspaco = Number(espacoId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(idEspaco) || idEspaco <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  const espaco = await prisma.espaco.findUnique({ where: { id: idEspaco } });
  if (!espaco) {
    throw criarErroDominio(`Espaço com ID ${idEspaco} não encontrado.`, 404);
  }

  const existente = await prisma.seguidorEspaco.findUnique({
    where: { usuarioId_espacoId: { usuarioId: meuId, espacoId: idEspaco } },
  });

  let seguindo = false;
  if (existente) {
    await prisma.seguidorEspaco.delete({
      where: { usuarioId_espacoId: { usuarioId: meuId, espacoId: idEspaco } },
    });
    seguindo = false;
  } else {
    await prisma.seguidorEspaco.create({
      data: { usuarioId: meuId, espacoId: idEspaco },
    });
    seguindo = true;
  }

  const totalSeguidores = await prisma.seguidorEspaco.count({ where: { espacoId: idEspaco } });

  return {
    mensagem: seguindo
      ? `Agora você segue ${espaco.nome} e receberá novidades no feed!`
      : `Você deixou de seguir ${espaco.nome}.`,
    seguindo,
    totalSeguidores,
  };
}

async function listarComunicadosEspaco(espacoId) {
  const idEspaco = Number(espacoId);
  if (!Number.isInteger(idEspaco) || idEspaco <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  const espaco = await prisma.espaco.findUnique({ where: { id: idEspaco } });
  if (!espaco) {
    throw criarErroDominio(`Espaço com ID ${idEspaco} não encontrado.`, 404);
  }

  return prisma.comunicadoEspaco.findMany({
    where: { espacoId: idEspaco },
    include: {
      autor: { select: { id: true, nome: true, username: true } },
    },
    orderBy: [{ fixado: 'desc' }, { criadoEm: 'desc' }],
    take: 20,
  });
}

async function criarComunicadoEspaco(espacoId, dados = {}, autorAutenticado) {
  const idEspaco = Number(espacoId);
  if (!Number.isInteger(idEspaco) || idEspaco <= 0) {
    throw criarErroDominio('ID do espaço inválido.', 400);
  }

  const espaco = await prisma.espaco.findUnique({ where: { id: idEspaco } });
  if (!espaco) {
    throw criarErroDominio(`Espaço com ID ${idEspaco} não encontrado.`, 404);
  }

  if (autorAutenticado.papel !== 'ADMIN') {
    const ehProprietario =
      autorAutenticado.papel === 'DONO' &&
      autorAutenticado.statusVerificacao === 'APROVADO' &&
      espaco.donoId !== null &&
      Number(espaco.donoId) === Number(autorAutenticado.id);
    if (!ehProprietario) {
      throw criarErroDominio(
        'Acesso negado: apenas administradores ou o dono verificado deste local podem publicar comunicados oficiais.',
        403
      );
    }
    if (espaco.statusModeracao && espaco.statusModeracao !== 'ATIVO') {
      throw criarErroDominio(
        'Não é possível publicar comunicados enquanto o estabelecimento estiver suspenso, banido ou pendente de verificação.',
        403
      );
    }
  }

  const titulo = String(dados.titulo || '').trim();
  const conteudo = String(dados.conteudo || '').trim();
  if (titulo.length < 3 || titulo.length > 100) {
    throw criarErroDominio('O título do comunicado deve ter entre 3 e 100 caracteres.', 400);
  }
  if (conteudo.length < 5 || conteudo.length > 500) {
    throw criarErroDominio('O conteúdo do comunicado deve ter entre 5 e 500 caracteres.', 400);
  }

  const comunicado = await prisma.comunicadoEspaco.create({
    data: {
      espacoId: idEspaco,
      autorId: Number(autorAutenticado.id),
      titulo,
      conteudo,
      fixado: dados.fixado === undefined ? true : Boolean(dados.fixado),
    },
    include: {
      autor: { select: { id: true, nome: true, username: true } },
    },
  });

  // Notifica todos os seguidores do estabelecimento (Etapa 3)
  const seguidores = await prisma.seguidorEspaco.findMany({
    where: { espacoId: idEspaco },
  });

  for (const seg of seguidores) {
    if (Number(seg.usuarioId) === Number(autorAutenticado.id)) continue;
    await criarNotificacaoSegura({
      usuarioId: seg.usuarioId,
      tipo: 'COMUNICADO_ESPACO',
      titulo: `Comunicado de ${espaco.nome}`,
      mensagem: `${titulo}: ${conteudo.slice(0, 120)}`,
      referenciaTipo: 'ESPACO',
      referenciaId: idEspaco,
    });
  }

  return {
    mensagem: 'Comunicado oficial publicado com sucesso!',
    comunicado,
  };
}

async function excluirComunicadoEspaco(comunicadoId, usuarioAutenticado = null) {
  const idNum = Number(comunicadoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID do comunicado inválido.', 400);
  }

  const existente = await prisma.comunicadoEspaco.findUnique({
    where: { id: idNum },
    include: { espaco: { select: { id: true, donoId: true } } },
  });
  if (!existente) {
    throw criarErroDominio('Comunicado não encontrado.', 404);
  }

  if (usuarioAutenticado && usuarioAutenticado.papel !== 'ADMIN') {
    const ehProprietario =
      usuarioAutenticado.papel === 'DONO' &&
      usuarioAutenticado.statusVerificacao === 'APROVADO' &&
      existente.espaco?.donoId !== null &&
      Number(existente.espaco?.donoId) === Number(usuarioAutenticado.id);
    if (!ehProprietario) {
      throw criarErroDominio(
        'Acesso negado: apenas administradores ou o dono verificado do estabelecimento podem excluir este comunicado.',
        403
      );
    }
  }

  await prisma.comunicadoEspaco.delete({ where: { id: idNum } });
  return { mensagem: 'Comunicado removido com sucesso.', comunicadoRemovidoId: idNum };
}

// ============================================================================
// LIKES E DISLIKES EM AVISOS / CROWDSOURCING
// ============================================================================

async function reagirAvaliacao(avaliacaoId, dados = {}, usuarioAutenticado) {
  const idAv = Number(avaliacaoId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(idAv) || idAv <= 0) {
    throw criarErroDominio('ID do aviso inválido.', 400);
  }

  const tipoUpper = String(dados.tipo || '').toUpperCase().trim();
  if (!TIPOS_REACAO_VALIDOS.includes(tipoUpper)) {
    throw criarErroDominio(
      `Tipo de reação inválido. Valores aceitos: ${TIPOS_REACAO_VALIDOS.join(', ')}.`,
      400
    );
  }

  const avaliacao = await prisma.avaliacaoCrowdsourcing.findUnique({ where: { id: idAv } });
  if (!avaliacao) {
    throw criarErroDominio('Aviso colaborativo não encontrado.', 404);
  }

  const existente = await prisma.curtidaAvaliacao.findUnique({
    where: { usuarioId_avaliacaoId: { usuarioId: meuId, avaliacaoId: idAv } },
  });

  let minhaReacao = null;
  if (tipoUpper === 'REMOVER' || (existente && existente.tipo === tipoUpper)) {
    if (existente) {
      await prisma.curtidaAvaliacao.delete({
        where: { usuarioId_avaliacaoId: { usuarioId: meuId, avaliacaoId: idAv } },
      });
    }
    minhaReacao = null;
  } else if (existente) {
    await prisma.curtidaAvaliacao.update({
      where: { usuarioId_avaliacaoId: { usuarioId: meuId, avaliacaoId: idAv } },
      data: { tipo: tipoUpper },
    });
    minhaReacao = tipoUpper;
  } else {
    await prisma.curtidaAvaliacao.create({
      data: { usuarioId: meuId, avaliacaoId: idAv, tipo: tipoUpper },
    });
    minhaReacao = tipoUpper;

    if (
      tipoUpper === 'LIKE' &&
      avaliacao.usuarioId &&
      Number(avaliacao.usuarioId) !== meuId
    ) {
      await criarNotificacaoSegura({
        usuarioId: avaliacao.usuarioId,
        tipo: 'REACAO_AVISO',
        titulo: 'Seu aviso recebeu um like',
        mensagem: `${usuarioAutenticado.nome} (@${usuarioAutenticado.username}) marcou seu aviso como útil.`,
        referenciaTipo: 'ESPACO',
        referenciaId: avaliacao.espacoId,
      });
    }
  }

  const [totalLikes, totalDislikes] = await Promise.all([
    prisma.curtidaAvaliacao.count({ where: { avaliacaoId: idAv, tipo: 'LIKE' } }),
    prisma.curtidaAvaliacao.count({ where: { avaliacaoId: idAv, tipo: 'DISLIKE' } }),
  ]);

  return {
    mensagem:
      minhaReacao === 'LIKE'
        ? 'Aviso marcado como útil!'
        : minhaReacao === 'DISLIKE'
          ? 'Dislike registrado no aviso.'
          : 'Reação removida.',
    avaliacaoId: idAv,
    totalLikes,
    totalDislikes,
    saldoLikes: totalLikes - totalDislikes,
    minhaReacao,
  };
}

async function excluirAvaliacao(avaliacaoId, usuarioAutenticado) {
  const idAv = Number(avaliacaoId);
  if (!Number.isInteger(idAv) || idAv <= 0) {
    throw criarErroDominio('ID do aviso inválido.', 400);
  }

  const avaliacao = await prisma.avaliacaoCrowdsourcing.findUnique({ where: { id: idAv } });
  if (!avaliacao) {
    throw criarErroDominio('Aviso colaborativo não encontrado.', 404);
  }

  const ehAutor =
    avaliacao.usuarioId !== null &&
    Number(avaliacao.usuarioId) === Number(usuarioAutenticado.id);
  const ehAdmin = usuarioAutenticado.papel === 'ADMIN';

  if (!ehAutor && !ehAdmin) {
    throw criarErroDominio('Acesso negado: apenas o autor ou um ADMIN pode excluir este aviso.', 403);
  }

  await prisma.avaliacaoCrowdsourcing.delete({ where: { id: idAv } });
  return { mensagem: 'Aviso removido com sucesso.', avaliacaoRemovidaId: idAv };
}

// ============================================================================
// SISTEMA BILATERAL DE AMIGOS (SOLICITAR, ACEITAR, RECUSAR, REMOVER)
// ============================================================================

async function listarAmizades(usuarioAutenticado) {
  const meuId = Number(usuarioAutenticado.id);

  const registros = await prisma.amizade.findMany({
    where: {
      OR: [{ solicitanteId: meuId }, { destinatarioId: meuId }],
    },
    include: {
      solicitante: {
        select: {
          id: true,
          nome: true,
          username: true,
          bio: true,
          avatarUrl: true,
          avatarPosX: true,
          avatarPosY: true,
          avatarZoom: true,
          papel: true,
        },
      },
      destinatario: {
        select: {
          id: true,
          nome: true,
          username: true,
          bio: true,
          avatarUrl: true,
          avatarPosX: true,
          avatarPosY: true,
          avatarZoom: true,
          papel: true,
        },
      },
    },
    orderBy: { criadoEm: 'desc' },
  });

  const amigos = [];
  const pendentesRecebidas = [];
  const pendentesEnviadas = [];

  for (const reg of registros) {
    const souSolicitante = Number(reg.solicitanteId) === meuId;
    const outro = souSolicitante ? reg.destinatario : reg.solicitante;
    if (!outro) continue;

    const item = {
      amizadeId: reg.id,
      status: reg.status,
      criadoEm: reg.criadoEm,
      usuario: {
        ...outro,
        username: outro.username || `usuario_${outro.id}`,
      },
    };

    if (reg.status === 'ACEITA') {
      amigos.push(item);
    } else if (reg.status === 'PENDENTE') {
      if (souSolicitante) pendentesEnviadas.push(item);
      else pendentesRecebidas.push(item);
    }
  }

  return {
    amigos,
    pendentesRecebidas,
    pendentesEnviadas,
  };
}

async function solicitarAmizade(destinatarioId, usuarioAutenticado) {
  const destId = Number(destinatarioId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(destId) || destId <= 0) {
    throw criarErroDominio('ID do usuário destinatário inválido.', 400);
  }
  if (destId === meuId) {
    throw criarErroDominio('Você não pode enviar solicitação de amizade para si mesmo.', 400);
  }

  const destinatario = await prisma.usuario.findUnique({ where: { id: destId } });
  if (!destinatario || destinatario.statusConta === 'BANIDA') {
    throw criarErroDominio('Usuário não encontrado.', 404);
  }

  const existente = await prisma.amizade.findFirst({
    where: {
      OR: [
        { solicitanteId: meuId, destinatarioId: destId },
        { solicitanteId: destId, destinatarioId: meuId },
      ],
    },
  });

  if (existente) {
    if (existente.status === 'ACEITA') {
      throw criarErroDominio('Vocês já são amigos!', 409);
    }
    if (existente.status === 'PENDENTE') {
      throw criarErroDominio('Já existe uma solicitação de amizade pendente entre vocês.', 409);
    }
    // Se havia uma recusa antiga, remove e permite nova solicitação limpa
    await prisma.amizade.delete({ where: { id: existente.id } });
  }

  const amizade = await prisma.amizade.create({
    data: {
      solicitanteId: meuId,
      destinatarioId: destId,
      status: 'PENDENTE',
    },
  });

  await criarNotificacaoSegura({
    usuarioId: destId,
    tipo: 'AMIZADE_SOLICITACAO',
    titulo: 'Nova solicitação de amizade',
    mensagem: `${usuarioAutenticado.nome} (@${usuarioAutenticado.username}) enviou um pedido de amizade.`,
    referenciaTipo: 'USUARIO',
    referenciaId: meuId,
  });

  return {
    mensagem: `Solicitação de amizade enviada para ${destinatario.nome}!`,
    amizade,
  };
}

async function responderAmizade(amizadeId, dados = {}, usuarioAutenticado) {
  const idNum = Number(amizadeId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID da solicitação de amizade inválido.', 400);
  }

  const acao = String(dados.acao || '').toUpperCase().trim();
  if (!['ACEITAR', 'RECUSAR'].includes(acao)) {
    throw criarErroDominio("Ação inválida. Use 'ACEITAR' ou 'RECUSAR'.", 400);
  }

  const amizade = await prisma.amizade.findUnique({ where: { id: idNum } });
  if (!amizade) {
    throw criarErroDominio('Solicitação de amizade não encontrada.', 404);
  }

  if (Number(amizade.destinatarioId) !== meuId) {
    throw criarErroDominio('Apenas quem recebeu o pedido pode aceitar ou recusar.', 403);
  }

  if (amizade.status !== 'PENDENTE') {
    throw criarErroDominio('Esta solicitação de amizade já foi respondida.', 400);
  }

  const novoStatus = acao === 'ACEITAR' ? 'ACEITA' : 'RECUSADA';
  const atualizada = await prisma.amizade.update({
    where: { id: idNum },
    data: { status: novoStatus },
  });

  if (novoStatus === 'ACEITA') {
    await criarNotificacaoSegura({
      usuarioId: amizade.solicitanteId,
      tipo: 'AMIZADE_ACEITA',
      titulo: 'Pedido de amizade aceito',
      mensagem: `${usuarioAutenticado.nome} (@${usuarioAutenticado.username}) aceitou sua solicitação de amizade!`,
      referenciaTipo: 'USUARIO',
      referenciaId: meuId,
    });
  }

  return {
    mensagem:
      novoStatus === 'ACEITA'
        ? 'Amizade aceita! Agora vocês estão conectados.'
        : 'Solicitação de amizade recusada.',
    amizade: atualizada,
  };
}

async function removerAmizade(amizadeId, usuarioAutenticado) {
  const idNum = Number(amizadeId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID de amizade inválido.', 400);
  }

  const amizade = await prisma.amizade.findUnique({ where: { id: idNum } });
  if (!amizade) {
    throw criarErroDominio('Vínculo de amizade não encontrado.', 404);
  }

  if (Number(amizade.solicitanteId) !== meuId && Number(amizade.destinatarioId) !== meuId) {
    throw criarErroDominio('Acesso negado: você não participa deste vínculo de amizade.', 403);
  }

  await prisma.amizade.delete({ where: { id: idNum } });
  return {
    mensagem:
      amizade.status === 'PENDENTE'
        ? 'Solicitação de amizade cancelada.'
        : 'Amizade removida.',
  };
}

// ============================================================================
// ETAPA 3: NOTIFICAÇÕES & FEED DE ATIVIDADES DA REDE
// ============================================================================

async function listarNotificacoes(usuarioAutenticado) {
  const meuId = Number(usuarioAutenticado.id);
  const notificacoes = await prisma.notificacao.findMany({
    where: { usuarioId: meuId },
    orderBy: { criadoEm: 'desc' },
    take: 40,
  });

  const naoLidas = notificacoes.filter((n) => !n.lida).length;
  return { naoLidas, notificacoes };
}

async function marcarNotificacaoLida(notificacaoId, usuarioAutenticado) {
  const idNum = Number(notificacaoId);
  const meuId = Number(usuarioAutenticado.id);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID da notificação inválido.', 400);
  }

  const notif = await prisma.notificacao.findUnique({ where: { id: idNum } });
  if (!notif) {
    throw criarErroDominio('Notificação não encontrada.', 404);
  }
  if (Number(notif.usuarioId) !== meuId) {
    throw criarErroDominio('Acesso negado: esta notificação pertence a outro usuário.', 403);
  }

  const atualizada = await prisma.notificacao.update({
    where: { id: idNum },
    data: { lida: true },
  });

  return { mensagem: 'Notificação marcada como lida.', notificacao: atualizada };
}

async function marcarTodasNotificacoesLidas(usuarioAutenticado) {
  const meuId = Number(usuarioAutenticado.id);
  const res = await prisma.notificacao.updateMany({
    where: { usuarioId: meuId, lida: false },
    data: { lida: true },
  });
  return {
    mensagem: 'Todas as notificações foram marcadas como lidas.',
    atualizadas: res?.count || 0,
  };
}

async function obterFeedRede(usuarioAutenticado) {
  const meuId = Number(usuarioAutenticado.id);

  const [espacosSeguidos, usuariosSeguidos, amigosIds] = await Promise.all([
    prisma.seguidorEspaco.findMany({ where: { usuarioId: meuId } }),
    prisma.seguidorUsuario.findMany({ where: { seguidorId: meuId } }),
    obterIdsAmigosAceitos(meuId),
  ]);

  const espacosIds = espacosSeguidos.map((s) => Number(s.espacoId));
  const pessoasIds = Array.from(
    new Set([...usuariosSeguidos.map((s) => Number(s.seguidoId)), ...Array.from(amigosIds)])
  );

  // Comunicados oficiais dos espaços seguidos (ou todos os recentes se ainda não segue nenhum)
  const comunicados = await prisma.comunicadoEspaco.findMany({
    where: espacosIds.length > 0 ? { espacoId: { in: espacosIds } } : {},
    include: {
      espaco: { select: { id: true, nome: true, tipo: true } },
      autor: { select: { id: true, nome: true, username: true } },
    },
    orderBy: { criadoEm: 'desc' },
    take: 15,
  });

  // Avisos colaborativos dos espaços seguidos ou de amigos/pessoas seguidas
  const orAvisos = [];
  if (espacosIds.length > 0) orAvisos.push({ espacoId: { in: espacosIds } });
  if (pessoasIds.length > 0) orAvisos.push({ usuarioId: { in: pessoasIds } });

  const avaliacoes = await prisma.avaliacaoCrowdsourcing.findMany({
    where: orAvisos.length > 0 ? { OR: orAvisos } : {},
    include: {
      espaco: { select: { id: true, nome: true, tipo: true } },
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
      reacoes: true,
    },
    orderBy: { criadoEm: 'desc' },
    take: 25,
  });

  // Amigos estudando agora (opt-in estrito: AMIGOS ou PUBLICO)
  const amigosLista = Array.from(amigosIds);
  let amigosEstudandoAgora = [];
  if (amigosLista.length > 0) {
    const reservasAmigos = await prisma.reserva.findMany({
      where: {
        usuarioId: { in: amigosLista },
        status: 'EM_ANDAMENTO',
      },
      include: {
        espaco: { select: { id: true, nome: true, tipo: true } },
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
      orderBy: { criadoEm: 'desc' },
      take: 20,
    });

    const agoraMs = Date.now();
    amigosEstudandoAgora = reservasAmigos
      .filter(
        (r) =>
          r.usuario &&
          r.espaco &&
          new Date(r.dataHoraFimPrevista).getTime() > agoraMs &&
          (r.usuario.visibilidadePresenca === 'AMIGOS' ||
            r.usuario.visibilidadePresenca === 'PUBLICO')
      )
      .map((r) => ({
        usuario: {
          id: r.usuario.id,
          nome: r.usuario.nome,
          username: r.usuario.username || `usuario_${r.usuario.id}`,
          avatarUrl: r.usuario.avatarUrl || null,
          avatarPosX: r.usuario.avatarPosX ?? 50,
          avatarPosY: r.usuario.avatarPosY ?? 50,
          avatarZoom: r.usuario.avatarZoom ?? 100,
        },
        espaco: r.espaco,
        ate: r.dataHoraFimPrevista,
      }));
  }

  const itens = [
    ...comunicados.map((c) => ({
      tipoItem: 'COMUNICADO',
      id: `comunicado-${c.id}`,
      criadoEm: c.criadoEm,
      comunicado: c,
    })),
    ...avaliacoes.map((av) => ({
      tipoItem: 'AVISO',
      id: `aviso-${av.id}`,
      criadoEm: av.criadoEm,
      aviso: formatarAvaliacaoComReacoes(av, meuId),
    })),
  ].sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));

  return {
    personalizado: espacosIds.length > 0 || pessoasIds.length > 0,
    amigosEstudandoAgora,
    itens: itens.slice(0, 30),
  };
}

module.exports = {
  validarInteiroIntervalo,
  validarUrlMidia,
  formatarAvaliacaoComReacoes,
  obterIdsAmigosAceitos,
  calcularBadgesUsuario,
  buscarPerfis,
  obterPerfilUsuario,
  atualizarMeuPerfil,
  alternarCurtidaPerfil,
  alternarSeguirUsuario,
  alternarCurtidaEspaco,
  alternarSeguirEspaco,
  listarComunicadosEspaco,
  criarComunicadoEspaco,
  excluirComunicadoEspaco,
  reagirAvaliacao,
  excluirAvaliacao,
  listarAmizades,
  solicitarAmizade,
  responderAmizade,
  removerAmizade,
  listarNotificacoes,
  marcarNotificacaoLida,
  marcarTodasNotificacoesLidas,
  obterFeedRede,
};
