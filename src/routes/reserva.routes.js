const express = require('express');
const reservaController = require('../controllers/reserva.controller');

const router = express.Router();

// Rotas de Reservas Rápidas de Assento/Bancada (/api/reservas)
router.get('/', reservaController.listarReservas);
router.post('/', reservaController.criarReserva);
router.patch('/:id/checkin', reservaController.realizarCheckIn);
router.patch('/:id/checkout', reservaController.realizarCheckOut);
router.patch('/:id/cancelar', reservaController.cancelarReserva);

module.exports = router;
