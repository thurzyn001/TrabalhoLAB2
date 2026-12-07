const path = require('path');
const { spawnSync } = require('child_process');

const raizProjeto = path.resolve(__dirname, '..');
const cliPrisma = path.join(raizProjeto, 'node_modules', 'prisma', 'build', 'index.js');

function ehUrlBancoRemoto(urlBanco) {
  if (!urlBanco || typeof urlBanco !== 'string') return false;
  try {
    const parsed = new URL(urlBanco.trim());
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
      return false;
    }
    const host = (parsed.hostname || '').toLowerCase();
    if (!host || host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return false;
    }
    return true;
  } catch (_erro) {
    return false;
  }
}

function executarComando(comando, args, envExtra = {}) {
  const resultado = spawnSync(comando, args, {
    cwd: raizProjeto,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...envExtra,
    },
  });

  if (resultado.status !== 0) {
    throw new Error(
      `Falha ao executar "${comando} ${args.join(' ')}" (exit code ${resultado.status ?? 'desconhecido'}).`
    );
  }
}

async function popularSeBancoVazio(urlDireta) {
  const { PrismaClient } = require('../prisma/generated/client');
  const client = new PrismaClient({
    datasources: {
      db: {
        url: urlDireta,
      },
    },
    log: [],
  });

  try {
    const totalUsuarios = await client.usuario.count();
    if (totalUsuarios > 0) {
      console.log(
        `[BUILD] Banco PostgreSQL já populado (${totalUsuarios} usuário(s)). Seed inicial preservado.`
      );
      return;
    }
  } finally {
    await client.$disconnect().catch(() => {});
  }

  console.log('[BUILD] Banco PostgreSQL vazio detectado. Executando seed inicial oficial...');
  executarComando(process.execPath, [path.join(raizProjeto, 'prisma', 'seed.js')], {
    DATABASE_URL: urlDireta,
    DATABASE_URL_POOLED: urlDireta,
  });
}

async function main() {
  console.log('[BUILD] Gerando Prisma Client (alvos nativo + rhel-openssl-3.0.x)...');
  executarComando(process.execPath, [cliPrisma, 'generate']);

  const urlDireta = (
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    ''
  ).trim();

  if (!ehUrlBancoRemoto(urlDireta)) {
    console.log(
      '[BUILD] DATABASE_URL remota não configurada. Pulando migrations automáticas (modo fallback em memória ativo até conectar PostgreSQL na nuvem).'
    );
    return;
  }

  console.log('[BUILD] Aplicando migrations pendentes no PostgreSQL remoto (prisma migrate deploy)...');
  executarComando(process.execPath, [cliPrisma, 'migrate', 'deploy'], {
    DATABASE_URL: urlDireta,
  });

  await popularSeBancoVazio(urlDireta);
  console.log('[BUILD] Build Vercel + Prisma concluído com sucesso.');
}

if (require.main === module) {
  main().catch((erro) => {
    console.error('[BUILD][ERRO]', erro.message || erro);
    process.exit(1);
  });
}

module.exports = {
  ehUrlBancoRemoto,
};
