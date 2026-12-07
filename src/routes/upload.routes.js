const express = require('express');
const uploadController = require('../controllers/upload.controller');
const { exigirAutenticacao, exigirContaAtiva } = require('../middlewares/auth.middleware');

const router = express.Router();

// Limite dedicado de 6 MB apenas para o endpoint de upload Base64 validado (avatar <= 2MB, banner <= 4MB)
router.post(
  '/imagem',
  express.json({ limit: '6mb' }),
  exigirAutenticacao,
  exigirContaAtiva,
  uploadController.enviarImagem
);

module.exports = router;
