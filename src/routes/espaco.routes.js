const express = require('express');
const espacoController = require('../controllers/espaco.controller');
const socialController = require('../controllers/social.controller');
const {
  autenticarOpcional,
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdminOuDonoVerificado,
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Consulta pública de Espaços de Estudo e Coworking (/api/espacos)
router.get('/', autenticarOpcional, espacoController.listarEspacos);
router.get('/:id', autenticarOpcional, espacoController.buscarEspacoPorId);

// Gestão de Espaços (ADMIN ou DONO proprietário verificado - RN05 / RN07 / RN13)
router.post('/', exigirAutenticacao, exigirContaAtiva, exigirAdminOuDonoVerificado, espacoController.criarEspaco);
router.patch('/:id', exigirAutenticacao, exigirContaAtiva, exigirAdminOuDonoVerificado, espacoController.atualizarEspaco);
router.delete('/:id', exigirAutenticacao, exigirContaAtiva, exigirAdminOuDonoVerificado, espacoController.excluirEspaco);

// Interações sociais no perfil do estabelecimento (RN11 & RN12)
router.post('/:id/curtir', exigirAutenticacao, exigirContaAtiva, socialController.alternarCurtidaEspaco);
router.post('/:id/seguir', exigirAutenticacao, exigirContaAtiva, socialController.alternarSeguirEspaco);
router.get('/:id/comunicados', socialController.listarComunicadosEspaco);
router.post('/:id/comunicados', exigirAutenticacao, exigirContaAtiva, exigirAdminOuDonoVerificado, socialController.criarComunicadoEspaco);

// Sub-recurso: Relatos Colaborativos / Crowdsourcing (/api/espacos/:id/avaliacoes)
router.get('/:id/avaliacoes', espacoController.listarAvaliacoesPorEspaco);
router.post('/:id/avaliacoes', autenticarOpcional, espacoController.criarAvaliacaoCrowdsourcing);

module.exports = router;
