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

// Rotas administrativas de verificação de donos de loja (/api/admin/verificacoes)
router.get(
  '/verificacoes',
  exigirAutenticacao,
  exigirAdmin,
  moderacaoController.listarVerificacoesDonos
);
router.post(
  '/verificacoes/:id/aprovar',
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  moderacaoController.aprovarVerificacaoDono
);
router.post(
  '/verificacoes/:id/rejeitar',
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  moderacaoController.rejeitarVerificacaoDono
);

// Rotas administrativas de moderação de estabelecimentos (/api/admin/espacos)
router.get(
  '/espacos',
  exigirAutenticacao,
  exigirAdmin,
  moderacaoController.listarEspacosModeracao
);
router.post(
  '/espacos/:id/suspender',
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  moderacaoController.suspenderEspaco
);
router.post(
  '/espacos/:id/banir',
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  moderacaoController.banirEspaco
);
router.post(
  '/espacos/:id/reativar',
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdmin,
  moderacaoController.reativarEspaco
);
router.get(
  '/espacos/:id/moderacao',
  exigirAutenticacao,
  exigirAdmin,
  moderacaoController.listarHistoricoModeracaoEspaco
);

module.exports = router;
