const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawnSync } = require('child_process');
const { criarBancoEmMemoria } = require('./memoria-fallback');

const COOLDOWN_RECONEXAO_LOCAL_MS = 5000;
const COOLDOWN_RECONEXAO_REMOTA_MS = 10000;

/**
 * Resolve a string de conexão PostgreSQL para runtime.
 * Prioriza URLs com connection pooling (ex.: Prisma Postgres / Neon / Supabase)
 * quando configuradas, mantendo fallback transparente para DATABASE_URL.
 */
function obterUrlBancoRuntime(env = process.env) {
  return String(
    env.DATABASE_URL_POOLED ||
      env.POSTGRES_PRISMA_URL ||
      env.DATABASE_URL ||
      env.POSTGRES_URL ||
      ''
  ).trim();
}

/**
 * Extrai host, porta e classificação local/remota a partir de uma URL PostgreSQL.
 */
function extrairDestinoPostgres(urlBanco, env = process.env) {
  if (!urlBanco || typeof urlBanco !== 'string') return null;
  try {
    const parsed = new URL(urlBanco.trim());
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
      return null;
    }
    const host = String(parsed.hostname || '').toLowerCase();
    if (!host) return null;

    const ehLocal =
      host === 'localhost' || host === '127.0.0.1' || host === '::1';
    const porta =
      Number(parsed.port) ||
      (ehLocal ? Number(env.DB_PORT) || 5432 : 5432);

    return { host, porta, ehLocal };
  } catch (_erro) {
    return null;
  }
}

/**
 * Carrega o PrismaClient gerado em `prisma/generated/client`.
 * Em ambiente local, se o diretório `prisma/generated/` ainda não existir
 * (após um clone limpo), executa `prisma generate` automaticamente uma única vez.
 */
function carregarPrismaClient() {
  try {
    return require('../../prisma/generated/client').PrismaClient;
  } catch (erroInicial) {
    const mensagem = String((erroInicial && erroInicial.message) || '').replace(/\\/g, '/');
    if (
      !erroInicial ||
      erroInicial.code !== 'MODULE_NOT_FOUND' ||
      !mensagem.includes('generated/client')
    ) {
      throw erroInicial;
    }

    if (!process.env.VERCEL) {
      const raizProjeto = path.resolve(__dirname, '..', '..');
      const cliPrisma = path.join(raizProjeto, 'node_modules', 'prisma', 'build', 'index.js');

      if (fs.existsSync(cliPrisma)) {
        console.info(
          '[INFO] Cliente Prisma ausente em prisma/generated/client. Executando prisma generate automaticamente...'
        );
        const resultado = spawnSync(process.execPath, [cliPrisma, 'generate'], {
          cwd: raizProjeto,
          stdio: 'inherit',
        });

        if (resultado.status === 0) {
          return require('../../prisma/generated/client').PrismaClient;
        }
      }
    }

    console.warn(
      '[WARN] Cliente Prisma gerado indisponível. Operando exclusivamente com o motor em memória.'
    );
    return null;
  }
}

const PrismaClient = carregarPrismaClient();
const urlBancoRuntime = obterUrlBancoRuntime();
const destinoBancoRuntime = extrairDestinoPostgres(urlBancoRuntime);

/**
 * Instância singleton do PrismaClient com suporte tanto a PostgreSQL local
 * (pré-check TCP 250ms + reconexão a cada 5s) quanto a PostgreSQL remoto na nuvem
 * (Prisma Postgres / Neon / Supabase via TLS/PgBouncer sem dependência de 127.0.0.1),
 * mantendo fallback instantâneo em memória com transações ACID em caso de indisponibilidade.
 */
const globalForPrisma = globalThis;

const prismaReal =
  globalForPrisma.prismaReal ||
  (PrismaClient && destinoBancoRuntime
    ? new PrismaClient({
        datasources: {
          db: {
            url: urlBancoRuntime,
          },
        },
        log: [],
      })
    : null);

const memoriaFallback =
  globalForPrisma.memoriaFallback || criarBancoEmMemoria();

globalForPrisma.prismaReal = prismaReal;
globalForPrisma.memoriaFallback = memoriaFallback;

let usandoFallback = !prismaReal || !destinoBancoRuntime;
let avisoExibido = false;
let ultimaVerificacaoTcp = 0;
let portaPostgresAberta = Boolean(
  prismaReal && destinoBancoRuntime && !destinoBancoRuntime.ehLocal
);

function verificarPortaTcp(porta = 5432, host = '127.0.0.1', timeoutMs = 250) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let finalizado = false;

    const concluir = (disponivel) => {
      if (!finalizado) {
        finalizado = true;
        socket.destroy();
        resolve(disponivel);
      }
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => concluir(true));
    socket.once('timeout', () => concluir(false));
    socket.once('error', () => concluir(false));

    socket.connect(porta, host);
  });
}

