require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const prisma = require('./lib/prisma');
const authRoutes = require('./routes/auth.routes');
const espacoRoutes = require('./routes/espaco.routes');
const reservaRoutes = require('./routes/reserva.routes');

const app = express();

// Middlewares Globais
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir arquivos estáticos do Frontend (pasta public/)
app.use(express.static(path.join(__dirname, '..', 'public')));

// Rota de Healthcheck da API e Conexão com o Banco de Dados
app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({
      status: 'OK',
      servico: 'Waze de Espaços de Estudo e Coworking API (MVP Nº 20)',
      bancoDeDados: 'CONECTADO',
      timestamp: new Date().toISOString(),
    });
  } catch (erro) {
    return res.status(500).json({
      erro: true,
      status: 'DEGRADED',
      servico: 'Waze de Espaços de Estudo e Coworking API (MVP Nº 20)',
      bancoDeDados: 'DESCONECTADO',
      mensagem: 'Não foi possível conectar ao banco PostgreSQL. Verifique se o container Docker está ativo.',
      detalhes: erro.message,
    });
  }
});

// Registro das Rotas da API (Autenticação, Espaços, Crowdsourcing e Reservas Rápidas)
app.use('/api/auth', authRoutes);
app.use('/api/espacos', espacoRoutes);
app.use('/api/reservas', reservaRoutes);

// Middleware 404 para rotas de API inexistentes
app.use('/api/*', (req, res) => {
  return res.status(404).json({
    erro: true,
    mensagem: `Rota '${req.method} ${req.originalUrl}' não encontrada na API.`,
  });
});

// Middleware Global de Tratamento de Erros Inesperados (JSON malformado, etc.)
app.use((err, req, res, next) => {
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
    detalhes: err.message,
  });
});

module.exports = app;
