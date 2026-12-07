const prisma = require('../lib/prisma');
const {
  criarErroDominio,
  reconciliarSuspensoesEspacos,
  reconciliarReservasExpiradas,
} = require('./espaco.service');
const {
  sanitizarUsuarioPublico,
  formatarDataPtBr,
} = require('./auth.service');

function validarMotivoPunicao(motivo, obrigatorio = true) {
  const limpo = String(motivo || '').trim();
  if (obrigatorio && (limpo.length < 5 || limpo.length > 300)) {
    throw criarErroDominio(
      'Informe um motivo claro para a ação de moderação (entre 5 e 300 caracteres).',
      400
    );
  }
  if (!obrigatorio && limpo.length > 300) {
    throw criarErroDominio('O motivo deve ter no máximo 300 caracteres.', 400);
  }
  return limpo || 'Reativação administrativa da conta.';
}

async function validarAlvoModeracao(usuarioAlvoId, adminAutenticado) {
  const idNum = Number(usuarioAlvoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID de usuário inválido.', 400);
  }

  if (idNum === Number(adminAutenticado.id)) {
    throw criarErroDominio(
      'Você não pode aplicar suspensão ou banimento na própria conta.',
      400
    );
  }

  const alvo = await prisma.usuario.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Usuário com ID ${idNum} não encontrado.`, 404);
  }

  if (alvo.papel === 'ADMIN') {
    const adminsAtivos = await prisma.usuario.count({
      where: { papel: 'ADMIN', statusConta: 'ATIVA' },
    });
    if (adminsAtivos <= 1 && alvo.statusConta === 'ATIVA') {
      throw criarErroDominio(
        'Não é permitido suspender ou banir o último administrador ativo da plataforma.',
        400
      );
    }
  }

  return alvo;
}

/**
 * Suspende temporariamente uma conta por quebra de regra (ADMIN - RN09).
 */
async function suspenderUsuario(usuarioAlvoId, dados = {}, adminAutenticado) {
  const alvo = await validarAlvoModeracao(usuarioAlvoId, adminAutenticado);
  const motivo = validarMotivoPunicao(dados.motivo, true);

  let dataFim = null;
  if (dados.suspensoAte) {
    const parsed = new Date(dados.suspensoAte);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      throw criarErroDominio('A data final da suspensão deve estar no futuro.', 400);
    }
    dataFim = parsed;
  } else {
    const horas = Number(dados.duracaoHoras ?? 24);
    if (!Number.isFinite(horas) || horas < 1 || horas > 8760) {
      throw criarErroDominio(
        'A duração da suspensão deve estar entre 1 hora e 8760 horas (365 dias).',
        400
      );
    }
    dataFim = new Date(Date.now() + horas * 60 * 60 * 1000);
  }

  const agora = new Date();

  const atualizado = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.update({
      where: { id: alvo.id },
      data: {
        statusConta: 'SUSPENSA',
        suspensoAte: dataFim,
        motivoPunicao: motivo,
        punidoPorId: Number(adminAutenticado.id),
        punidoEm: agora,
      },
    });

    await tx.registroModeracao.create({
      data: {
        usuarioAlvoId: alvo.id,
        adminId: Number(adminAutenticado.id),
        acao: 'SUSPENSAO',
        motivo,
        expiraEm: dataFim,
      },
    });

    await tx.notificacao.create({
      data: {
        usuarioId: alvo.id,
        tipo: 'MODERACAO_CONTA',
        titulo: 'Conta suspensa temporariamente',
        mensagem: `Sua conta foi suspensa até ${formatarDataPtBr(dataFim)}. Motivo: ${motivo}`,
        referenciaTipo: 'MODERACAO',
        referenciaId: alvo.id,
      },
    });

    return u;
  });

  return {
    mensagem: `Conta de ${alvo.nome} suspensa até ${formatarDataPtBr(dataFim)}.`,
    usuario: sanitizarUsuarioPublico(atualizado, { incluirEmail: true }),
  };
}

/**
 * Bane permanentemente uma conta por quebra grave de regras (ADMIN - RN09).
 */
async function banirUsuario(usuarioAlvoId, dados = {}, adminAutenticado) {
  const alvo = await validarAlvoModeracao(usuarioAlvoId, adminAutenticado);
  const motivo = validarMotivoPunicao(dados.motivo, true);
  const agora = new Date();

  const atualizado = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.update({
      where: { id: alvo.id },
      data: {
        statusConta: 'BANIDA',
        suspensoAte: null,
        motivoPunicao: motivo,
        punidoPorId: Number(adminAutenticado.id),
        punidoEm: agora,
      },
    });

    await tx.registroModeracao.create({
      data: {
        usuarioAlvoId: alvo.id,
        adminId: Number(adminAutenticado.id),
        acao: 'BANIMENTO',
        motivo,
        expiraEm: null,
      },
    });

    await tx.notificacao.create({
      data: {
        usuarioId: alvo.id,
        tipo: 'MODERACAO_CONTA',
        titulo: 'Conta banida permanentemente',
        mensagem: `Sua conta foi banida por quebra de regras. Motivo: ${motivo}`,
        referenciaTipo: 'MODERACAO',
        referenciaId: alvo.id,
      },
    });

    return u;
  });

  return {
    mensagem: `Conta de ${alvo.nome} banida permanentemente.`,
    usuario: sanitizarUsuarioPublico(atualizado, { incluirEmail: true }),
  };
}

/**
 * Reativa uma conta suspensa ou banida (ADMIN - RN09).
 */
async function reativarUsuario(usuarioAlvoId, dados = {}, adminAutenticado) {
  const idNum = Number(usuarioAlvoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID de usuário inválido.', 400);
  }

  const alvo = await prisma.usuario.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Usuário com ID ${idNum} não encontrado.`, 404);
  }

  const motivo = validarMotivoPunicao(dados.motivo, false);

  const atualizado = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.update({
      where: { id: alvo.id },
      data: {
        statusConta: 'ATIVA',
        suspensoAte: null,
        motivoPunicao: null,
      },
    });

    await tx.registroModeracao.create({
      data: {
        usuarioAlvoId: alvo.id,
        adminId: Number(adminAutenticado.id),
        acao: 'REATIVACAO',
        motivo,
        expiraEm: null,
      },
    });

    await tx.notificacao.create({
      data: {
        usuarioId: alvo.id,
        tipo: 'MODERACAO_CONTA',
        titulo: 'Conta reativada',
        mensagem: `Sua conta foi reativada pela administração. Observação: ${motivo}`,
        referenciaTipo: 'MODERACAO',
        referenciaId: alvo.id,
      },
    });

    return u;
  });

  return {
    mensagem: `Conta de ${alvo.nome} reativada com sucesso.`,
    usuario: sanitizarUsuarioPublico(atualizado, { incluirEmail: true }),
  };
}

