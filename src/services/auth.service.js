const prisma = require('../lib/prisma');
const {
  gerarHashSenha,
  verificarSenha,
  gerarTokenAcesso,
} = require('../lib/seguranca');
const {
  criarErroDominio,
  parseValorConsumoMinimo,
  NIVEIS_SILENCIO_VALIDOS,
} = require('./espaco.service');

const REGEX_EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_USERNAME = /^[a-z0-9_]{3,28}$/;
const TIPOS_ESPACO_REGISTRO = ['BIBLIOTECA', 'CAFETERIA', 'COWORKING'];

function normalizarUsernameBase(texto) {
  const limpo = String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 22);
  return limpo.length >= 3 ? limpo : `estudante_${Date.now().toString().slice(-4)}`;
}

async function gerarUsernameUnico(nome, email, usernameInformado = null) {
  if (usernameInformado !== null && usernameInformado !== undefined && String(usernameInformado).trim() !== '') {
    const desejado = String(usernameInformado).trim().replace(/^@+/, '').toLowerCase();
    if (!REGEX_USERNAME.test(desejado)) {
      throw criarErroDominio(
        'O @username deve ter entre 3 e 28 caracteres usando apenas letras minúsculas, números e underline (_).',
        400
      );
    }
    const jaExiste = await prisma.usuario.findUnique({ where: { username: desejado } });
    if (jaExiste) {
      throw criarErroDominio(`O @username '${desejado}' já está em uso.`, 409);
    }
    return desejado;
  }

  const baseEmail = String(email || '').split('@')[0];
  const base = normalizarUsernameBase(baseEmail || nome);
  let candidato = base;
  let tentativa = 0;

  while (tentativa < 25) {
    const existente = await prisma.usuario.findUnique({ where: { username: candidato } });
    if (!existente) return candidato;
    tentativa += 1;
    candidato = `${base.slice(0, 23)}_${tentativa}`;
  }

  return `usuario_${Date.now().toString().slice(-6)}`;
}

/**
 * Reconcilia automaticamente suspensões cujo prazo (suspensoAte) já expirou (RN09).
 */
async function reconciliarStatusContaUsuario(usuario) {
  if (!usuario) return null;
  if (
    usuario.statusConta === 'SUSPENSA' &&
    usuario.suspensoAte &&
    new Date(usuario.suspensoAte).getTime() <= Date.now()
  ) {
    const atualizado = await prisma.usuario.update({
      where: { id: usuario.id },
      data: {
        statusConta: 'ATIVA',
        suspensoAte: null,
        motivoPunicao: null,
      },
    });
    return {
      ...usuario,
      ...atualizado,
      _count: usuario._count,
    };
  }
  return usuario;
}

