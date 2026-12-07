const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const raiz = path.resolve(__dirname, '..', '..');
const alvos = [
  path.join(raiz, 'api'),
  path.join(raiz, 'scripts'),
  path.join(raiz, 'src'),
  path.join(raiz, 'prisma', 'seed.js'),
  path.join(raiz, 'public', 'js'),
];

function coletarArquivosJs(caminho) {
  if (!fs.existsSync(caminho)) return [];
  const stat = fs.statSync(caminho);
  if (stat.isFile()) {
    return caminho.endsWith('.js') ? [caminho] : [];
  }
  const encontrados = [];
  for (const entrada of fs.readdirSync(caminho, { withFileTypes: true })) {
    const completo = path.join(caminho, entrada.name);
    if (entrada.isDirectory()) {
      encontrados.push(...coletarArquivosJs(completo));
    } else if (entrada.isFile() && entrada.name.endsWith('.js')) {
      encontrados.push(completo);
    }
  }
  return encontrados;
}

const arquivos = alvos.flatMap(coletarArquivosJs);
let falhas = 0;

for (const arquivo of arquivos) {
  const resultado = spawnSync(process.execPath, ['--check', arquivo], {
    encoding: 'utf8',
  });
  const relativo = path.relative(raiz, arquivo).replace(/\\/g, '/');
  if (resultado.status !== 0) {
    falhas += 1;
    console.error(`[FAIL] Erro de sintaxe em ${relativo}:`);
    console.error(resultado.stderr || resultado.stdout);
  }
}

if (falhas > 0) {
  console.error(`\n[FAIL] Verificação de sintaxe falhou em ${falhas} arquivo(s).`);
  process.exit(1);
}

console.log(`[OK] Sintaxe verificada com sucesso em ${arquivos.length} arquivo(s) JS.`);
