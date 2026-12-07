const prisma = require('../lib/prisma');
const {
  gerarHashSenha,
  verificarSenha,
  gerarTokenAcesso,
} = require('../lib/seguranca');
const { criarErroDominio } = require('./espaco.service');

const REGEX_EMAIL_SIMPLES = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Remove campos sensíveis (senhaHash) antes de retornar qualquer objeto de usuário.
 */
function sanitizarUsuarioPublico(usuario) {
  if (!usuario) return null;
  const publico = {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    papel: usuario.papel,
    criadoEm: usuario.criadoEm,
  };

  if (usuario._count && typeof usuario._count.reservas === 'number') {
    publico.totalReservas = usuario._count.reservas;
  }

  return publico;
}

/**
 * Registra uma nova conta na plataforma com papel estrito 'USUARIO' (RN05).
 */
async function registrarUsuario(dados = {}) {
  const { nome, email, senha } = dados;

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

  const senhaHash = gerarHashSenha(String(senha));

  const novoUsuario = await prisma.usuario.create({
    data: {
      nome: String(nome).trim(),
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
 * Autentica um usuário existente (USUARIO ou ADMIN) via e-mail e senha.
 */
async function autenticarUsuario(dados = {}) {
  const { email, senha } = dados;

  const emailNormalizado = String(email || '').trim().toLowerCase();
  if (!emailNormalizado || !senha) {
    throw criarErroDominio('Informe o e-mail e a senha para entrar.', 400);
  }

  const usuario = await prisma.usuario.findUnique({
    where: { email: emailNormalizado },
  });

  if (!usuario || !verificarSenha(String(senha), usuario.senhaHash)) {
    throw criarErroDominio('Credenciais inválidas. Verifique seu e-mail e senha.', 401);
  }

  const usuarioPublico = sanitizarUsuarioPublico(usuario);
  const token = gerarTokenAcesso(usuarioPublico);

  return {
    mensagem: 'Login realizado com sucesso!',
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

  const usuario = await prisma.usuario.findUnique({
    where: { id: idNum },
  });

  if (!usuario) {
    throw criarErroDominio('Conta de usuário não encontrada para a sessão atual.', 401);
  }

  return {
    usuario: sanitizarUsuarioPublico(usuario),
  };
}

/**
 * Lista todos os usuários cadastrados (exclusivo para ADMIN), sem expor senhaHash.
 */
async function listarUsuarios() {
  const usuarios = await prisma.usuario.findMany({
    include: {
      _count: {
        select: { reservas: true },
      },
    },
    orderBy: { id: 'asc' },
  });

  return usuarios.map(sanitizarUsuarioPublico);
}

module.exports = {
  sanitizarUsuarioPublico,
  registrarUsuario,
  autenticarUsuario,
  obterPerfilAutenticado,
  listarUsuarios,
};
