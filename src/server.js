const app = require('./app');
const prisma = require('./lib/prisma');

const PORT = Number(process.env.PORT) || 3000;

const server = app.listen(PORT, () => {
  console.log('==================================================================');
  console.log('[ONLINE] SpotStudy rodando!');
  console.log(`[WEB]    Interface / Servidor: http://localhost:${PORT}`);
  console.log(`[HEALTH] Healthcheck API:      http://localhost:${PORT}/api/health`);
  console.log(`[API]    Endpoint Espaços:     http://localhost:${PORT}/api/espacos`);
  console.log('==================================================================');
});

async function encerrarServidor(sinal) {
  console.log(`\n[STOP] Sinal ${sinal} recebido. Encerrando servidor e conexões do Prisma...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => encerrarServidor('SIGINT'));
process.on('SIGTERM', () => encerrarServidor('SIGTERM'));