function formatarDataPtBr(data) {
  if (!data) return '';
  return new Date(data).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Remove campos sensíveis (senhaHash) antes de retornar qualquer objeto de usuário.
 */
function sanitizarUsuarioPublico(usuario, { incluirEmail = true } = {}) {
  if (!usuario) return null;
  const tagsLista = String(usuario.tagsEstudo || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const publico = {
    id: usuario.id,
    nome: usuario.nome,
    username: usuario.username || `usuario_${usuario.id}`,
    papel: usuario.papel,
    emailContato: usuario.emailContato || null,
    statusVerificacao: usuario.statusVerificacao || 'APROVADO',
    verificadoEm: usuario.verificadoEm || null,
    motivoRejeicao: usuario.motivoRejeicao || null,
    bio: usuario.bio || '',
    tagsEstudo: tagsLista,
    avatarUrl: usuario.avatarUrl || null,
    avatarPosX: Number.isFinite(usuario.avatarPosX) ? usuario.avatarPosX : 50,
    avatarPosY: Number.isFinite(usuario.avatarPosY) ? usuario.avatarPosY : 50,
    avatarZoom: Number.isFinite(usuario.avatarZoom) ? usuario.avatarZoom : 100,
    bannerUrl: usuario.bannerUrl || null,
    bannerPosX: Number.isFinite(usuario.bannerPosX) ? usuario.bannerPosX : 50,
    bannerPosY: Number.isFinite(usuario.bannerPosY) ? usuario.bannerPosY : 50,
    bannerZoom: Number.isFinite(usuario.bannerZoom) ? usuario.bannerZoom : 100,
    visibilidadePresenca: usuario.visibilidadePresenca || 'NINGUEM',
    statusConta: usuario.statusConta || 'ATIVA',
    suspensoAte: usuario.suspensoAte || null,
    motivoPunicao: usuario.motivoPunicao || null,
    criadoEm: usuario.criadoEm,
  };

  if (incluirEmail) {
    publico.email = usuario.email;
  }

  if (usuario._count) {
    if (typeof usuario._count.reservas === 'number') {
      publico.totalReservas = usuario._count.reservas;
    }
    if (typeof usuario._count.avaliacoes === 'number') {
      publico.totalAvaliacoes = usuario._count.avaliacoes;
    }
    if (typeof usuario._count.seguidoresUsuarios === 'number') {
      publico.totalSeguidores = usuario._count.seguidoresUsuarios;
    }
    if (typeof usuario._count.curtidasRecebidas === 'number') {
      publico.totalCurtidas = usuario._count.curtidasRecebidas;
    }
    if (typeof usuario._count.espacosProprios === 'number') {
      publico.totalEspacosProprios = usuario._count.espacosProprios;
    }
  }

  return publico;
}

function extrairValidarDadosLojaInicial(dados = {}, emailContatoFallback) {
  const est =
    dados.estabelecimento && typeof dados.estabelecimento === 'object'
      ? dados.estabelecimento
      : dados.nomeEstabelecimento
        ? {
            nome: dados.nomeEstabelecimento,
            tipo: dados.tipoEstabelecimento,
            endereco: dados.enderecoEstabelecimento,
            descricao: dados.descricaoEstabelecimento,
            capacidadeTotal: dados.capacidadeEstabelecimento,
            horarioFuncionamento: dados.horarioEstabelecimento,
            nivelSilencioPadrao: dados.silencioEstabelecimento,
            temTomadas: dados.tomadasEstabelecimento,
            wifiRapido: dados.wifiEstabelecimento,
            consumoMinimo: dados.consumoMinimoEstabelecimento,
            valorConsumoMinimo: dados.valorConsumoEstabelecimento,
            regrasLocal: dados.regrasEstabelecimento,
          }
        : null;

  if (!est || !String(est.nome || '').trim()) {
    return null;
  }

  const nome = String(est.nome).trim();
  if (nome.length < 3 || nome.length > 120) {
    throw criarErroDominio(
      'O nome do estabelecimento deve ter entre 3 e 120 caracteres.',
      400
    );
  }

  const tipoUpper = String(est.tipo || 'CAFETERIA').toUpperCase().trim();
  if (!TIPOS_ESPACO_REGISTRO.includes(tipoUpper)) {
    throw criarErroDominio(
      `Categoria de estabelecimento inválida. Valores aceitos: ${TIPOS_ESPACO_REGISTRO.join(', ')}.`,
      400
    );
  }

  const endereco = String(est.endereco || '').trim();
  if (endereco.length < 5 || endereco.length > 200) {
    throw criarErroDominio(
      'O endereço do estabelecimento é obrigatório (entre 5 e 200 caracteres).',
      400
    );
  }

  const descricao =
    est.descricao && String(est.descricao).trim() !== ''
      ? String(est.descricao).trim()
      : null;
  if (descricao && descricao.length > 500) {
    throw criarErroDominio(
      'A descrição do estabelecimento deve ter no máximo 500 caracteres.',
      400
    );
  }

  const capacidadeInt = Number(est.capacidadeTotal ?? 10);
  if (!Number.isInteger(capacidadeInt) || capacidadeInt < 1 || capacidadeInt > 500) {
    throw criarErroDominio(
      'A capacidade total de assentos deve ser um número inteiro entre 1 e 500.',
      400
    );
  }

  const horario = String(est.horarioFuncionamento || '08:00 às 20:00').trim();
  if (!horario || horario.length > 80) {
    throw criarErroDominio(
      'O horário de funcionamento deve ter até 80 caracteres.',
      400
    );
  }

  const silencioUpper = String(est.nivelSilencioPadrao || 'MODERADO').toUpperCase().trim();
  if (!NIVEIS_SILENCIO_VALIDOS.includes(silencioUpper)) {
    throw criarErroDominio(
      `Nível de silêncio padrão inválido. Valores aceitos: ${NIVEIS_SILENCIO_VALIDOS.join(', ')}.`,
      400
    );
  }

  const consumoMinimo = Boolean(est.consumoMinimo);
  const valorConsumoMinimo = parseValorConsumoMinimo(consumoMinimo, est.valorConsumoMinimo);
  const regrasLocal =
    est.regrasLocal && String(est.regrasLocal).trim() !== ''
      ? String(est.regrasLocal).trim().slice(0, 400)
      : null;

  return {
    nome,
    tipo: tipoUpper,
    endereco,
    emailContato: emailContatoFallback,
    descricao,
    regrasLocal,
    capacidadeTotal: capacidadeInt,
    temTomadas: est.temTomadas === undefined ? true : Boolean(est.temTomadas),
    wifiRapido: est.wifiRapido === undefined ? true : Boolean(est.wifiRapido),
    nivelSilencioPadrao: silencioUpper,
    consumoMinimo,
    valorConsumoMinimo,
    horarioFuncionamento: horario,
    statusModeracao: 'PENDENTE_VERIFICACAO',
  };
}

/**
 * Registra uma nova conta na plataforma:
 * - Conta pessoal (padrão): papel 'USUARIO', ativa imediatamente.
 * - Conta de loja/estabelecimento (tipoConta = 'ESTABELECIMENTO' | 'DONO'):
 *   papel 'DONO', statusVerificacao 'PENDENTE' (exige aprovação de ADMIN - RN13).
 * Nunca aceita auto-promoção para ADMIN via payload público.
 */
async function registrarUsuario(dados = {}) {
  const { nome, email, senha, username, tipoConta, emailContato } = dados;

  if (!nome || String(nome).trim().length < 2 || String(nome).trim().length > 120) {
    throw criarErroDominio('O nome do usuário ou responsável é obrigatório (entre 2 e 120 caracteres).', 400);
  }

  const emailNormalizado = String(email || '').trim().toLowerCase();
  if (!emailNormalizado || emailNormalizado.length > 160 || !REGEX_EMAIL_SIMPLES.test(emailNormalizado)) {
    throw criarErroDominio('Informe um endereço de e-mail de login válido (até 160 caracteres).', 400);
  }

  if (!senha || String(senha).length < 6 || String(senha).length > 128) {
    throw criarErroDominio('A senha deve possuir entre 6 e 128 caracteres.', 400);
  }

  const tipoUpper = String(tipoConta || 'USUARIO').toUpperCase().trim();
  const ehContaLoja = tipoUpper === 'ESTABELECIMENTO' || tipoUpper === 'DONO' || tipoUpper === 'LOJA';
  if (!ehContaLoja && tipoUpper !== 'USUARIO' && tipoUpper !== 'PESSOAL') {
    throw criarErroDominio(
      'Tipo de conta inválido. Escolha USUARIO (conta pessoal) ou ESTABELECIMENTO (dono de loja).',
      400
    );
  }

  let emailContatoNormalizado = null;
  if (ehContaLoja) {
    const bruto =
      emailContato !== undefined && String(emailContato).trim() !== ''
        ? String(emailContato).trim().toLowerCase()
        : emailNormalizado;
    if (bruto.length > 160 || !REGEX_EMAIL_SIMPLES.test(bruto)) {
      throw criarErroDominio('Informe um e-mail de contato válido para o estabelecimento.', 400);
    }
    emailContatoNormalizado = bruto;
  }

  const dadosLojaInicial = ehContaLoja
    ? extrairValidarDadosLojaInicial(dados, emailContatoNormalizado)
    : null;

  const existente = await prisma.usuario.findUnique({
    where: { email: emailNormalizado },
  });

  if (existente) {
    throw criarErroDominio('Já existe uma conta cadastrada com este e-mail.', 409);
  }

  const usernameFinal = await gerarUsernameUnico(nome, emailNormalizado, username);
  const senhaHash = gerarHashSenha(String(senha));

  const { novoUsuario, espacoCriado } = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.create({
      data: {
        nome: String(nome).trim(),
        username: usernameFinal,
        email: emailNormalizado,
        emailContato: emailContatoNormalizado,
        senhaHash,
        papel: ehContaLoja ? 'DONO' : 'USUARIO', // Nunca aceita auto-promoção para ADMIN
        statusVerificacao: ehContaLoja ? 'PENDENTE' : 'APROVADO',
      },
    });

    let espacoNovo = null;
    if (ehContaLoja && dadosLojaInicial) {
      espacoNovo = await tx.espaco.create({
        data: {
          ...dadosLojaInicial,
          donoId: u.id,
        },
      });
    }

    if (ehContaLoja) {
      const adminsAtivos = await tx.usuario.findMany({
        where: { papel: 'ADMIN', statusConta: 'ATIVA' },
        select: { id: true },
      });
      const detalheLoja = espacoNovo
        ? ` junto com o estabelecimento "${espacoNovo.nome}"`
        : '';
      for (const adm of adminsAtivos) {
        await tx.notificacao.create({
          data: {
            usuarioId: adm.id,
            tipo: 'VERIFICACAO_CONTA',
            titulo: 'Nova conta de estabelecimento aguardando verificação',
            mensagem: `${u.nome} (${emailContatoNormalizado}) solicitou verificação de loja${detalheLoja}.`,
            referenciaTipo: 'VERIFICACAO',
            referenciaId: u.id,
          },
        });
      }
    }

    return { novoUsuario: u, espacoCriado: espacoNovo };
  });

  const usuarioPublico = sanitizarUsuarioPublico(novoUsuario);
  const token = gerarTokenAcesso(usuarioPublico);

  return {
    mensagem: ehContaLoja
      ? 'Cadastro de estabelecimento enviado! Sua conta aguarda verificação por um administrador.'
      : 'Conta criada e autenticada com sucesso!',
    token,
    usuario: usuarioPublico,
    ...(espacoCriado ? { espacoPendente: espacoCriado } : {}),
  };
}

