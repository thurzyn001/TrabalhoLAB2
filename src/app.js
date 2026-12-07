require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const prisma = require('./lib/prisma');
const { aplicarHeadersSeguranca } = require('./middlewares/seguranca.middleware');
const authRoutes = require('./routes/auth.routes');
const espacoRoutes = require('./routes/espaco.routes');
const reservaRoutes = require('./routes/reserva.routes');
const uploadRoutes = require('./routes/upload.routes');
const adminRoutes = require('./routes/admin.routes');
const perfilRoutes = require('./routes/perfil.routes');
const {
  avaliacaoRouter,
  amizadeRouter,
  comunicadoRouter,
  notificacaoRouter,
  feedRouter,
} = require('./routes/social.routes');

const app = express();
const emProducao = process.env.NODE_ENV === 'production';

// Desabilita assinatura X-Powered-By e aplica headers defensivos
app.disable('x-powered-by');
app.use(aplicarHeadersSeguranca);

// Configuração de CORS parametrizável por ambiente (CORS_ORIGIN)
const origensConfiguradas = String(process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors(
    origensConfiguradas.length > 0
      ? { origin: origensConfiguradas }
      : undefined
  )
);

// Rota de upload validado de imagens (limite próprio de 6 MB antes do limite global de 100 KB)
app.use('/api/uploads', uploadRoutes);

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Servir arquivos estáticos do Frontend (pasta public/)
app.use(express.static(path.join(__dirname, '..', 'public')));

// Rota de Healthcheck da API e Transparência do Modo de Persistência (RNF02)
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const modoPersistencia = prisma.obterModoConexao();
    return res.status(200).json({
      status: 'OK',
      servico: 'SpotStudy API',
      bancoDeDados:
        modoPersistencia === 'MEMORIA_SEED_FALLBACK'
          ? 'FALLBACK_MEMORIA'
          : 'CONECTADO',
      modoPersistencia,
      timestamp: new Date().toISOString(),
    });
  } catch (erro) {
    return res.status(500).json({
      erro: true,
      status: 'DEGRADED',
      servico: 'SpotStudy API',
      bancoDeDados: 'DESCONECTADO',
      mensagem:
        'Não foi possível conectar ao banco PostgreSQL. Verifique se o serviço está ativo.',
      detalhes: emProducao ? undefined : erro.message,
    });
  }
});

// Registro das Rotas da API (Auth, Espaços, Reservas, Perfis, Social, Moderação e Etapa 3)
app.use('/api/auth', authRoutes);
app.use('/api/espacos', espacoRoutes);
app.use('/api/reservas', reservaRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/perfis', perfilRoutes);
app.use('/api/avaliacoes', avaliacaoRouter);
app.use('/api/amizades', amizadeRouter);
app.use('/api/comunicados', comunicadoRouter);
app.use('/api/notificacoes', notificacaoRouter);
app.use('/api/feed', feedRouter);

// Middleware 404 para rotas de API inexistentes
app.use('/api/*', (req, res) => {
  return res.status(404).json({
    erro: true,
    mensagem: `Rota '${req.method} ${req.originalUrl}' não encontrada na API.`,
  });
});

// Middleware Global de Tratamento de Erros Inesperados (JSON malformado, payload excedido, etc.)
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      erro: true,
      mensagem: 'O arquivo ou conteúdo enviado excede o tamanho máximo permitido.',
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      erro: true,
      mensagem: 'JSON inválido enviado no corpo da requisição.',
    });
  }

  console.error('[ERRO NÃO TRATADO]:', err);
  return res.status(500).json({
    erro: true,
    mensagem: 'Erro interno inesperado no servidor.',
    detalhes: emProducao ? undefined : err.message,
  });
});

module.exports = app;
