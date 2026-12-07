const moderacaoService = require('../services/moderacao.service');
const { tratarErroController } = require('./espaco.controller');

async function suspenderUsuario(req, res) {
  try {
    const resultado = await moderacaoService.suspenderUsuario(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'suspender conta do usuário');
  }
}

async function banirUsuario(req, res) {
  try {
    const resultado = await moderacaoService.banirUsuario(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'banir conta do usuário');
  }
}

async function reativarUsuario(req, res) {
  try {
    const resultado = await moderacaoService.reativarUsuario(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'reativar conta do usuário');
  }
}

async function listarHistoricoModeracao(req, res) {
  try {
    const resultado = await moderacaoService.listarHistoricoModeracao(req.params.id);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'consultar histórico de moderação');
  }
}

module.exports = {
  suspenderUsuario,
  banirUsuario,
  reativarUsuario,
  listarHistoricoModeracao,
};