/**
 * Autentica um usuário existente (USUARIO ou ADMIN) via e-mail e senha (RN05 & RN09).
 */
async function autenticarUsuario(dados = {}) {
  const { email, senha } = dados;

  const emailNormalizado = String(email || '').trim().toLowerCase();
  if (!emailNormalizado || !senha) {
    throw criarErroDominio('Informe o e-mail e a senha para entrar.', 400);
  }

  let usuario = await prisma.usuario.findUnique({
    where: { email: emailNormalizado },
  });

  if (!usuario || !verificarSenha(String(senha), usuario.senhaHash)) {
    throw criarErroDominio('Credenciais inválidas. Verifique seu e-mail e senha.', 401);
  }

  usuario = await reconciliarStatusContaUsuario(usuario);

  if (usuario.statusConta === 'BANIDA') {
    const motivo = usuario.motivoPunicao
      ? ` Motivo: ${usuario.motivoPunicao}`
      : '';
    throw criarErroDominio(
      `Esta conta foi banida permanentemente por quebra de regras.${motivo}`,
      403
    );
  }

  const usuarioPublico = sanitizarUsuarioPublico(usuario);
  const token = gerarTokenAcesso(usuarioPublico);

  const avisoSuspensao =
    usuario.statusConta === 'SUSPENSA'
      ? ` Atenção: sua conta está suspensa até ${formatarDataPtBr(usuario.suspensoAte)} (${usuario.motivoPunicao || 'quebra de regras'}).`
      : '';
  const avisoVerificacao =
    usuario.papel === 'DONO' && usuario.statusVerificacao === 'PENDENTE'
      ? ' Sua conta de estabelecimento ainda aguarda verificação por um administrador.'
      : usuario.papel === 'DONO' && usuario.statusVerificacao === 'REJEITADO'
        ? ` Verificação de estabelecimento recusada (${usuario.motivoRejeicao || 'verifique as regras'}).`
        : '';

  return {
    mensagem: `Login realizado com sucesso!${avisoSuspensao}${avisoVerificacao}`,
    token,
    usuario: usuarioPublico,
  };
}

