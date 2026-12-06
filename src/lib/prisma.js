const net = require('net');
const { PrismaClient } = require('@prisma/client');
const { criarBancoEmMemoria } = require('./memoria-fallback');

/**
 * Instância singleton do PrismaClient com detecção ultrarrápida (200ms):
 * - Quando o container PostgreSQL (Docker) está ativo na porta 5432, executa 100% no PostgreSQL real.
 * - Caso a porta 5432 não esteja aberta (ex: máquina aguardando reinício do Windows para ativar
 *   a virtualização do WSL 2 / Docker), chaveia instantaneamente (sem travar 30s) para o motor
 *   em memória pré-populado com o Seed oficial.
 */
const globalForPrisma = globalThis;

const prismaReal =
  globalForPrisma.prismaReal ||
  new PrismaClient({
    log: [],
  });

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

  return !usandoFallback;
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
  if (!avisoExibido) {
    avisoExibido = true;
    console.warn(
      '⚠️ [MODO RESILIENTE ATIVO]: Container PostgreSQL (:5432) offline. ' +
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

  async $transaction(operacoes) {
    return Promise.all(operacoes);
  },

  async $disconnect() {
    if (portaPostgresAberta && !usandoFallback) {
      await prismaReal.$disconnect().catch(() => {});
    }
  },

  obterModoConexao() {
    return usandoFallback ? 'MEMORIA_SEED_FALLBACK' : 'POSTGRESQL_DOCKER';
  },
};

module.exports = prisma;
