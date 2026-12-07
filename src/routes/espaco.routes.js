const express = require('express');
const espacoController = require('../controllers/espaco.controller');
const socialController = require('../controllers/social.controller');
const {
  autenticarOpcional,
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Consulta pública de Espaços de Estudo e Coworking (/api/espacos)
router.get('/', autenticarOpcional, espacoController.listarEspacos);
router.get('/:id', autenticarOpcional, espacoController.buscarEspacoPorId);

// Gestão administrativa de Espaços (Exclusivo ADMIN - RN05 / RN07)
router.post('/', exigirAutenticacao, exigirContaAtiva, exigirAdmin, espacoController.criarEspaco);
router.patch('/:id', exigirAutenticacao, exigirContaAtiva, exigirAdmin, espacoController.atualizarEspaco);
router.delete('/:id', exigirAutenticacao, exigirContaAtiva, exigirAdmin, espacoController.excluirEspaco);

// Interações sociais no perfil do estabelecimento (RN11 & RN12)
router.post('/:id/curtir', exigirAutenticacao, exigirContaAtiva, socialController.alternarCurtidaEspaco);
router.post('/:id/seguir', exigirAutenticacao, exigirContaAtiva, socialController.alternarSeguirEspaco);
router.get('/:id/comunicados', socialController.listarComunicadosEspaco);
router.post('/:id/comunicados', exigirAutenticacao, exigirContaAtiva, exigirAdmin, socialController.criarComunicadoEspaco);

// Sub-recurso: Relatos Colaborativos / Crowdsourcing (/api/espacos/:id/avaliacoes)
router.get('/:id/avaliacoes', espacoController.listarAvaliacoesPorEspaco);
router.post('/:id/avaliacoes', autenticarOpcional, espacoController.criarAvaliacaoCrowdsourcing);

module.exports = router;
