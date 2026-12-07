const express = require('express');
const socialController = require('../controllers/social.controller');
const {
  autenticarOpcional,
  exigirAutenticacao,
  exigirContaAtiva,
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Diretório e busca de perfis (/api/perfis)
router.get('/', autenticarOpcional, socialController.buscarPerfis);
router.get('/meu', exigirAutenticacao, socialController.obterMeuPerfil);
router.patch('/meu', exigirAutenticacao, exigirContaAtiva, socialController.atualizarMeuPerfil);
router.get('/:identificador', autenticarOpcional, socialController.obterPerfilPorIdentificador);

// Interações sociais em perfis de pessoas
router.post('/:id/curtir', exigirAutenticacao, exigirContaAtiva, socialController.alternarCurtidaPerfil);
router.post('/:id/seguir', exigirAutenticacao, exigirContaAtiva, socialController.alternarSeguirUsuario);

module.exports = router;
