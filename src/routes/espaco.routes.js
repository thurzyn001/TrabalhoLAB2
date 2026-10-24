const express = require('express');
const espacoController = require('../controllers/espaco.controller');

const router = express.Router();

// Rotas principais de Espaços de Estudo e Coworking (/api/espacos)
router.get('/', espacoController.listarEspacos);
router.get('/:id', espacoController.buscarEspacoPorId);
router.post('/', espacoController.criarEspaco);

// Sub-recurso: Relatos Colaborativos / Crowdsourcing (/api/espacos/:id/avaliacoes)
router.get('/:id/avaliacoes', espacoController.listarAvaliacoesPorEspaco);
router.post('/:id/avaliacoes', espacoController.criarAvaliacaoCrowdsourcing);

module.exports = router;