async function bancoPostgresEstaAcessivel() {
  if (!prismaReal || !destinoBancoRuntime) {
    ativarAvisoFallback();
    return false;
  }

  // Em funções serverless da Vercel não existe PostgreSQL em localhost/127.0.0.1
  if (process.env.VERCEL && destinoBancoRuntime.ehLocal) {
    ativarAvisoFallback();
    return false;
  }

  const agora = Date.now();

  // PostgreSQL remoto na nuvem (Prisma Postgres, Neon, Supabase, RDS, etc.):
  // delega handshake TLS/pooler ao próprio PrismaClient e só pausa por cooldown após falha real.
  if (!destinoBancoRuntime.ehLocal) {
    if (!usandoFallback) {
      portaPostgresAberta = true;
      return true;
    }

    if (agora - ultimaVerificacaoTcp < COOLDOWN_RECONEXAO_REMOTA_MS) {
      return false;
    }

    ultimaVerificacaoTcp = agora;
    usandoFallback = false;
    portaPostgresAberta = true;
    return true;
  }

  // PostgreSQL local (Docker / serviço local): pré-check TCP ultrarrápido de 250ms
  if (agora - ultimaVerificacaoTcp < COOLDOWN_RECONEXAO_LOCAL_MS) {
    return portaPostgresAberta && !usandoFallback;
  }

  ultimaVerificacaoTcp = agora;
  const hostLocal =
    destinoBancoRuntime.host === 'localhost' ? '127.0.0.1' : destinoBancoRuntime.host;
  portaPostgresAberta = await verificarPortaTcp(
    destinoBancoRuntime.porta,
    hostLocal,
    250
  );

  if (!portaPostgresAberta) {
    ativarAvisoFallback();
    return false;
  }

  // Reconexão automática caso o PostgreSQL local volte a ficar online
  if (usandoFallback) {
    usandoFallback = false;
    avisoExibido = false;
    console.info(
      `[OK] [RECONEXÃO ATIVA]: PostgreSQL (${hostLocal}:${destinoBancoRuntime.porta}) disponível novamente. Operando no banco real.`
    );
  }

  return true;
}

function ehErroConexaoBanco(erro) {
  if (!erro) return false;
  const msg = String(erro.message || '');
  return (
    erro.name === 'PrismaClientInitializationError' ||
    erro.code === 'P1001' ||
    erro.code === 'P1002' ||
    erro.code === 'P1003' ||
    erro.code === 'P1008' ||
    erro.code === 'P2021' ||
    msg.includes("Can't reach database server") ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('does not exist in the current database')
  );
}

function ativarAvisoFallback() {
  usandoFallback = true;
  portaPostgresAberta = false;
  ultimaVerificacaoTcp = Date.now();
  if (!avisoExibido) {
    avisoExibido = true;
    console.warn(
      '[WARN] [MODO RESILIENTE ATIVO]: PostgreSQL offline ou não configurado. ' +
        'Operando instantaneamente com o banco em memória pré-populado (Seed Oficial)!'
    );
  }
}

function criarProxyModel(nomeModel) {
  return new Proxy(
    {},
    {
      get(_target, metodo) {
        return async (...args) => {
          const acessivel = await bancoPostgresEstaAcessivel();
          if (!acessivel) {
            return memoriaFallback[nomeModel][metodo](...args);
          }
          try {
            return await prismaReal[nomeModel][metodo](...args);
          } catch (erro) {
            if (ehErroConexaoBanco(erro)) {
              ativarAvisoFallback();
              return memoriaFallback[nomeModel][metodo](...args);
            }
            throw erro;
          }
        };
      },
    }
  );
}

const prisma = {
  usuario: criarProxyModel('usuario'),
  espaco: criarProxyModel('espaco'),
  reserva: criarProxyModel('reserva'),
  avaliacaoCrowdsourcing: criarProxyModel('avaliacaoCrowdsourcing'),
  curtidaAvaliacao: criarProxyModel('curtidaAvaliacao'),
  curtidaPerfilUsuario: criarProxyModel('curtidaPerfilUsuario'),
  curtidaEspaco: criarProxyModel('curtidaEspaco'),
  seguidorUsuario: criarProxyModel('seguidorUsuario'),
  seguidorEspaco: criarProxyModel('seguidorEspaco'),
  amizade: criarProxyModel('amizade'),
  comunicadoEspaco: criarProxyModel('comunicadoEspaco'),
  notificacao: criarProxyModel('notificacao'),
  registroModeracao: criarProxyModel('registroModeracao'),
  registroModeracaoEspaco: criarProxyModel('registroModeracaoEspaco'),

  async $queryRaw(...args) {
    const acessivel = await bancoPostgresEstaAcessivel();
    if (!acessivel) {
      return memoriaFallback.$queryRaw(...args);
    }
    try {
      return await prismaReal.$queryRaw(...args);
    } catch (erro) {
      if (ehErroConexaoBanco(erro)) {
        ativarAvisoFallback();
        return memoriaFallback.$queryRaw(...args);
      }
      throw erro;
    }
  },

  /**
   * Executa transação ACID real:
   * - Callback interativo `async (tx) => ...` (recomendado): utiliza `prismaReal.$transaction(fn)`
   *   no PostgreSQL ou transação com snapshot + rollback completo no motor em memória.
   * - Array de Promises (compatibilidade legada): executa com Promise.all.
   */
  async $transaction(fnOuOperacoes, opcoes) {
    if (typeof fnOuOperacoes === 'function') {
      const acessivel = await bancoPostgresEstaAcessivel();
      if (!acessivel) {
        return memoriaFallback.$transaction(fnOuOperacoes);
      }
      try {
        return await prismaReal.$transaction(fnOuOperacoes, opcoes);
      } catch (erro) {
        if (ehErroConexaoBanco(erro)) {
          ativarAvisoFallback();
          return memoriaFallback.$transaction(fnOuOperacoes);
        }
        throw erro;
      }
    }

    return Promise.all(fnOuOperacoes);
  },

  async $disconnect() {
    if (prismaReal && portaPostgresAberta && !usandoFallback) {
      await prismaReal.$disconnect().catch(() => {});
    }
  },

  obterModoConexao() {
    return !prismaReal || !destinoBancoRuntime || usandoFallback
      ? 'MEMORIA_SEED_FALLBACK'
      : 'POSTGRESQL';
  },

  obterUrlBancoRuntime,
  extrairDestinoPostgres,
};

module.exports = prisma;
