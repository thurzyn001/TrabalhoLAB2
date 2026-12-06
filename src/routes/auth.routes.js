const express = require('express');
const authController = require('../controllers/auth.controller');
const { exigirAutenticacao, exigirAdmin } = require('../middlewares/auth.middleware');

const router = express.Router();

// Rotas públicas de autenticação
router.post('/login', authController.login);
router.post('/registro', authController.registrar);

// Rotas protegidas por sessão autenticada
router.get('/me', exigirAutenticacao, authController.obterPerfil);
router.get('/usuarios', exigirAutenticacao, exigirAdmin, authController.listarUsuarios);

module.exports = router;
