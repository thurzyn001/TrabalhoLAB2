const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { criarErroDominio } = require('./espaco.service');

const DIRETORIO_UPLOADS = path.resolve(__dirname, '..', '..', 'public', 'uploads');

const LIMITES_UPLOAD = {
  AVATAR: {
    maxBytes: 2 * 1024 * 1024, // 2 MB
    rotuloMax: '2 MB',
    dimensaoRecomendada: '400 × 400 px (1:1)',
  },
  BANNER: {
    maxBytes: 4 * 1024 * 1024, // 4 MB
    rotuloMax: '4 MB',
    dimensaoRecomendada: '1200 × 360 px (10:3)',
  },
};

function obterTokenVercelBlob() {
  return String(process.env.BLOB_READ_WRITE_TOKEN || '').trim();
}

function ehUrlVercelBlob(url) {
  return (
    typeof url === 'string' &&
    /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/.+/i.test(url.trim())
  );
}

async function carregarSdkVercelBlob() {
  return import('@vercel/blob');
}

/**
 * Inspeciona magic bytes reais do buffer para impedir arquivos disfarçados ou SVG com XSS.
 */
function detectarTipoImagemPorMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // WebP: RIFF .... WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

/**
 * Valida e persiste uma imagem enviada em Data URL / Base64.
 * - Com BLOB_READ_WRITE_TOKEN configurado: envia ao Vercel Blob (acesso público).
 * - Em ambiente local sem token: grava em public/uploads/.
 */
async function salvarImagemUpload({ tipo, imagemBase64 }) {
  const tipoUpper = String(tipo || '').toUpperCase().trim();
  const regra = LIMITES_UPLOAD[tipoUpper];
  if (!regra) {
    throw criarErroDominio(
      "Tipo de imagem inválido. Utilize 'AVATAR' ou 'BANNER'.",
      400
    );
  }

  const entrada = String(imagemBase64 || '').trim();
  if (!entrada) {
    throw criarErroDominio('Nenhuma imagem foi enviada para upload.', 400);
  }

  // Rejeita explicitamente SVG (risco de XSS) ou data URIs não-imagem
  let base64Puro = entrada;
  const matchDataUri = /^data:([^;]+);base64,(.+)$/i.exec(entrada);
  if (matchDataUri) {
    const mimeDeclarado = matchDataUri[1].toLowerCase().trim();
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mimeDeclarado)) {
      throw criarErroDominio(
        'Formato de imagem não suportado. Envie apenas JPG, PNG ou WebP (SVG não é permitido por segurança).',
        400
      );
    }
    base64Puro = matchDataUri[2];
  }

  // Remove quebras de linha e valida caracteres base64
  const limpo = base64Puro.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/=]+$/.test(limpo)) {
    throw criarErroDominio('Conteúdo de imagem Base64 inválido ou corrompido.', 400);
  }

  const buffer = Buffer.from(limpo, 'base64');
  if (buffer.length < 32) {
    throw criarErroDominio('Arquivo de imagem inválido ou vazio.', 400);
  }

  if (buffer.length > regra.maxBytes) {
    throw criarErroDominio(
      `A imagem excede o limite de ${regra.rotuloMax} para ${tipoUpper === 'AVATAR' ? 'foto de perfil' : 'banner'} (recomendado: ${regra.dimensaoRecomendada}).`,
      400
    );
  }

  const formatoReal = detectarTipoImagemPorMagicBytes(buffer);
  if (!formatoReal) {
    throw criarErroDominio(
      'Arquivo rejeitado na validação de segurança: envie uma imagem real nos formatos JPG, PNG ou WebP.',
      400
    );
  }

  const prefixo = tipoUpper.toLowerCase();
  const nomeArquivo = `${prefixo}-${crypto.randomUUID()}.${formatoReal.ext}`;
  const tokenBlob = obterTokenVercelBlob();

  if (tokenBlob) {
    const { put } = await carregarSdkVercelBlob();
    const blob = await put(`uploads/${nomeArquivo}`, buffer, {
      access: 'public',
      contentType: formatoReal.mime,
      addRandomSuffix: false,
      token: tokenBlob,
    });

    return {
      url: blob.url,
      tipo: tipoUpper,
      mimeType: formatoReal.mime,
      tamanhoBytes: buffer.length,
      armazenamento: 'VERCEL_BLOB',
    };
  }

  if (process.env.VERCEL) {
    throw criarErroDominio(
      'Armazenamento de imagens em nuvem (Vercel Blob) não está configurado neste ambiente.',
      503
    );
  }

  await fs.promises.mkdir(DIRETORIO_UPLOADS, { recursive: true });
  const caminhoDestino = path.join(DIRETORIO_UPLOADS, nomeArquivo);

  await fs.promises.writeFile(caminhoDestino, buffer);

  return {
    url: `/uploads/${nomeArquivo}`,
    tipo: tipoUpper,
    mimeType: formatoReal.mime,
    tamanhoBytes: buffer.length,
    armazenamento: 'LOCAL',
  };
}

/**
 * Remove com segurança uma imagem anteriormente salva em /uploads/ ou no Vercel Blob.
 */
async function removerArquivoUploadLocal(url) {
  if (!url || typeof url !== 'string') return;

  if (ehUrlVercelBlob(url)) {
    const tokenBlob = obterTokenVercelBlob();
    if (!tokenBlob) return;
    try {
      const { del } = await carregarSdkVercelBlob();
      await del(url, { token: tokenBlob });
    } catch (_erro) {
      // ignora falha de limpeza remota para não bloquear atualização de perfil
    }
    return;
  }

  if (!url.startsWith('/uploads/') || process.env.VERCEL) return;
  const nomeSeguro = path.basename(url);
  if (!nomeSeguro || nomeSeguro === '.gitkeep') return;
  const caminho = path.join(DIRETORIO_UPLOADS, nomeSeguro);
  if (!caminho.startsWith(DIRETORIO_UPLOADS)) return;
  try {
    await fs.promises.unlink(caminho);
  } catch (_erro) {
    // ignora se o arquivo já não existir
  }
}

module.exports = {
  LIMITES_UPLOAD,
  ehUrlVercelBlob,
  detectarTipoImagemPorMagicBytes,
  salvarImagemUpload,
  removerArquivoUploadLocal,
};
