const express = require('express');
const moderacaoController = require('../controllers/moderacao.controller');
const {
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Rotas administrativas de moderação (/api/admin/usuarios)
router.post(
  '/usuarios/:id/suspender',
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  moderacaoController.suspenderUsuario
);
router.post(
  '/usuarios/:id/banir',
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  moderacaoController.banirUsuario
);
router.post(
  '/usuarios/:id/reativar',
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  moderacaoController.reativarUsuario
);
router.get(
  '/usuarios/:id/moderacao',
  exigirAutenticacao,
  exigirAdmin,
  moderacaoController.listarHistoricoModeracao
);

module.exports = router;
