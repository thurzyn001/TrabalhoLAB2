const express = require('express');
const reservaController = require('../controllers/reserva.controller');
const {
  autenticarOpcional,
  exigirAutenticacao,
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Rotas de Reservas Rápidas de Assento/Bancada (/api/reservas)
router.get('/', autenticarOpcional, reservaController.listarReservas);
router.post('/', exigirAutenticacao, reservaController.criarReserva);
router.patch('/:id/checkin', exigirAutenticacao, reservaController.realizarCheckIn);
router.patch('/:id/checkout', exigirAutenticacao, reservaController.realizarCheckOut);
router.patch('/:id/cancelar', exigirAutenticacao, reservaController.cancelarReserva);

module.exports = router;