/**
 * Lista o histórico de moderação de um usuário (exclusivo ADMIN).
 */
async function listarHistoricoModeracao(usuarioAlvoId) {
  const idNum = Number(usuarioAlvoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID de usuário inválido.', 400);
  }

  const alvo = await prisma.usuario.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Usuário com ID ${idNum} não encontrado.`, 404);
  }

  const registros = await prisma.registroModeracao.findMany({
    where: { usuarioAlvoId: idNum },
    include: {
      admin: {
        select: { id: true, nome: true, username: true },
      },
    },
    orderBy: { criadoEm: 'desc' },
    take: 30,
  });

  return {
    usuario: sanitizarUsuarioPublico(alvo, { incluirEmail: true }),
    registros,
  };
}

// ============================================================================
// VERIFICAÇÃO DE DONOS DE ESTABELECIMENTO (ADMIN - RN13)
// ============================================================================

async function listarVerificacoesDonos() {
  const donos = await prisma.usuario.findMany({
    where: { papel: 'DONO' },
    include: {
      espacosProprios: {
        select: {
          id: true,
          nome: true,
          tipo: true,
          endereco: true,
          emailContato: true,
          capacidadeTotal: true,
          horarioFuncionamento: true,
          statusModeracao: true,
          criadoEm: true,
        },
      },
      _count: {
        select: {
          espacosProprios: true,
          reservas: true,
          avaliacoes: true,
        },
      },
    },
    orderBy: { criadoEm: 'desc' },
  });

  const prioridade = { PENDENTE: 0, REJEITADO: 1, APROVADO: 2 };
  const ordenados = donos
    .map((d) => ({
      ...sanitizarUsuarioPublico(d, { incluirEmail: true }),
      espacosProprios: d.espacosProprios || [],
    }))
    .sort((a, b) => (prioridade[a.statusVerificacao] ?? 9) - (prioridade[b.statusVerificacao] ?? 9));

  return {
    resumo: {
      pendentes: ordenados.filter((d) => d.statusVerificacao === 'PENDENTE').length,
      aprovados: ordenados.filter((d) => d.statusVerificacao === 'APROVADO').length,
      rejeitados: ordenados.filter((d) => d.statusVerificacao === 'REJEITADO').length,
    },
    verificacoes: ordenados,
  };
}

async function aprovarVerificacaoDono(usuarioId, dados = {}, adminAutenticado) {
  const idNum = Number(usuarioId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID do dono de estabelecimento inválido.', 400);
  }

  const alvo = await prisma.usuario.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Conta com ID ${idNum} não encontrada.`, 404);
  }

  if (alvo.papel !== 'DONO') {
    throw criarErroDominio(
      'Apenas contas de estabelecimento (DONO) passam por aprovação de verificação.',
      400
    );
  }

  const agora = new Date();
  const observacao = String(dados.observacao || '').trim().slice(0, 240);

  const { usuarioAtualizado, espacosAtivados } = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.update({
      where: { id: alvo.id },
      data: {
        statusVerificacao: 'APROVADO',
        verificadoEm: agora,
        verificadoPorId: Number(adminAutenticado.id),
        motivoRejeicao: null,
      },
    });

    const ativados = await tx.espaco.updateMany({
      where: {
        donoId: alvo.id,
        statusModeracao: 'PENDENTE_VERIFICACAO',
      },
      data: {
        statusModeracao: 'ATIVO',
      },
    });

    await tx.notificacao.create({
      data: {
        usuarioId: alvo.id,
        tipo: 'VERIFICACAO_CONTA',
        titulo: 'Estabelecimento verificado e aprovado!',
        mensagem: `Sua conta de dono foi aprovada pela administração. Agora você pode cadastrar, editar e gerenciar seus locais.${observacao ? ` Observação: ${observacao}` : ''}`,
        referenciaTipo: 'VERIFICACAO',
        referenciaId: alvo.id,
      },
    });

    return { usuarioAtualizado: u, espacosAtivados: ativados?.count || 0 };
  });

  return {
    mensagem: `Conta de estabelecimento de ${alvo.nome} verificada e aprovada!${espacosAtivados > 0 ? ` ${espacosAtivados} local(is) pendente(s) publicado(s).` : ''}`,
    espacosAtivados,
    usuario: sanitizarUsuarioPublico(usuarioAtualizado, { incluirEmail: true }),
  };
}

