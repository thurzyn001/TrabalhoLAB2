const uploadService = require('../services/upload.service');
const { tratarErroController } = require('./espaco.controller');

async function enviarImagem(req, res) {
  try {
    const resultado = await uploadService.salvarImagemUpload(req.body);
    return res.status(201).json({
      mensagem: 'Imagem validada e enviada com sucesso!',
      ...resultado,
    });
  } catch (erro) {
    return tratarErroController(res, erro, 'enviar imagem');
  }
}

module.exports = {
  enviarImagem,
};
