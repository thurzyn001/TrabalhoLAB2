const express = require('express');
const espacoController = require('../controllers/espaco.controller');
const {
  autenticarOpcional,
  exigirAutenticacao,
  exigirAdmin,
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Consulta pública de Espaços de Estudo e Coworking (/api/espacos)
router.get('/', autenticarOpcional, espacoController.listarEspacos);
router.get('/:id', autenticarOpcional, espacoController.buscarEspacoPorId);

// Gestão administrativa de Espaços (Exclusivo ADMIN - RN05 / RN07)
router.post('/', exigirAutenticacao, exigirAdmin, espacoController.criarEspaco);
router.patch('/:id', exigirAutenticacao, exigirAdmin, espacoController.atualizarEspaco);
router.delete('/:id', exigirAutenticacao, exigirAdmin, espacoController.excluirEspaco);

// Sub-recurso: Relatos Colaborativos / Crowdsourcing (/api/espacos/:id/avaliacoes)
router.get('/:id/avaliacoes', espacoController.listarAvaliacoesPorEspaco);
router.post('/:id/avaliacoes', autenticarOpcional, espacoController.criarAvaliacaoCrowdsourcing);

module.exports = router;