async function rejeitarVerificacaoDono(usuarioId, dados = {}, adminAutenticado) {
  const idNum = Number(usuarioId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID do dono de estabelecimento inválido.', 400);
  }

  const alvo = await prisma.usuario.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Conta com ID ${idNum} não encontrada.`, 404);
  }

  if (alvo.papel !== 'DONO') {
    throw criarErroDominio(
      'Apenas contas de estabelecimento (DONO) passam por verificação administrativa.',
      400
    );
  }

  const motivo = validarMotivoPunicao(dados.motivo, true);

  const atualizado = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.update({
      where: { id: alvo.id },
      data: {
        statusVerificacao: 'REJEITADO',
        verificadoEm: null,
        verificadoPorId: Number(adminAutenticado.id),
        motivoRejeicao: motivo,
      },
    });

    await tx.notificacao.create({
      data: {
        usuarioId: alvo.id,
        tipo: 'VERIFICACAO_CONTA',
        titulo: 'Verificação de estabelecimento recusada',
        mensagem: `Sua solicitação de conta de estabelecimento não foi aprovada. Motivo: ${motivo}`,
        referenciaTipo: 'VERIFICACAO',
        referenciaId: alvo.id,
      },
    });

    return u;
  });

  return {
    mensagem: `Verificação de ${alvo.nome} recusada.`,
    usuario: sanitizarUsuarioPublico(atualizado, { incluirEmail: true }),
  };
}

// ============================================================================
// MODERAÇÃO DE ESTABELECIMENTOS: SUSPENSÃO, BANIMENTO E REATIVAÇÃO (RN13)
// ============================================================================

async function listarEspacosModeracao() {
  await reconciliarSuspensoesEspacos();
  await reconciliarReservasExpiradas();

  const espacos = await prisma.espaco.findMany({
    include: {
      dono: {
        select: {
          id: true,
          nome: true,
          username: true,
          email: true,
          emailContato: true,
          statusVerificacao: true,
          statusConta: true,
        },
      },
      reservas: {
        where: { status: { in: ['ATIVA', 'EM_ANDAMENTO'] } },
      },
      _count: {
        select: {
          reservas: true,
          avaliacoes: true,
          seguidores: true,
          curtidas: true,
        },
      },
    },
    orderBy: { id: 'asc' },
  });

  const lista = espacos.map((e) => ({
    id: e.id,
    donoId: e.donoId ?? null,
    nome: e.nome,
    tipo: e.tipo,
    endereco: e.endereco,
    emailContato: e.emailContato || e.dono?.emailContato || e.dono?.email || null,
    capacidadeTotal: e.capacidadeTotal,
    horarioFuncionamento: e.horarioFuncionamento,
    statusModeracao: e.statusModeracao || 'ATIVO',
    suspensoAte: e.suspensoAte || null,
    motivoPunicao: e.motivoPunicao || null,
    punidoEm: e.punidoEm || null,
    reservasAtivasAgora: Array.isArray(e.reservas) ? e.reservas.length : 0,
    totalReservas: e._count?.reservas || 0,
    totalAvaliacoes: e._count?.avaliacoes || 0,
    totalSeguidores: e._count?.seguidores || 0,
    dono: e.dono || null,
    criadoEm: e.criadoEm,
  }));

  return {
    resumo: {
      total: lista.length,
      ativos: lista.filter((e) => e.statusModeracao === 'ATIVO').length,
      pendentes: lista.filter((e) => e.statusModeracao === 'PENDENTE_VERIFICACAO').length,
      suspensos: lista.filter((e) => e.statusModeracao === 'SUSPENSO').length,
      banidos: lista.filter((e) => e.statusModeracao === 'BANIDO').length,
    },
    espacos: lista,
  };
}

async function suspenderEspaco(espacoId, dados = {}, adminAutenticado) {
  const idNum = Number(espacoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID do estabelecimento inválido.', 400);
  }

  const alvo = await prisma.espaco.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Estabelecimento com ID ${idNum} não encontrado.`, 404);
  }

  const motivo = validarMotivoPunicao(dados.motivo, true);

  let dataFim = null;
  if (dados.suspensoAte) {
    const parsed = new Date(dados.suspensoAte);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      throw criarErroDominio('A data final da suspensão deve estar no futuro.', 400);
    }
    dataFim = parsed;
  } else {
    const horas = Number(dados.duracaoHoras ?? 24);
    if (!Number.isFinite(horas) || horas < 1 || horas > 8760) {
      throw criarErroDominio(
        'A duração da suspensão deve estar entre 1 hora e 8760 horas (365 dias).',
        400
      );
    }
    dataFim = new Date(Date.now() + horas * 60 * 60 * 1000);
  }

  const agora = new Date();

  const atualizado = await prisma.$transaction(async (tx) => {
    const e = await tx.espaco.update({
      where: { id: alvo.id },
      data: {
        statusModeracao: 'SUSPENSO',
        suspensoAte: dataFim,
        motivoPunicao: motivo,
        punidoPorId: Number(adminAutenticado.id),
        punidoEm: agora,
      },
    });

    await tx.registroModeracaoEspaco.create({
      data: {
        espacoId: alvo.id,
        adminId: Number(adminAutenticado.id),
        acao: 'SUSPENSAO',
        motivo,
        expiraEm: dataFim,
      },
    });

    if (alvo.donoId) {
      await tx.notificacao.create({
        data: {
          usuarioId: alvo.donoId,
          tipo: 'MODERACAO_ESPACO',
          titulo: `Estabelecimento suspenso: ${alvo.nome}`,
          mensagem: `O estabelecimento "${alvo.nome}" foi suspenso até ${formatarDataPtBr(dataFim)} por quebra de regras. Motivo: ${motivo}`,
          referenciaTipo: 'ESPACO',
          referenciaId: alvo.id,
        },
      });
    }

    return e;
  });

  return {
    mensagem: `Estabelecimento '${alvo.nome}' suspenso até ${formatarDataPtBr(dataFim)}.`,
    espaco: atualizado,
  };
}

