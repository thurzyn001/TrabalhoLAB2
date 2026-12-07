const express = require('express');
const authController = require('../controllers/auth.controller');
const { exigirAutenticacao, exigirAdmin } = require('../middlewares/auth.middleware');
const { criarRateLimiter } = require('../middlewares/seguranca.middleware');

const router = express.Router();

const limiteAuthPorJanela = Number(process.env.AUTH_RATE_LIMIT_MAX) || 30;
const rateLimiterAuth = criarRateLimiter({
  janelaMs: 15 * 60 * 1000,
  maxRequisicoes: limiteAuthPorJanela,
  mensagem: 'Muitas tentativas de autenticação. Aguarde alguns minutos e tente novamente.',
});

// Rotas públicas de autenticação com proteção contra força bruta
router.post('/login', rateLimiterAuth, authController.login);
router.post('/registro', rateLimiterAuth, authController.registrar);

// Rotas protegidas por sessão autenticada
router.get('/me', exigirAutenticacao, authController.obterPerfil);
router.get('/usuarios', exigirAutenticacao, exigirAdmin, authController.listarUsuarios);

module.exports = router;