/**
 * Retorna os dados atualizados do usuário autenticado pelo token.
 */
async function obterPerfilAutenticado(usuarioId) {
  const idNum = Number(usuarioId);
  if (!Number.isInteger(idNum) || idNum <= 0) {
    throw criarErroDominio('Sessão inválida ou expirada.', 401);
  }

  let usuario = await prisma.usuario.findUnique({
    where: { id: idNum },
  });

  if (!usuario) {
    throw criarErroDominio('Conta de usuário não encontrada para a sessão atual.', 401);
  }

  usuario = await reconciliarStatusContaUsuario(usuario);

  if (usuario.statusConta === 'BANIDA') {
    throw criarErroDominio(
      `Acesso revogado: sua conta foi banida permanentemente. ${usuario.motivoPunicao ? `Motivo: ${usuario.motivoPunicao}` : ''}`.trim(),
      403
    );
  }

  return {
    usuario: sanitizarUsuarioPublico(usuario),
  };
}

/**
 * Lista todos os usuários cadastrados (exclusivo para ADMIN), com e-mails completos
 * sem censura, status de moderação e contadores (sem expor senhaHash).
 */
async function listarUsuarios() {
  const usuarios = await prisma.usuario.findMany({
    include: {
      _count: {
        select: {
          reservas: true,
          avaliacoes: true,
          seguidoresUsuarios: true,
          curtidasRecebidas: true,
          espacosProprios: true,
        },
      },
    },
    orderBy: { id: 'asc' },
  });

  const reconciliados = [];
  for (const u of usuarios) {
    const atualizado = await reconciliarStatusContaUsuario(u);
    reconciliados.push(sanitizarUsuarioPublico(atualizado, { incluirEmail: true }));
  }

  return reconciliados;
}

module.exports = {
  REGEX_USERNAME,
  formatarDataPtBr,
  normalizarUsernameBase,
  gerarUsernameUnico,
  reconciliarStatusContaUsuario,
  sanitizarUsuarioPublico,
  registrarUsuario,
  autenticarUsuario,
  obterPerfilAutenticado,
  listarUsuarios,
};