async function banirEspaco(espacoId, dados = {}, adminAutenticado) {
  const idNum = Number(espacoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID do estabelecimento inválido.', 400);
  }

  const alvo = await prisma.espaco.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Estabelecimento com ID ${idNum} não encontrado.`, 404);
  }

  const motivo = validarMotivoPunicao(dados.motivo, true);
  const agora = new Date();

  const { atualizado, reservasCanceladas } = await prisma.$transaction(async (tx) => {
    const e = await tx.espaco.update({
      where: { id: alvo.id },
      data: {
        statusModeracao: 'BANIDO',
        suspensoAte: null,
        motivoPunicao: motivo,
        punidoPorId: Number(adminAutenticado.id),
        punidoEm: agora,
      },
    });

    const pendentes = await tx.reserva.findMany({
      where: { espacoId: alvo.id, status: 'ATIVA' },
    });

    let canceladas = 0;
    if (pendentes.length > 0) {
      const resCancel = await tx.reserva.updateMany({
        where: { espacoId: alvo.id, status: 'ATIVA' },
        data: { status: 'CANCELADA' },
      });
      canceladas = resCancel?.count || pendentes.length;

      for (const r of pendentes) {
        if (r.usuarioId) {
          await tx.notificacao.create({
            data: {
              usuarioId: r.usuarioId,
              tipo: 'MODERACAO_ESPACO',
              titulo: 'Reserva cancelada por moderação do local',
              mensagem: `Sua reserva em "${alvo.nome}" (${r.identificadorAssento}) foi cancelada porque o estabelecimento foi banido pela administração.`,
              referenciaTipo: 'ESPACO',
              referenciaId: alvo.id,
            },
          });
        }
      }
    }

    await tx.registroModeracaoEspaco.create({
      data: {
        espacoId: alvo.id,
        adminId: Number(adminAutenticado.id),
        acao: 'BANIMENTO',
        motivo,
        expiraEm: null,
      },
    });

    if (alvo.donoId) {
      await tx.notificacao.create({
        data: {
          usuarioId: alvo.donoId,
          tipo: 'MODERACAO_ESPACO',
          titulo: `Estabelecimento banido: ${alvo.nome}`,
          mensagem: `O estabelecimento "${alvo.nome}" foi banido permanentemente por quebra grave de regras. Motivo: ${motivo}`,
          referenciaTipo: 'ESPACO',
          referenciaId: alvo.id,
        },
      });
    }

    return { atualizado: e, reservasCanceladas: canceladas };
  });

  return {
    mensagem: `Estabelecimento '${alvo.nome}' banido permanentemente.${reservasCanceladas > 0 ? ` ${reservasCanceladas} reserva(s) pendente(s) cancelada(s).` : ''}`,
    reservasCanceladas,
    espaco: atualizado,
  };
}

async function reativarEspaco(espacoId, dados = {}, adminAutenticado) {
  const idNum = Number(espacoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID do estabelecimento inválido.', 400);
  }

  const alvo = await prisma.espaco.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Estabelecimento com ID ${idNum} não encontrado.`, 404);
  }

  const motivo = validarMotivoPunicao(
    dados.motivo || 'Reativação administrativa do estabelecimento.',
    false
  );

  const atualizado = await prisma.$transaction(async (tx) => {
    const e = await tx.espaco.update({
      where: { id: alvo.id },
      data: {
        statusModeracao: 'ATIVO',
        suspensoAte: null,
        motivoPunicao: null,
      },
    });

    await tx.registroModeracaoEspaco.create({
      data: {
        espacoId: alvo.id,
        adminId: Number(adminAutenticado.id),
        acao: 'REATIVACAO',
        motivo,
        expiraEm: null,
      },
    });

    if (alvo.donoId) {
      await tx.notificacao.create({
        data: {
          usuarioId: alvo.donoId,
          tipo: 'MODERACAO_ESPACO',
          titulo: `Estabelecimento reativado: ${alvo.nome}`,
          mensagem: `O estabelecimento "${alvo.nome}" voltou a ficar ativo no catálogo do SpotStudy. Observação: ${motivo}`,
          referenciaTipo: 'ESPACO',
          referenciaId: alvo.id,
        },
      });
    }

    return e;
  });

  return {
    mensagem: `Estabelecimento '${alvo.nome}' reativado com sucesso.`,
    espaco: atualizado,
  };
}

