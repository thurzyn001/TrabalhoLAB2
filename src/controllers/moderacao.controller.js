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

async function listarVerificacoesDonos(req, res) {
  try {
    const resultado = await moderacaoService.listarVerificacoesDonos();
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar verificações de donos de estabelecimento');
  }
}

async function aprovarVerificacaoDono(req, res) {
  try {
    const resultado = await moderacaoService.aprovarVerificacaoDono(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'aprovar verificação de estabelecimento');
  }
}

async function rejeitarVerificacaoDono(req, res) {
  try {
    const resultado = await moderacaoService.rejeitarVerificacaoDono(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'rejeitar verificação de estabelecimento');
  }
}

async function listarEspacosModeracao(req, res) {
  try {
    const resultado = await moderacaoService.listarEspacosModeracao();
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar estabelecimentos para moderação');
  }
}

async function suspenderEspaco(req, res) {
  try {
    const resultado = await moderacaoService.suspenderEspaco(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'suspender estabelecimento');
  }
}

async function banirEspaco(req, res) {
  try {
    const resultado = await moderacaoService.banirEspaco(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'banir estabelecimento');
  }
}

async function reativarEspaco(req, res) {
  try {
    const resultado = await moderacaoService.reativarEspaco(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'reativar estabelecimento');
  }
}

async function listarHistoricoModeracaoEspaco(req, res) {
  try {
    const resultado = await moderacaoService.listarHistoricoModeracaoEspaco(req.params.id);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'consultar histórico de moderação do estabelecimento');
  }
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
