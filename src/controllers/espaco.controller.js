const espacoService = require('../services/espaco.service');

/**
 * Helper centralizado para retorno semântico de erros HTTP nos Controllers
 */
function tratarErroController(res, erro, contextoPadrao) {
  const statusCode = erro.statusCode || 500;
  const emProducao = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error(`[ERRO 500 - ${contextoPadrao}]:`, erro);
  }

  return res.status(statusCode).json({
    erro: true,
    mensagem:
      statusCode === 500
        ? `Erro interno ao ${contextoPadrao}.`
        : erro.mensagem || erro.message,
    detalhes: statusCode === 500 && !emProducao ? erro.message : undefined,
  });
}

/**
 * GET /api/espacos
 * Lista espaços de estudo/coworking com Semáforo em Tempo Real, filtros e ordenação.
 */
async function listarEspacos(req, res) {
  try {
    const filtros = {
      temTomadas: req.query.temTomadas,
      wifiRapido: req.query.wifiRapido,
      nivelSilencio: req.query.nivelSilencio,
      consumoMinimo: req.query.consumoMinimo,
      tipo: req.query.tipo,
      busca: req.query.busca,
      corSemaforo: req.query.corSemaforo,
      ordenarPor: req.query.ordenarPor,
      apenasMeus: req.query.apenasMeus,
    };

    const espacos = await espacoService.listarEspacos(filtros, req.usuario || null);
    return res.status(200).json(espacos);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar espaços de estudo');
  }
}

/**
 * GET /api/espacos/:id
 * Busca detalhes de um espaço específico com reservas ativas e relatos recentes.
 */
async function buscarEspacoPorId(req, res) {
  try {
    const { id } = req.params;
    const espaco = await espacoService.buscarEspacoPorId(id, req.usuario || null);
    return res.status(200).json(espaco);
  } catch (erro) {
    return tratarErroController(res, erro, 'buscar detalhes do espaço');
  }
}

/**
 * POST /api/espacos (ADMIN ou DONO verificado)
 * Cadastra um novo espaço parceiro na plataforma.
 */
async function criarEspaco(req, res) {
  try {
    const novoEspaco = await espacoService.criarEspaco(req.body, req.usuario || null);
    return res.status(201).json(novoEspaco);
  } catch (erro) {
    return tratarErroController(res, erro, 'cadastrar novo espaço');
  }
}

/**
 * PATCH /api/espacos/:id (ADMIN ou DONO proprietário verificado)
 * Atualiza dados cadastrais, infraestrutura ou capacidadeTotal de um espaço.
 */
async function atualizarEspaco(req, res) {
  try {
    const { id } = req.params;
    const espacoAtualizado = await espacoService.atualizarEspaco(
      id,
      req.body,
      req.usuario || null
    );
    return res.status(200).json(espacoAtualizado);
  } catch (erro) {
    return tratarErroController(res, erro, 'atualizar dados do espaço');
  }
}

/**
 * DELETE /api/espacos/:id (ADMIN ou DONO proprietário verificado)
 * Remove um espaço parceiro da plataforma.
 */
async function excluirEspaco(req, res) {
  try {
    const { id } = req.params;
    const resultado = await espacoService.excluirEspaco(id, req.usuario || null);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'excluir espaço');
  }
}

/**
 * GET /api/espacos/:id/avaliacoes
 * Lista o histórico recente de relatos colaborativos (crowdsourcing) de um espaço.
 */
async function listarAvaliacoesPorEspaco(req, res) {
  try {
    const { id } = req.params;
    const avaliacoes = await espacoService.listarAvaliacoesPorEspaco(id);
    return res.status(200).json(avaliacoes);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar avaliações colaborativas do espaço');
  }
}

/**
 * POST /api/espacos/:id/avaliacoes
 * Registra um novo relato colaborativo (crowdsourcing) e recalcula o semáforo em tempo real.
 */
async function criarAvaliacaoCrowdsourcing(req, res) {
  try {
    const { id } = req.params;
    const resultado = await espacoService.criarAvaliacaoCrowdsourcing(
      id,
      req.body,
      req.usuario || null
    );
    return res.status(201).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'registrar relato colaborativo (crowdsourcing)');
  }
}

module.exports = {
  tratarErroController,
  listarEspacos,
  buscarEspacoPorId,
  criarEspaco,
  atualizarEspaco,
  excluirEspaco,
  listarAvaliacoesPorEspaco,
  criarAvaliacaoCrowdsourcing,
};