async function listarHistoricoModeracaoEspaco(espacoId) {
  const idNum = Number(espacoId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('ID do estabelecimento inválido.', 400);
  }

  const alvo = await prisma.espaco.findUnique({ where: { id: idNum } });
  if (!alvo) {
    throw criarErroDominio(`Estabelecimento com ID ${idNum} não encontrado.`, 404);
  }

  const registros = await prisma.registroModeracaoEspaco.findMany({
    where: { espacoId: idNum },
    include: {
      admin: {
        select: { id: true, nome: true, username: true },
      },
    },
    orderBy: { criadoEm: 'desc' },
    take: 30,
  });

  return {
    espaco: {
      id: alvo.id,
      nome: alvo.nome,
      statusModeracao: alvo.statusModeracao || 'ATIVO',
      suspensoAte: alvo.suspensoAte || null,
      motivoPunicao: alvo.motivoPunicao || null,
    },
    registros,
  };
}

module.exports = {
  suspenderUsuario,
  banirUsuario,
  reativarUsuario,
  listarHistoricoModeracao,
  listarVerificacoesDonos,
  aprovarVerificacaoDono,
  rejeitarVerificacaoDono,
  listarEspacosModeracao,
  suspenderEspaco,
  banirEspaco,
  reativarEspaco,
  listarHistoricoModeracaoEspaco,
};
