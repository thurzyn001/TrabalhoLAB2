const reservaService = require('../services/reserva.service');
const { tratarErroController } = require('./espaco.controller');

/**
 * GET /api/reservas
 * Lista reservas (filtrável por espacoId, status, emailUsuario, apenasMinhas).
 */
async function listarReservas(req, res) {
  try {
    const filtros = {
      espacoId: req.query.espacoId,
      status: req.query.status,
      emailUsuario: req.query.emailUsuario,
      apenasMinhas: req.query.apenasMinhas,
    };

    const reservas = await reservaService.listarReservas(filtros, req.usuario || null);
    return res.status(200).json(reservas);
  } catch (erro) {
    return tratarErroController(res, erro, 'listar reservas');
  }
}

/**
 * POST /api/reservas
 * Cria uma nova reserva rápida de assento/bancada (bloco de 2 a 4 horas).
 */
async function criarReserva(req, res) {
  try {
    const resultado = await reservaService.criarReserva(req.body, req.usuario || null);
    return res.status(201).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'criar reserva rápida de assento');
  }
}

/**
 * PATCH /api/reservas/:id/checkin
 * Realiza o Check-in do usuário no assento reservado.
 */
async function realizarCheckIn(req, res) {
  try {
    const { id } = req.params;
    const resultado = await reservaService.realizarCheckIn(id, req.usuario || null);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'realizar check-in na reserva');
  }
}

/**
 * PATCH /api/reservas/:id/checkout
 * Realiza o Check-out do usuário, liberando a vaga e salvando avaliação crowdsourcing opcional.
 */
async function realizarCheckOut(req, res) {
  try {
    const { id } = req.params;
    const resultado = await reservaService.realizarCheckOut(
      id,
      req.body,
      req.usuario || null
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'realizar check-out na reserva');
  }
}

/**
 * PATCH /api/reservas/:id/cancelar
 * Cancela uma reserva ativa/em andamento, liberando a vaga.
 */
async function cancelarReserva(req, res) {
  try {
    const { id } = req.params;
    const resultado = await reservaService.cancelarReserva(id, req.usuario || null);
    return res.status(200).json(resultado);
  } catch (erro) {
    return tratarErroController(res, erro, 'cancelar reserva');
  }
}

module.exports = {
  listarReservas,
  criarReserva,
  realizarCheckIn,
  realizarCheckOut,
  cancelarReserva,
};
