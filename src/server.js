const app = require('./app');
const prisma = require('./lib/prisma');

const PORT = Number(process.env.PORT) || 3000;

const server = app.listen(PORT, () => {
  console.log('==================================================================');
  console.log(`🚀 Waze de Espaços de Estudo & Coworking (MVP Nº 20) rodando!`);
  console.log(`🌐 Interface / Servidor: http://localhost:${PORT}`);
  console.log(`🩺 Healthcheck API:      http://localhost:${PORT}/api/health`);
  console.log(`📍 Endpoint Espaços:     http://localhost:${PORT}/api/espacos`);
  console.log('==================================================================');
});

async function encerrarServidor(sinal) {
  console.log(`\n🛑 Sinal ${sinal} recebido. Encerrando servidor e conexões do Prisma...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => encerrarServidor('SIGINT'));
process.on('SIGTERM', () => encerrarServidor('SIGTERM'));
