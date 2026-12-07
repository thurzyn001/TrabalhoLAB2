/**
 * Middlewares nativos de segurança HTTP e proteção contra força bruta (RNF06).
 * Sem dependências externas, conforme diretriz do AGENTS.md.
 */

function aplicarHeadersSeguranca(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  return next();
}

/**
 * Cria um middleware de rate limiting em memória por endereço IP.
 * @param {{ janelaMs?: number, maxRequisicoes?: number, mensagem?: string }} opcoes
 */
function criarRateLimiter(opcoes = {}) {
  const janelaMs = Number(opcoes.janelaMs) || 15 * 60 * 1000;
  const maxRequisicoes = Number(opcoes.maxRequisicoes) || 30;
  const mensagem =
    opcoes.mensagem ||
    'Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.';

  const registrosPorIp = new Map();

  const limparExpirados = setInterval(() => {
    const agora = Date.now();
    for (const [ip, entrada] of registrosPorIp.entries()) {
      if (entrada.resetEm <= agora) {
        registrosPorIp.delete(ip);
      }
    }
  }, Math.min(janelaMs, 5 * 60 * 1000));

  if (typeof limparExpirados.unref === 'function') {
    limparExpirados.unref();
  }

  return function middlewareRateLimit(req, res, next) {
    const ip =
      String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'desconhecido';

    const agora = Date.now();
    let registro = registrosPorIp.get(ip);

    if (!registro || registro.resetEm <= agora) {
      registro = {
        contagem: 0,
        resetEm: agora + janelaMs,
      };
      registrosPorIp.set(ip, registro);
    }

    registro.contagem += 1;

    const restante = Math.max(0, maxRequisicoes - registro.contagem);
    res.setHeader('X-RateLimit-Limit', String(maxRequisicoes));
    res.setHeader('X-RateLimit-Remaining', String(restante));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(registro.resetEm / 1000)));

    if (registro.contagem > maxRequisicoes) {
      return res.status(429).json({
        erro: true,
        mensagem,
      });
    }

    return next();
  };
}

module.exports = {
  aplicarHeadersSeguranca,
  criarRateLimiter,
};
