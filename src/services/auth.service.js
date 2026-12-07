const prisma = require('../lib/prisma');
const {
  gerarHashSenha,
  verificarSenha,
  gerarTokenAcesso,
} = require('../lib/seguranca');
const { criarErroDominio } = require('./espaco.service');

const REGEX_EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_USERNAME = /^[a-z0-9_]{3,28}$/;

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
  }

  return publico;
}

/**
 * Registra uma nova conta na plataforma com papel estrito 'USUARIO' (RN05 & RN10).
 */
async function registrarUsuario(dados = {}) {
  const { nome, email, senha, username } = dados;

  if (!nome || String(nome).trim().length < 2 || String(nome).trim().length > 120) {
    throw criarErroDominio('O nome do usuário é obrigatório (entre 2 e 120 caracteres).', 400);
  }

  const emailNormalizado = String(email || '').trim().toLowerCase();
  if (!emailNormalizado || emailNormalizado.length > 160 || !REGEX_EMAIL_SIMPLES.test(emailNormalizado)) {
    throw criarErroDominio('Informe um endereço de e-mail válido (até 160 caracteres).', 400);
  }

  if (!senha || String(senha).length < 6 || String(senha).length > 128) {
    throw criarErroDominio('A senha deve possuir entre 6 e 128 caracteres.', 400);
  }

  const existente = await prisma.usuario.findUnique({
    where: { email: emailNormalizado },
  });

  if (existente) {
    throw criarErroDominio('Já existe uma conta cadastrada com este e-mail.', 409);
  }

  const usernameFinal = await gerarUsernameUnico(nome, emailNormalizado, username);
  const senhaHash = gerarHashSenha(String(senha));

  const novoUsuario = await prisma.usuario.create({
    data: {
      nome: String(nome).trim(),
      username: usernameFinal,
      email: emailNormalizado,
      senhaHash,
      papel: 'USUARIO', // Nunca aceita auto-promoção para ADMIN via registro público
    },
  });

  const usuarioPublico = sanitizarUsuarioPublico(novoUsuario);
  const token = gerarTokenAcesso(usuarioPublico);

  return {
    mensagem: 'Conta criada e autenticada com sucesso!',
    token,
    usuario: usuarioPublico,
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

  return {
    mensagem: `Login realizado com sucesso!${avisoSuspensao}`,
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
