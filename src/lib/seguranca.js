const crypto = require('crypto');

const COMPRIMENTO_CHAVE_SCRYPT = 64;

function obterSegredoAuth() {
  const segredoEnv = process.env.AUTH_SECRET ? String(process.env.AUTH_SECRET).trim() : '';

  if (process.env.NODE_ENV === 'production') {
    if (!segredoEnv || segredoEnv.length < 32) {
      throw new Error(
        'Configuração insegura: defina AUTH_SECRET com pelo menos 32 caracteres em NODE_ENV=production.'
      );
    }
    return segredoEnv;
  }

  return segredoEnv || 'spotstudy_waze_dev_secret_2026';
}

function obterExpiracaoSegundos() {
  const horas = Number(process.env.AUTH_EXPIRACAO_HORAS);
  const horasValidas = Number.isFinite(horas) && horas > 0 ? horas : 24;
  return Math.floor(horasValidas * 60 * 60);
}

/**
 * Gera hash seguro de senha com salt aleatório de 16 bytes usando crypto.scrypt nativo.
 * Formato persistido: "<saltHex>:<hashHex>"
 * @param {string} senhaPura
 * @returns {string}
 */
function gerarHashSenha(senhaPura) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivado = crypto
    .scryptSync(String(senhaPura), salt, COMPRIMENTO_CHAVE_SCRYPT)
    .toString('hex');
  return `${salt}:${derivado}`;
}

/**
 * Verifica senha contra hash scrypt usando comparação em tempo constante (timingSafeEqual).
 * @param {string} senhaPura
 * @param {string} senhaHashArmazenada
 * @returns {boolean}
 */
function verificarSenha(senhaPura, senhaHashArmazenada) {
  if (!senhaPura || !senhaHashArmazenada || !String(senhaHashArmazenada).includes(':')) {
    return false;
  }

  const [salt, hashHexOriginal] = String(senhaHashArmazenada).split(':');
  if (!salt || !hashHexOriginal) return false;

  const bufferOriginal = Buffer.from(hashHexOriginal, 'hex');
  const bufferTentativa = crypto.scryptSync(
    String(senhaPura),
    salt,
    bufferOriginal.length
  );

  if (bufferOriginal.length !== bufferTentativa.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufferOriginal, bufferTentativa);
}

/**
 * Assina um token stateless padrão JWT (HS256) usando crypto nativo do Node.js.
 * @param {{ id: number, nome: string, email: string, papel: string }} usuario
 * @returns {string}
 */
function gerarTokenAcesso(usuario) {
  const agoraSegundos = Math.floor(Date.now() / 1000);
  const cabecalho = { alg: 'HS256', typ: 'JWT' };
  const carga = {
    sub: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    papel: usuario.papel,
    iat: agoraSegundos,
    exp: agoraSegundos + obterExpiracaoSegundos(),
  };

  const cabecalhoB64 = Buffer.from(JSON.stringify(cabecalho)).toString('base64url');
  const cargaB64 = Buffer.from(JSON.stringify(carga)).toString('base64url');
  const assinaturaB64 = crypto
    .createHmac('sha256', obterSegredoAuth())
    .update(`${cabecalhoB64}.${cargaB64}`)
    .digest('base64url');

  return `${cabecalhoB64}.${cargaB64}.${assinaturaB64}`;
}

/**
 * Valida a assinatura HMAC-SHA256 e a expiração de um token Bearer.
 * Retorna os dados decodificados do usuário ou null se inválido/expirado.
 * @param {string} token
 * @returns {{ id: number, nome: string, email: string, papel: string, iat: number, exp: number } | null}
 */
function verificarTokenAcesso(token) {
  if (!token || typeof token !== 'string') return null;

  const partes = token.trim().split('.');
  if (partes.length !== 3) return null;

  const [cabecalhoB64, cargaB64, assinaturaRecebida] = partes;
  if (!cabecalhoB64 || !cargaB64 || !assinaturaRecebida) return null;

  const assinaturaEsperada = crypto
    .createHmac('sha256', obterSegredoAuth())
    .update(`${cabecalhoB64}.${cargaB64}`)
    .digest('base64url');

  const bufRecebida = Buffer.from(assinaturaRecebida);
  const bufEsperada = Buffer.from(assinaturaEsperada);

  if (
    bufRecebida.length !== bufEsperada.length ||
    !crypto.timingSafeEqual(bufRecebida, bufEsperada)
  ) {
    return null;
  }

  try {
    const carga = JSON.parse(Buffer.from(cargaB64, 'base64url').toString('utf8'));
    const agoraSegundos = Math.floor(Date.now() / 1000);

    if (!carga.exp || carga.exp <= agoraSegundos || !carga.sub) {
      return null;
    }

    return {
      id: Number(carga.sub),
      nome: carga.nome,
      email: carga.email,
      papel: carga.papel,
      iat: carga.iat,
      exp: carga.exp,
    };
  } catch (_erro) {
    return null;
  }
}

module.exports = {
  obterSegredoAuth,
  gerarHashSenha,
  verificarSenha,
  gerarTokenAcesso,
  verificarTokenAcesso,
};
