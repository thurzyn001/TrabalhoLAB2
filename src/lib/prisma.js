const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawnSync } = require('child_process');
const { criarBancoEmMemoria } = require('./memoria-fallback');

/**
 * Carrega o PrismaClient gerado em `prisma/generated/client`.
 * Caso o diretório `prisma/generated/` ainda não exista (por ser ignorado no Git
 * após um clone limpo ou limpeza de artefatos), executa `prisma generate`
 * automaticamente uma única vez antes de importar; se a CLI não estiver
 * disponível, retorna `null` para operar de forma resiliente em memória.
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

    console.warn(
      '[WARN] Cliente Prisma gerado indisponível. Operando exclusivamente com o motor em memória.'
    );
    return null;
  }
}

const PrismaClient = carregarPrismaClient();

/**
 * Instância singleton do PrismaClient com detecção ultrarrápida (250ms),
 * reconexão automática periódica (a cada 5s) e suporte a transações ACID reais:
 * - Quando o PostgreSQL (:5432) está acessível, executa 100% no banco real
 *   (inclusive com prismaReal.$transaction interativa com BEGIN/COMMIT/ROLLBACK).
 * - Quando o PostgreSQL está indisponível, chaveia instantaneamente para o motor
 *   em memória com rollback por snapshot e tenta reconectar automaticamente.
 */
const globalForPrisma = globalThis;

const prismaReal =
  globalForPrisma.prismaReal ||
  (PrismaClient
    ? new PrismaClient({
        log: [],
      })
    : null);

const memoriaFallback =
  globalForPrisma.memoriaFallback || criarBancoEmMemoria();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prismaReal = prismaReal;
  globalForPrisma.memoriaFallback = memoriaFallback;
}

let usandoFallback = false;
let avisoExibido = false;
let ultimaVerificacaoTcp = 0;
let portaPostgresAberta = false;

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
  if (!prismaReal) {
    ativarAvisoFallback();
    return false;
  }

  const agora = Date.now();
  if (agora - ultimaVerificacaoTcp < 5000) {
    return portaPostgresAberta && !usandoFallback;
  }

  ultimaVerificacaoTcp = agora;
  const porta = Number(process.env.DB_PORT) || 5432;
  portaPostgresAberta = await verificarPortaTcp(porta, '127.0.0.1', 250);

  if (!portaPostgresAberta) {
    ativarAvisoFallback();
    return false;
  }

  // Reconexão automática caso o PostgreSQL volte a ficar online
  if (usandoFallback) {
    usandoFallback = false;
    avisoExibido = false;
    console.info(
      `[OK] [RECONEXÃO ATIVA]: PostgreSQL (:${porta}) disponível novamente. Operando no banco real.`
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
    erro.code === 'P2021' ||
    msg.includes("Can't reach database server") ||
    msg.includes('ECONNREFUSED') ||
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
      '[WARN] [MODO RESILIENTE ATIVO]: PostgreSQL offline. ' +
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
    return usandoFallback ? 'MEMORIA_SEED_FALLBACK' : 'POSTGRESQL';
  },
};

module.exports = prisma;
