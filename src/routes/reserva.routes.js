const express = require('express');
const reservaController = require('../controllers/reserva.controller');
const {
  autenticarOpcional,
  exigirAutenticacao,
  exigirContaAtiva,
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Rotas de Reservas Rápidas de Assento/Bancada (/api/reservas)
router.get('/', autenticarOpcional, reservaController.listarReservas);
router.post('/', exigirAutenticacao, exigirContaAtiva, reservaController.criarReserva);
router.patch('/:id/checkin', exigirAutenticacao, exigirContaAtiva, reservaController.realizarCheckIn);
router.patch('/:id/checkout', exigirAutenticacao, exigirContaAtiva, reservaController.realizarCheckOut);
router.patch('/:id/cancelar', exigirAutenticacao, exigirContaAtiva, reservaController.cancelarReserva);

module.exports = router;
