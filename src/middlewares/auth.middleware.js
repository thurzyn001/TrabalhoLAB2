const { verificarTokenAcesso } = require('../lib/seguranca');
const { criarErroDominio } = require('../services/espaco.service');
const { tratarErroController } = require('../controllers/espaco.controller');

function extrairTokenBearer(req) {
  const cabecalho = req.headers?.authorization || req.headers?.Authorization;
  if (!cabecalho || typeof cabecalho !== 'string') return null;

  const partes = cabecalho.trim().split(/\s+/);
  if (partes.length !== 2 || partes[0].toLowerCase() !== 'bearer') {
    return null;
  }

  return partes[1];
}

/**
 * Middleware de autenticação opcional:
 * - Se não houver header Authorization, segue normalmente com req.usuario = null.
 * - Se houver header Authorization válido, popula req.usuario.
 * - Se houver header Authorization malformado/inválido/expirado, retorna 401.
 */
function autenticarOpcional(req, res, next) {
  try {
    const cabecalho = req.headers?.authorization || req.headers?.Authorization;
    if (!cabecalho) {
      req.usuario = null;
      return next();
    }

    const token = extrairTokenBearer(req);
    const carga = token ? verificarTokenAcesso(token) : null;

    if (!carga) {
      throw criarErroDominio('Token de autenticação inválido ou expirado.', 401);
    }

    req.usuario = carga;
    return next();
  } catch (erro) {
    return tratarErroController(res, erro, 'validar sessão do usuário');
  }
}

/**
 * Middleware que exige sessão autenticada válida (USUARIO ou ADMIN).
 */
function exigirAutenticacao(req, res, next) {
  try {
    const token = extrairTokenBearer(req);
    if (!token) {
      throw criarErroDominio(
        'Autenticação obrigatória. Faça login para acessar este recurso.',
        401
      );
    }

    const carga = verificarTokenAcesso(token);
    if (!carga) {
      throw criarErroDominio('Token de autenticação inválido ou expirado.', 401);
    }

    req.usuario = carga;
    return next();
  } catch (erro) {
    return tratarErroController(res, erro, 'verificar autenticação');
  }
}

/**
 * Middleware que exige perfil ADMIN (deve ser usado após exigirAutenticacao).
 */
function exigirAdmin(req, res, next) {
  try {
    if (!req.usuario) {
      throw criarErroDominio('Autenticação obrigatória.', 401);
    }

    if (req.usuario.papel !== 'ADMIN') {
      throw criarErroDominio(
        'Acesso negado: esta operação é exclusiva para administradores (ADMIN).',
        403
      );
    }

    return next();
  } catch (erro) {
    return tratarErroController(res, erro, 'verificar permissão administrativa');
  }
}

module.exports = {
  autenticarOpcional,
  exigirAutenticacao,
  exigirAdmin,
};
