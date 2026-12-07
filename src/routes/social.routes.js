const express = require('express');
const socialController = require('../controllers/social.controller');
const {
  exigirAutenticacao,
  exigirContaAtiva,
  exigirAdminOuDonoVerificado,
} = require('../middlewares/auth.middleware');

const avaliacaoRouter = express.Router();
avaliacaoRouter.put('/:id/reacao', exigirAutenticacao, exigirContaAtiva, socialController.reagirAvaliacao);
avaliacaoRouter.delete('/:id', exigirAutenticacao, exigirContaAtiva, socialController.excluirAvaliacao);

const amizadeRouter = express.Router();
amizadeRouter.get('/', exigirAutenticacao, socialController.listarAmizades);
amizadeRouter.post('/solicitar', exigirAutenticacao, exigirContaAtiva, socialController.solicitarAmizade);
amizadeRouter.patch('/:id/responder', exigirAutenticacao, exigirContaAtiva, socialController.responderAmizade);
amizadeRouter.delete('/:id', exigirAutenticacao, exigirContaAtiva, socialController.removerAmizade);

const comunicadoRouter = express.Router();
comunicadoRouter.delete('/:id', exigirAutenticacao, exigirContaAtiva, exigirAdminOuDonoVerificado, socialController.excluirComunicadoEspaco);

const notificacaoRouter = express.Router();
notificacaoRouter.get('/', exigirAutenticacao, socialController.listarNotificacoes);
notificacaoRouter.patch('/ler-todas', exigirAutenticacao, socialController.marcarTodasNotificacoesLidas);
notificacaoRouter.patch('/:id/lida', exigirAutenticacao, socialController.marcarNotificacaoLida);

const feedRouter = express.Router();
feedRouter.get('/', exigirAutenticacao, socialController.obterFeedRede);

module.exports = {
  avaliacaoRouter,
  amizadeRouter,
  comunicadoRouter,
  notificacaoRouter,
  feedRouter,
};
