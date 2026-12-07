const socialService = require('../services/social.service');
const { tratarErroController } = require('./espaco.controller');

async function buscarPerfis(req, res) {
  try {
    const perfis = await socialService.buscarPerfis(
      { busca: req.query.busca },
      req.usuario || null
    );
    return res.status(200).json(perfis);
  } catch (erro) {
    return tratarErroController(res, erro, 'buscar perfis da comunidade');
  }
}

async function obterMeuPerfil(req, res) {
  try {
    const perfil = await socialService.obterPerfilUsuario(req.usuario.id, req.usuario);
    return res.status(200).json(perfil);
  } catch (erro) {
    return tratarErroController(res, erro, 'carregar seu perfil');
  }
}

async function obterPerfilPorIdentificador(req, res) {
  try {
    const perfil = await socialService.obterPerfilUsuario(
      req.params.identificador,
      req.usuario || null
    );
    return res.status(200).json(perfil);
  } catch (erro) {
    return tratarErroController(res, erro, 'carregar perfil de usuário');
  }
}

async function atualizarMeuPerfil(req, res) {
  try {
    const resultado = await socialService.atualizarMeuPerfil(req.usuario.id, req.body);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'atualizar perfil');
  }
}

async function alternarCurtidaPerfil(req, res) {
  try {
    const resultado = await socialService.alternarCurtidaPerfil(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'curtir perfil');
  }
}

async function alternarSeguirUsuario(req, res) {
  try {
    const resultado = await socialService.alternarSeguirUsuario(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'seguir perfil');
  }
}

async function alternarCurtidaEspaco(req, res) {
  try {
    const resultado = await socialService.alternarCurtidaEspaco(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'curtir estabelecimento');
  }
}

async function alternarSeguirEspaco(req, res) {
  try {
    const resultado = await socialService.alternarSeguirEspaco(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'seguir estabelecimento');
  }
}

async function listarComunicadosEspaco(req, res) {
  try {
    const comunicados = await socialService.listarComunicadosEspaco(req.params.id);
    return res.status(200).json(comunicados);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar comunicados do estabelecimento');
  }
}

async function criarComunicadoEspaco(req, res) {
  try {
    const resultado = await socialService.criarComunicadoEspaco(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(201).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'publicar comunicado oficial');
  }
}

async function excluirComunicadoEspaco(req, res) {
  try {
    const resultado = await socialService.excluirComunicadoEspaco(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'excluir comunicado');
  }
}

async function reagirAvaliacao(req, res) {
  try {
    const resultado = await socialService.reagirAvaliacao(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'registrar reação no aviso');
  }
}

async function excluirAvaliacao(req, res) {
  try {
    const resultado = await socialService.excluirAvaliacao(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'excluir aviso colaborativo');
  }
}

async function listarAmizades(req, res) {
  try {
    const resultado = await socialService.listarAmizades(req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar amizades');
  }
}

async function solicitarAmizade(req, res) {
  try {
    const resultado = await socialService.solicitarAmizade(
      req.body?.destinatarioId,
      req.usuario
    );
    return res.status(201).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'enviar solicitação de amizade');
  }
}

async function responderAmizade(req, res) {
  try {
    const resultado = await socialService.responderAmizade(
      req.params.id,
      req.body,
      req.usuario
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'responder solicitação de amizade');
  }
}

async function removerAmizade(req, res) {
  try {
    const resultado = await socialService.removerAmizade(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'remover amizade');
  }
}

async function listarNotificacoes(req, res) {
  try {
    const resultado = await socialService.listarNotificacoes(req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar notificações');
  }
}

async function marcarNotificacaoLida(req, res) {
  try {
    const resultado = await socialService.marcarNotificacaoLida(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'marcar notificação como lida');
  }
}

async function marcarTodasNotificacoesLidas(req, res) {
  try {
    const resultado = await socialService.marcarTodasNotificacoesLidas(req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'marcar todas as notificações como lidas');
  }
}

async function obterFeedRede(req, res) {
  try {
    const resultado = await socialService.obterFeedRede(req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'carregar feed da comunidade');
  }
}

module.exports = {
  buscarPerfis,
  obterMeuPerfil,
  obterPerfilPorIdentificador,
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
