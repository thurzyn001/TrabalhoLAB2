const prisma = require('../lib/prisma');
const { verificarTokenAcesso } = require('../lib/seguranca');
const { criarErroDominio } = require('../services/espaco.service');
const {
  reconciliarStatusContaUsuario,
  formatarDataPtBr,
} = require('../services/auth.service');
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

async function carregarUsuarioSessao(carga) {
  const usuarioBanco = await prisma.usuario.findUnique({
    where: { id: Number(carga.id) },
  });

  if (!usuarioBanco) {
    throw criarErroDominio('Conta de usuário não encontrada ou removida.', 401);
  }

  const usuarioAtualizado = await reconciliarStatusContaUsuario(usuarioBanco);

  if (usuarioAtualizado.statusConta === 'BANIDA') {
    const motivo = usuarioAtualizado.motivoPunicao
      ? ` Motivo: ${usuarioAtualizado.motivoPunicao}`
      : '';
    throw criarErroDominio(
      `Acesso bloqueado: sua conta foi banida permanentemente.${motivo}`,
      403
    );
  }

  return {
    id: usuarioAtualizado.id,
    nome: usuarioAtualizado.nome,
    username: usuarioAtualizado.username || `usuario_${usuarioAtualizado.id}`,
    email: usuarioAtualizado.email,
    emailContato: usuarioAtualizado.emailContato || null,
    papel: usuarioAtualizado.papel,
    statusVerificacao: usuarioAtualizado.statusVerificacao || 'APROVADO',
    motivoRejeicao: usuarioAtualizado.motivoRejeicao || null,
    statusConta: usuarioAtualizado.statusConta || 'ATIVA',
    suspensoAte: usuarioAtualizado.suspensoAte || null,
    motivoPunicao: usuarioAtualizado.motivoPunicao || null,
  };
}

/**
 * Middleware de autenticação opcional:
 * - Se não houver header Authorization, segue normalmente com req.usuario = null.
 * - Se houver header Authorization válido, popula req.usuario validando status no banco.
 * - Se o token for inválido/expirado -> 401; se a conta estiver BANIDA -> 403.
 */
async function autenticarOpcional(req, res, next) {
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

    req.usuario = await carregarUsuarioSessao(carga);
    return next();
  } catch (erro) {
    return tratarErroController(res, erro, 'validar sessão do usuário');
  }
}

/**
 * Middleware que exige sessão autenticada válida (USUARIO ou ADMIN) e conta não banida.
 */
async function exigirAutenticacao(req, res, next) {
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

    req.usuario = await carregarUsuarioSessao(carga);
    return next();
  } catch (erro) {
    return tratarErroController(res, erro, 'verificar autenticação');
  }
}

/**
 * Middleware que bloqueia mutações quando a conta estiver SUSPENSA ou BANIDA (RN09).
 */
function exigirContaAtiva(req, res, next) {
  try {
    if (!req.usuario) {
      throw criarErroDominio('Autenticação obrigatória.', 401);
    }

    if (req.usuario.statusConta === 'BANIDA') {
      const motivo = req.usuario.motivoPunicao ? ` Motivo: ${req.usuario.motivoPunicao}` : '';
      throw criarErroDominio(
        `Ação bloqueada: sua conta foi banida permanentemente.${motivo}`,
        403
      );
    }

    if (req.usuario.statusConta === 'SUSPENSA') {
      const prazo = req.usuario.suspensoAte
        ? ` até ${formatarDataPtBr(req.usuario.suspensoAte)}`
        : '';
      const motivo = req.usuario.motivoPunicao
        ? ` Motivo: ${req.usuario.motivoPunicao}`
        : '';
      throw criarErroDominio(
        `Sua conta está temporariamente suspensa${prazo} e não pode realizar esta ação.${motivo}`,
        403
      );
    }

    return next();
  } catch (erro) {
    return tratarErroController(res, erro, 'verificar status da conta');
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

/**
 * Middleware que exige perfil ADMIN ou DONO com verificação aprovada (RN05 / RN07 / RN13).
 */
function exigirAdminOuDonoVerificado(req, res, next) {
  try {
    if (!req.usuario) {
      throw criarErroDominio('Autenticação obrigatória.', 401);
    }

    if (req.usuario.papel === 'ADMIN') {
      return next();
    }

    if (req.usuario.papel === 'DONO') {
      if (req.usuario.statusVerificacao === 'APROVADO') {
        return next();
      }
      if (req.usuario.statusVerificacao === 'REJEITADO') {
        const motivo = req.usuario.motivoRejeicao
          ? ` Motivo: ${req.usuario.motivoRejeicao}`
          : '';
        throw criarErroDominio(
          `Acesso negado: sua verificação de estabelecimento foi recusada pela administração.${motivo}`,
          403
        );
      }
      throw criarErroDominio(
        'Acesso pendente: sua conta de estabelecimento precisa ser verificada por um administrador antes de cadastrar ou gerenciar locais.',
        403
      );
    }

    throw criarErroDominio(
      'Acesso negado: esta operação é exclusiva para donos de estabelecimento verificados ou administradores.',
      403
    );
  } catch (erro) {
    return tratarErroController(res, erro, 'verificar permissão de estabelecimento');
  }
}

module.exports = {
  autenticarOpcional,
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  exigirAdminOuDonoVerificado,
};
