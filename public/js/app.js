/**
 * ============================================================================
 * FRONTEND CLIENT (FETCH API) - SPOTSTUDY
 * Disciplina: Laboratório de Programação - Ciência da Computação
 * ============================================================================
 */

const CHAVE_STORAGE_TOKEN = 'spotstudy_auth_token';
const CHAVE_STORAGE_USUARIO = 'spotstudy_auth_usuario';
const CHAVE_STORAGE_FAVORITOS = 'spotstudy_espacos_favoritos';
const CHAVE_STORAGE_TEMA = 'spotstudy_tema';

const icone = (nome, classe = 'w-4 h-4') => window.SpotIcons.icone(nome, classe);
const indicadorSemaforo = (cor, tamanho = 'w-2.5 h-2.5') =>
  window.SpotIcons.indicadorSemaforo(cor, tamanho);
const imagemCategoriaEspaco = (tipo) => window.SpotIcons.imagemCategoriaEspaco(tipo);

const estadoGlobal = {
  espacos: [],
  reservas: [],
  carregandoEspacos: false,
  carregandoReservas: false,
  token: null,
  usuario: null,
  favoritosIds: [],
  autoSyncAtivo: true,
  intervaloAutoSync: null,
  modoEscuro: false,
};

// ----------------------------------------------------------------------------
// UTILITÁRIOS DE SEGURANÇA, SESSÃO E FORMATAÇÃO
// ----------------------------------------------------------------------------

function escaparHtml(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatarDataHora(isoString) {
  if (!isoString) return '--';
  const data = new Date(isoString);
  return data.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatarDataCompleta(isoString) {
  if (!isoString) return '--';
  const data = new Date(isoString);
  return data.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatarTempoRestante(minutos) {
  const min = Number(minutos || 0);
  if (min <= 0) return 'Expirando agora';
  const horas = Math.floor(min / 60);
  const restoMin = min % 60;
  if (horas > 0 && restoMin > 0) return `Restam ${horas}h ${restoMin}min`;
  if (horas > 0) return `Restam ${horas}h`;
  return `Restam ${restoMin} min`;
}

function formatarMoeda(valor) {
  if (valor === null || valor === undefined) return '';
  return Number(valor).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function carregarEstadoLocal() {
  try {
    const tokenSalvo = localStorage.getItem(CHAVE_STORAGE_TOKEN);
    const usuarioSalvo = localStorage.getItem(CHAVE_STORAGE_USUARIO);
    const favsSalvos = localStorage.getItem(CHAVE_STORAGE_FAVORITOS);

    if (tokenSalvo && usuarioSalvo) {
      estadoGlobal.token = tokenSalvo;
      estadoGlobal.usuario = JSON.parse(usuarioSalvo);
    }

    if (favsSalvos) {
      const parsed = JSON.parse(favsSalvos);
      if (Array.isArray(parsed)) {
        estadoGlobal.favoritosIds = parsed.map(Number).filter((n) => Number.isInteger(n));
      }
    }
  } catch (_erro) {
    estadoGlobal.token = null;
    estadoGlobal.usuario = null;
    estadoGlobal.favoritosIds = [];
  }
}

function salvarSessaoAutenticada(token, usuario) {
  estadoGlobal.token = token;
  estadoGlobal.usuario = usuario;
  localStorage.setItem(CHAVE_STORAGE_TOKEN, token);
  localStorage.setItem(CHAVE_STORAGE_USUARIO, JSON.stringify(usuario));
  atualizarInterfaceAutenticacao();
}

function limparSessaoAutenticada() {
  estadoGlobal.token = null;
  estadoGlobal.usuario = null;
  localStorage.removeItem(CHAVE_STORAGE_TOKEN);
  localStorage.removeItem(CHAVE_STORAGE_USUARIO);
  const chkMinhas = document.getElementById('filtro-apenas-minhas');
  if (chkMinhas) chkMinhas.checked = false;
  const chkSeguidos = document.getElementById('filtro-seguidos');
  if (chkSeguidos) chkSeguidos.checked = false;
  atualizarContadorFavoritos();
  atualizarContadorFiltrosAtivos();
  atualizarInterfaceAutenticacao();
}

function alternarFavoritoEspaco(espacoId) {
  const idNum = Number(espacoId);
  const espaco = (estadoGlobal.espacos || []).find((e) => Number(e.id) === idNum);
  const idx = estadoGlobal.favoritosIds.indexOf(idNum);
  if (idx >= 0) {
    estadoGlobal.favoritosIds.splice(idx, 1);
    exibirToast(
      espaco ? `${espaco.nome} removido dos seus favoritos.` : 'Espaço removido dos seus favoritos.',
      'info'
    );
  } else {
    estadoGlobal.favoritosIds.push(idNum);
    exibirToast(
      espaco ? `${espaco.nome} salvo nos seus favoritos!` : 'Espaço salvo nos seus favoritos!',
      'sucesso'
    );
  }
  localStorage.setItem(CHAVE_STORAGE_FAVORITOS, JSON.stringify(estadoGlobal.favoritosIds));
  atualizarContadorFavoritos();
  renderizarListaEspacosNaTela();
}

let timerTransicaoTema = null;
let transicaoTemaAtual = null;

function atualizarDomTema(escuro) {
  estadoGlobal.modoEscuro = Boolean(escuro);
  document.documentElement.classList.toggle('dark', estadoGlobal.modoEscuro);

  const btnTema = document.getElementById('btn-toggle-tema');
  if (btnTema) {
    btnTema.classList.toggle('is-dark', estadoGlobal.modoEscuro);
    btnTema.setAttribute('aria-checked', String(estadoGlobal.modoEscuro));
    btnTema.title = estadoGlobal.modoEscuro
      ? 'Alternar para modo claro'
      : 'Alternar para modo escuro';
  }
  try {
    localStorage.setItem(CHAVE_STORAGE_TEMA, estadoGlobal.modoEscuro ? 'dark' : 'light');
  } catch (_erro) {
    // ignora restrições de storage
  }
}

function aplicarTema(escuro, animar = false) {
  const novoEscuro = Boolean(escuro);

  // Limpa overlays SVG ativos antes da troca de tema para evitar fundo desatualizado
  window.SpotWave?.limparTudo?.();

  const prefereReduzido =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!animar || prefereReduzido) {
    atualizarDomTema(novoEscuro);
    return;
  }

  // Caminho principal: View Transitions API (crossfade 100% GPU a 60/120fps sem lag de CPU)
  if (typeof document.startViewTransition === 'function') {
    if (transicaoTemaAtual) {
      try {
        transicaoTemaAtual.skipTransition();
      } catch (_erro) {
        // ignora se já finalizada
      }
      transicaoTemaAtual = null;
    }

    const btnTema = document.getElementById('btn-toggle-tema');
    btnTema?.classList.add('vt-ativa');

    const vt = document.startViewTransition(() => {
      atualizarDomTema(novoEscuro);
    });
    transicaoTemaAtual = vt;

    vt.finished
      .catch(() => {})
      .finally(() => {
        if (transicaoTemaAtual === vt) {
          transicaoTemaAtual = null;
          btnTema?.classList.remove('vt-ativa');
        }
      });
    return;
  }

  // Fallback leve para navegadores sem View Transitions (sem seletor universal *)
  document.documentElement.classList.add('tema-transicionando-fallback');
  atualizarDomTema(novoEscuro);
  clearTimeout(timerTransicaoTema);
  timerTransicaoTema = setTimeout(() => {
    document.documentElement.classList.remove('tema-transicionando-fallback');
  }, 460);
}

function inicializarTema() {
  try {
    const salvo = localStorage.getItem(CHAVE_STORAGE_TEMA);
    if (salvo === 'dark' || salvo === 'light') {
      aplicarTema(salvo === 'dark');
      return;
    }
  } catch (_erro) {
    // fallback para tema claro
  }
  const prefereEscuro =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  aplicarTema(prefereEscuro);
}

function atualizarContadorFavoritos() {
  const contadorEl = document.getElementById('contador-favoritos');
  if (contadorEl) {
    contadorEl.textContent = estadoGlobal.favoritosIds.length;
  }
}

// ----------------------------------------------------------------------------
// FEEDBACK VISUAL (TOASTS E ESTADOS DE BOTÃO LOADING)
// ----------------------------------------------------------------------------

const MAX_TOASTS_VISIVEIS = 5;
const TOAST_DURACAO_MIN_MS = 3500;
const TOAST_DURACAO_MAX_MS = 7500;

function calcularDuracaoLeituraToast(mensagem, tipo) {
  const comprimento = String(mensagem || '').trim().length;
  const baseMs = tipo === 'erro' ? 3200 : 2400;
  const estimativaMs = baseMs + comprimento * 45;
  return Math.max(TOAST_DURACAO_MIN_MS, Math.min(TOAST_DURACAO_MAX_MS, estimativaMs));
}

function removerToastElemento(toast, imediato = false) {
  if (!toast || toast.dataset.removendo === 'true') return;
  toast.dataset.removendo = 'true';

  if (toast._timerRemocao) {
    clearTimeout(toast._timerRemocao);
    toast._timerRemocao = null;
  }

  if (imediato) {
    toast.remove();
    return;
  }

  toast.style.opacity = '0';
  toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
  toast.style.transform = 'translateY(6px)';
  setTimeout(() => toast.remove(), 200);
}

function exibirToast(mensagem, tipo = 'sucesso') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  // Limita a pilha visível a no máximo 5 toasts (o mais novo remove o mais antigo)
  const toastsAtivos = Array.from(container.children).filter(
    (el) => el.dataset.removendo !== 'true'
  );
  while (toastsAtivos.length >= MAX_TOASTS_VISIVEIS) {
    const maisAntigo = toastsAtivos.shift();
    removerToastElemento(maisAntigo, true);
  }

  const cores = {
    sucesso: 'bg-emerald-600 border-emerald-500 text-white',
    erro: 'bg-rose-600 border-rose-500 text-white',
    info: 'bg-slate-900 border-slate-700 text-white',
  };

  const icones = {
    sucesso: icone('checkCircle', 'w-4 h-4'),
    erro: icone('alertTriangle', 'w-4 h-4'),
    info: icone('info', 'w-4 h-4'),
  };

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border shadow-xl text-xs font-semibold modal-content-animate ${
    cores[tipo] || cores.info
  }`;
  toast.innerHTML = `
    <span class="mt-0.5 leading-none">${icones[tipo] || icones.info}</span>
    <div class="flex-1 leading-relaxed">${escaparHtml(mensagem)}</div>
    <button type="button" aria-label="Fechar notificação" class="ml-1 opacity-75 hover:opacity-100 transition leading-none p-0.5">
      ${icone('x', 'w-3.5 h-3.5')}
    </button>
  `;

  toast.querySelector('button')?.addEventListener('click', () => {
    removerToastElemento(toast);
  });

  let tempoRestanteMs = calcularDuracaoLeituraToast(mensagem, tipo);
  let inicioContagem = Date.now();

  const agendarFechamento = (ms) => {
    inicioContagem = Date.now();
    toast._timerRemocao = setTimeout(() => {
      removerToastElemento(toast);
    }, ms);
  };

  toast.addEventListener('mouseenter', () => {
    if (toast._timerRemocao) {
      clearTimeout(toast._timerRemocao);
      toast._timerRemocao = null;
      const decorrido = Date.now() - inicioContagem;
      tempoRestanteMs = Math.max(1200, tempoRestanteMs - decorrido);
    }
  });

  toast.addEventListener('mouseleave', () => {
    if (toast.dataset.removendo !== 'true' && !toast._timerRemocao) {
      agendarFechamento(tempoRestanteMs);
    }
  });

  container.appendChild(toast);
  agendarFechamento(tempoRestanteMs);
}

function definirBotaoCarregando(botao, carregando, textoCarregando = 'Processando...') {
  if (!botao) return;
  if (carregando) {
    botao.dataset.textoOriginal = botao.innerHTML;
    botao.disabled = true;
    botao.classList.add('opacity-70', 'cursor-not-allowed');
    botao.innerHTML = `${icone('loader', 'w-3.5 h-3.5 animate-spin mr-1')} ${escaparHtml(textoCarregando)}`;
  } else {
    botao.disabled = false;
    botao.classList.remove('opacity-70', 'cursor-not-allowed');
    if (botao.dataset.textoOriginal) {
      botao.innerHTML = botao.dataset.textoOriginal;
    }
  }
}

// ----------------------------------------------------------------------------
// CLIENTE HTTP CENTRALIZADO (FETCH API COM BEARER TOKEN AUTOMÁTICO)
// ----------------------------------------------------------------------------

async function requisitarApi(endpoint, opcoes = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(opcoes.headers || {}),
  };

  if (estadoGlobal.token) {
    headers.Authorization = `Bearer ${estadoGlobal.token}`;
  }

  const config = {
    cache: 'no-store',
    ...opcoes,
    headers,
  };

  const resposta = await fetch(endpoint, config);
  let dados = null;

  try {
    dados = await resposta.json();
  } catch (_err) {
    dados = null;
  }

  if (!resposta.ok) {
    if (resposta.status === 401 && estadoGlobal.token && endpoint !== '/api/auth/login') {
      limparSessaoAutenticada();
    }

    const mensagemErro =
      (dados && (dados.mensagem || dados.detalhes)) ||
      `Falha na comunicação com o servidor (HTTP ${resposta.status}).`;
    const erro = new Error(mensagemErro);
    erro.status = resposta.status;
    throw erro;
  }

  return dados;
}

// ----------------------------------------------------------------------------
// AUTENTICAÇÃO E CONTROLE DE INTERFACE POR PAPEL (USUARIO / ADMIN)
// ----------------------------------------------------------------------------

function ehAdminLogado() {
  return Boolean(estadoGlobal.usuario && estadoGlobal.usuario.papel === 'ADMIN');
}

function ehDonoLogado() {
  return Boolean(estadoGlobal.usuario && estadoGlobal.usuario.papel === 'DONO');
}

function ehDonoVerificadoLogado() {
  return Boolean(
    ehDonoLogado() &&
      estadoGlobal.usuario.statusVerificacao === 'APROVADO' &&
      (estadoGlobal.usuario.statusConta || 'ATIVA') === 'ATIVA'
  );
}

function obterIniciais(nome) {
  const partes = String(nome || 'US').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'US';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

function estiloMidiaEnquadrada(posX = 50, posY = 50, zoom = 100) {
  const x = Math.max(0, Math.min(100, Number(posX ?? 50)));
  const y = Math.max(0, Math.min(100, Number(posY ?? 50)));
  const z = Math.max(100, Math.min(200, Number(zoom ?? 100))) / 100;
  return `object-position: ${x}% ${y}%; transform: scale(${z.toFixed(2)}); transform-origin: ${x}% ${y}%;`;
}

function renderizarAvatarHtml(entidade, tamanhoClasse = 'w-9 h-9 text-xs') {
  const nome = entidade?.nome || 'Usuário';
  if (entidade?.avatarUrl) {
    const estilo = estiloMidiaEnquadrada(entidade.avatarPosX, entidade.avatarPosY, entidade.avatarZoom);
    return `
      <span class="${tamanhoClasse} rounded-full overflow-hidden perfil-avatar-placeholder inline-flex items-center justify-center shrink-0">
        <img src="${escaparHtml(entidade.avatarUrl)}" alt="${escaparHtml(nome)}" class="w-full h-full object-cover" style="${estilo}" />
      </span>
    `;
  }
  return `
    <span class="${tamanhoClasse} rounded-full perfil-avatar-placeholder inline-flex items-center justify-center font-extrabold shrink-0">
      ${escaparHtml(obterIniciais(nome))}
    </span>
  `;
}

function atualizarInterfaceAutenticacao() {
  const btnAbrirAuth = document.getElementById('btn-abrir-auth');
  const areaLogado = document.getElementById('area-usuario-logado');
  const badgePapel = document.getElementById('badge-papel-usuario');
  const nomeUsuarioEl = document.getElementById('nome-usuario-logado');
  const navAvatarEl = document.getElementById('nav-avatar-usuario');
  const btnNovoEspaco = document.getElementById('btn-abrir-novo-espaco');
  const btnUsuarios = document.getElementById('btn-abrir-usuarios');
  const btnNotificacoes = document.getElementById('btn-abrir-notificacoes');
  const containerFiltroMinhas = document.getElementById('container-filtro-minhas');
  const containerFiltroSeguidos = document.getElementById('container-filtro-seguidos');
  const secaoReservas = document.getElementById('secao-reservas');
  const linkFooterReservas = document.getElementById('link-footer-reservas');
  const bannerSuspensao = document.getElementById('banner-conta-suspensa');
  const textoSuspensao = document.getElementById('texto-banner-suspensao');
  const bannerVerif = document.getElementById('banner-dono-verificacao');
  const tituloBannerVerif = document.getElementById('titulo-banner-verificacao');
  const textoBannerVerif = document.getElementById('texto-banner-verificacao');
  const menuBtnCadastrarLoja = document.getElementById('menu-btn-cadastrar-loja');
  const menuBtnMeusEspacos = document.getElementById('menu-btn-meus-espacos');
  const menuBtnModAdmin = document.getElementById('menu-btn-moderacao-admin');
  const btnRegrasCadastroLoja = document.getElementById('btn-regras-ir-cadastro-loja');

  if (estadoGlobal.usuario && estadoGlobal.token) {
    btnAbrirAuth?.classList.add('hidden');
    areaLogado?.classList.remove('hidden');
    areaLogado?.classList.add('flex');
    btnNotificacoes?.classList.remove('hidden');
    btnNotificacoes?.classList.add('inline-flex');
    containerFiltroSeguidos?.classList.remove('hidden');
    containerFiltroSeguidos?.classList.add('inline-flex');
    secaoReservas?.classList.remove('hidden');
    linkFooterReservas?.classList.remove('hidden');
    menuBtnCadastrarLoja?.classList.add('hidden');
    btnRegrasCadastroLoja?.classList.add('hidden');

    if (nomeUsuarioEl) {
      nomeUsuarioEl.textContent = estadoGlobal.usuario.nome;
      nomeUsuarioEl.title = `${estadoGlobal.usuario.nome} (@${estadoGlobal.usuario.username || 'perfil'})`;
    }

    if (navAvatarEl) {
      if (estadoGlobal.usuario.avatarUrl) {
        const estilo = estiloMidiaEnquadrada(
          estadoGlobal.usuario.avatarPosX,
          estadoGlobal.usuario.avatarPosY,
          estadoGlobal.usuario.avatarZoom
        );
        navAvatarEl.innerHTML = `<img src="${escaparHtml(estadoGlobal.usuario.avatarUrl)}" alt="${escaparHtml(estadoGlobal.usuario.nome)}" class="w-full h-full object-cover" style="${estilo}" />`;
      } else {
        navAvatarEl.textContent = obterIniciais(estadoGlobal.usuario.nome);
      }
    }

    if (badgePapel) {
      if (estadoGlobal.usuario.papel === 'ADMIN') {
        badgePapel.innerHTML = `${icone('shield', 'w-3 h-3')} <span>ADMIN</span>`;
        badgePapel.className =
          'inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-indigo-500/30 text-indigo-200 border border-indigo-400/40';
      } else if (estadoGlobal.usuario.papel === 'DONO') {
        const verif = estadoGlobal.usuario.statusVerificacao || 'PENDENTE';
        const rotuloLoja =
          verif === 'APROVADO'
            ? 'LOJA'
            : verif === 'REJEITADO'
              ? 'LOJA • RECUSADA'
              : 'LOJA • PENDENTE';
        badgePapel.innerHTML = `${icone('building', 'w-3 h-3')} <span>${rotuloLoja}</span>`;
        badgePapel.className =
          verif === 'APROVADO'
            ? 'inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-500/30 text-amber-200 border border-amber-400/40'
            : 'inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-rose-500/30 text-rose-200 border border-rose-400/40';
      } else {
        badgePapel.innerHTML = `${icone('graduation', 'w-3 h-3')} <span>USUÁRIO</span>`;
        badgePapel.className =
          'inline-flex items-center gap-1 whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/30 text-emerald-200 border border-emerald-400/40';
      }
    }

    // Novo Espaço: habilitado para ADMIN e para DONO já verificado
    if (btnNovoEspaco) {
      if (ehAdminLogado() || ehDonoVerificadoLogado()) {
        btnNovoEspaco.classList.remove('hidden');
        btnNovoEspaco.classList.add('flex');
      } else {
        btnNovoEspaco.classList.add('hidden');
        btnNovoEspaco.classList.remove('flex');
      }
    }

    // Painel Admin (Usuários, Verificações e Moderação de Estabelecimentos)
    if (btnUsuarios) {
      if (ehAdminLogado()) {
        btnUsuarios.classList.remove('hidden');
        btnUsuarios.classList.add('flex');
      } else {
        btnUsuarios.classList.add('hidden');
        btnUsuarios.classList.remove('flex');
      }
    }

    if (menuBtnModAdmin) {
      menuBtnModAdmin.classList.toggle('hidden', !ehAdminLogado());
      menuBtnModAdmin.classList.toggle('inline-flex', ehAdminLogado());
    }

    if (menuBtnMeusEspacos) {
      menuBtnMeusEspacos.classList.toggle('hidden', !ehDonoLogado());
      menuBtnMeusEspacos.classList.toggle('inline-flex', ehDonoLogado());
    }

    // Apenas ADMIN precisa alternar entre todas as reservas e "Apenas Minhas"
    if (ehAdminLogado()) {
      containerFiltroMinhas?.classList.remove('hidden');
      containerFiltroMinhas?.classList.add('inline-flex');
      window.SpotSocial?.atualizarBadgeVerificacoesAdmin?.();
    } else {
      containerFiltroMinhas?.classList.add('hidden');
      containerFiltroMinhas?.classList.remove('inline-flex');
    }

    if (estadoGlobal.usuario.statusConta === 'SUSPENSA') {
      bannerSuspensao?.classList.remove('hidden');
      if (textoSuspensao) {
        const prazo = estadoGlobal.usuario.suspensoAte
          ? ` até ${formatarDataCompleta(estadoGlobal.usuario.suspensoAte)}`
          : '';
        textoSuspensao.textContent = `Ações de reserva, avisos e interações sociais estão bloqueadas${prazo}. Motivo: ${estadoGlobal.usuario.motivoPunicao || 'quebra de regras da comunidade'}.`;
      }
    } else {
      bannerSuspensao?.classList.add('hidden');
    }

    // Banner de status de verificação para Dono de Estabelecimento
    if (bannerVerif && ehDonoLogado() && estadoGlobal.usuario.statusVerificacao !== 'APROVADO') {
      bannerVerif.classList.remove('hidden');
      if (estadoGlobal.usuario.statusVerificacao === 'REJEITADO') {
        if (tituloBannerVerif) tituloBannerVerif.textContent = 'Verificação de Estabelecimento Recusada';
        if (textoBannerVerif) {
          textoBannerVerif.textContent = `Sua solicitação de conta de loja não foi aprovada pela administração. Motivo: ${estadoGlobal.usuario.motivoRejeicao || 'verifique as regras de estabelecimentos no menu.'}`;
        }
      } else {
        if (tituloBannerVerif) tituloBannerVerif.textContent = 'Conta de Estabelecimento Aguardando Verificação';
        if (textoBannerVerif) {
          textoBannerVerif.textContent =
            'Um administrador precisa verificar seu cadastro antes que seus estabelecimentos sejam publicados no catálogo e que você possa cadastrar ou editar locais.';
        }
      }
    } else {
      bannerVerif?.classList.add('hidden');
    }
  } else {
    btnAbrirAuth?.classList.remove('hidden');
    areaLogado?.classList.add('hidden');
    areaLogado?.classList.remove('flex');
    btnNotificacoes?.classList.add('hidden');
    btnNotificacoes?.classList.remove('inline-flex');
    containerFiltroSeguidos?.classList.add('hidden');
    containerFiltroSeguidos?.classList.remove('inline-flex');
    secaoReservas?.classList.add('hidden');
    linkFooterReservas?.classList.add('hidden');
    btnNovoEspaco?.classList.add('hidden');
    btnNovoEspaco?.classList.remove('flex');
    btnUsuarios?.classList.add('hidden');
    btnUsuarios?.classList.remove('flex');
    menuBtnCadastrarLoja?.classList.remove('hidden');
    btnRegrasCadastroLoja?.classList.remove('hidden');
    menuBtnMeusEspacos?.classList.add('hidden');
    menuBtnMeusEspacos?.classList.remove('inline-flex');
    menuBtnModAdmin?.classList.add('hidden');
    menuBtnModAdmin?.classList.remove('inline-flex');
    containerFiltroMinhas?.classList.add('hidden');
    containerFiltroMinhas?.classList.remove('inline-flex');
    bannerSuspensao?.classList.add('hidden');
    bannerVerif?.classList.add('hidden');
  }
}

async function validarSessaoSalvaNoServidor() {
  if (!estadoGlobal.token) return;
  try {
    const res = await requisitarApi('/api/auth/me');
    if (res?.usuario) {
      estadoGlobal.usuario = res.usuario;
      localStorage.setItem(CHAVE_STORAGE_USUARIO, JSON.stringify(res.usuario));
      atualizarInterfaceAutenticacao();
    }
  } catch (_erro) {
    limparSessaoAutenticada();
  }
}

function alternarTipoCadastro(tipo = 'USUARIO') {
  const ehLoja = tipo === 'ESTABELECIMENTO';
  const inputTipo = document.getElementById('registro-tipo-conta');
  if (inputTipo) inputTipo.value = ehLoja ? 'ESTABELECIMENTO' : 'USUARIO';

  document.querySelectorAll('[data-tipo-conta]').forEach((btn) => {
    const selecionado = btn.getAttribute('data-tipo-conta') === (ehLoja ? 'ESTABELECIMENTO' : 'USUARIO');
    const ehBtnLoja = btn.getAttribute('data-tipo-conta') === 'ESTABELECIMENTO';
    btn.className = selecionado
      ? `flex flex-col items-start gap-0.5 p-3 rounded-xl border-2 ${ehBtnLoja ? 'border-indigo-500 bg-indigo-50/80' : 'border-emerald-500 bg-emerald-50/70'} text-left transition`
      : 'flex flex-col items-start gap-0.5 p-3 rounded-xl border-2 border-slate-200 bg-slate-50 hover:border-slate-300 text-left transition';
  });

  const camposLoja = document.getElementById('campos-registro-loja');
  if (camposLoja) camposLoja.classList.toggle('hidden', !ehLoja);

  const labelNome = document.getElementById('label-registro-nome');
  const inputNome = document.getElementById('registro-nome');
  if (labelNome) {
    labelNome.textContent = ehLoja ? 'Nome do Responsável / Dono *' : 'Nome ou Identificação *';
  }
  if (inputNome) {
    inputNome.placeholder = ehLoja ? 'Ex: Gestor Café Demo' : 'Ex: Estudante Demo 04';
  }

  const idsObrigatoriosLoja = [
    'registro-email-contato',
    'registro-loja-nome',
    'registro-loja-endereco',
    'registro-loja-capacidade',
    'registro-loja-horario',
  ];
  idsObrigatoriosLoja.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.required = ehLoja;
  });

  const btnSubmit = document.getElementById('btn-submit-registro');
  if (btnSubmit) {
    btnSubmit.innerHTML = ehLoja
      ? `${icone('building', 'w-3.5 h-3.5')} <span>Enviar Cadastro de Loja</span>`
      : `${icone('sparkles', 'w-3.5 h-3.5')} <span>Criar Conta de Estudante</span>`;
  }
}

function alternarAbaMenuHamburguer(aba = 'filtros') {
  const ehRegras = aba === 'regras';
  document.getElementById('menu-aba-filtros')?.classList.toggle('hidden', ehRegras);
  document.getElementById('menu-aba-regras')?.classList.toggle('hidden', !ehRegras);

  document.querySelectorAll('[data-aba-menu]').forEach((btn) => {
    const ativa = btn.getAttribute('data-aba-menu') === (ehRegras ? 'regras' : 'filtros');
    btn.className = ativa
      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-600 text-white shadow-xs transition'
      : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
  });
}

function alternarAbaAuth(aba) {
  const formLogin = document.getElementById('form-login');
  const formRegistro = document.getElementById('form-registro');
  const btnLogin = document.getElementById('tab-btn-login');
  const btnRegistro = document.getElementById('tab-btn-registro');

  if (aba === 'registro') {
    formLogin?.classList.add('hidden');
    formRegistro?.classList.remove('hidden');
    if (btnRegistro) btnRegistro.className = 'py-2 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition';
    if (btnLogin) btnLogin.className = 'py-2 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition';
  } else {
    formRegistro?.classList.add('hidden');
    formLogin?.classList.remove('hidden');
    if (btnLogin) btnLogin.className = 'py-2 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition';
    if (btnRegistro) btnRegistro.className = 'py-2 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition';
  }
}

// ----------------------------------------------------------------------------
// VERIFICAÇÃO DE HEALTHCHECK E AUTO-SYNC EM TEMPO REAL
// ----------------------------------------------------------------------------

async function verificarHealthApi() {
  const badge = document.getElementById('badge-api-status');
  const dot = document.getElementById('dot-api-status');
  const texto = document.getElementById('texto-api-status');
  const badgeSync = document.getElementById('badge-ultima-sincronizacao');

  try {
    const saude = await requisitarApi('/api/health');
    if (dot && texto) {
      const emPostgres = saude.modoPersistencia === 'POSTGRESQL';
      const statusTexto = emPostgres
        ? 'API • PostgreSQL Online'
        : 'API • Modo Memória (Fallback)';
      dot.className = emPostgres
        ? 'w-2 h-2 shrink-0 rounded-full bg-emerald-400'
        : 'w-2 h-2 shrink-0 rounded-full bg-amber-400 animate-pulse';
      texto.textContent = statusTexto;
      if (badge) badge.title = `${statusTexto} (${saude.bancoDeDados || saude.status})`;
    }
    if (badgeSync) {
      badgeSync.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span><span>Atualizado às ${escaparHtml(formatarDataHora(new Date().toISOString()))}</span>`;
    }
  } catch (_erro) {
    if (dot && texto) {
      dot.className = 'w-2 h-2 shrink-0 rounded-full bg-rose-500';
      texto.textContent = 'Servidor Offline';
      if (badge) badge.title = 'Servidor Offline';
    }
  }
}

function configurarAutoSync(ativo) {
  estadoGlobal.autoSyncAtivo = ativo;
  const dot = document.getElementById('dot-auto-sync');
  const texto = document.getElementById('texto-auto-sync');

  if (estadoGlobal.intervaloAutoSync) {
    clearInterval(estadoGlobal.intervaloAutoSync);
    estadoGlobal.intervaloAutoSync = null;
  }

  if (ativo) {
    if (dot) dot.className = 'w-2 h-2 shrink-0 rounded-full bg-emerald-400 animate-pulse';
    if (texto) texto.textContent = 'Auto 30s';
    estadoGlobal.intervaloAutoSync = setInterval(() => {
      sincronizarTudo(true);
    }, 30000);
  } else {
    if (dot) dot.className = 'w-2 h-2 shrink-0 rounded-full bg-slate-500';
    if (texto) texto.textContent = 'Sync Manual';
  }
}

// ----------------------------------------------------------------------------
// LISTAGEM DE ESPAÇOS, RECOMENDAÇÃO INTELIGENTE, FAVORITOS E SEMÁFORO
// ----------------------------------------------------------------------------

function obterQueryParamsFiltros() {
  const params = new URLSearchParams();

  const busca = document.getElementById('filtro-busca')?.value.trim();
  const tipo = document.getElementById('filtro-tipo')?.value;
  const nivelSilencio = document.getElementById('filtro-silencio')?.value;
  const corSemaforo = document.getElementById('filtro-semaforo')?.value;
  const ordenarPor = document.getElementById('filtro-ordenar')?.value;
  const temTomadas = document.getElementById('filtro-tomadas')?.checked;
  const wifiRapido = document.getElementById('filtro-wifi')?.checked;
  const gratuito = document.getElementById('filtro-gratuito')?.checked;

  if (busca) params.set('busca', busca);
  if (tipo) params.set('tipo', tipo);
  if (nivelSilencio) params.set('nivelSilencio', nivelSilencio);
  if (corSemaforo) params.set('corSemaforo', corSemaforo);
  if (ordenarPor && ordenarPor !== 'PADRAO') params.set('ordenarPor', ordenarPor);
  if (temTomadas) params.set('temTomadas', 'true');
  if (wifiRapido) params.set('wifiRapido', 'true');
  if (gratuito) params.set('consumoMinimo', 'false');

  const queryString = params.toString();
  return queryString ? `?${queryString}` : '';
}

function obterEstilosSemaforo(cor) {
  switch (cor) {
    case 'VERDE':
      return {
        badgeBg: 'badge-lotacao-verde',
        dotClass: 'bg-emerald-500 dot-semaforo-verde',
        barBg: 'bg-emerald-500',
        cardBorder: 'border-slate-200',
      };
    case 'AMARELO':
      return {
        badgeBg: 'badge-lotacao-amarelo',
        dotClass: 'bg-amber-500 dot-semaforo-amarelo',
        barBg: 'bg-amber-500',
        cardBorder: 'border-slate-200',
      };
    case 'VERMELHO':
    default:
      return {
        badgeBg: 'badge-lotacao-vermelho',
        dotClass: 'bg-rose-500 dot-semaforo-vermelho',
        barBg: 'bg-rose-500',
        cardBorder: 'border-slate-200',
      };
  }
}

function alternarMenuFiltros(forcarEstado) {
  const btn = document.getElementById('btn-menu-filtros');
  const drawer = document.getElementById('menu-filtros-drawer');
  if (!btn || !drawer) return;

  const abrir =
    typeof forcarEstado === 'boolean'
      ? forcarEstado
      : !drawer.classList.contains('is-open');

  window.SpotWave?.limparTudo?.();
  drawer.classList.toggle('is-open', abrir);
  btn.classList.toggle('is-open', abrir);
  btn.setAttribute('aria-expanded', String(abrir));
  drawer.setAttribute('aria-hidden', String(!abrir));

  if (abrir) {
    setTimeout(() => {
      document.getElementById('filtro-busca')?.focus();
    }, 180);
  }
}

function atualizarContadorFiltrosAtivos() {
  const badge = document.getElementById('badge-filtros-ativos');
  const btnLimparBusca = document.getElementById('btn-limpar-busca-texto');
  const busca = (document.getElementById('filtro-busca')?.value || '').trim();

  if (btnLimparBusca) {
    btnLimparBusca.classList.toggle('hidden', busca.length === 0);
  }

  let ativos = 0;
  if (busca) ativos += 1;
  if (document.getElementById('filtro-tipo')?.value) ativos += 1;
  if (document.getElementById('filtro-silencio')?.value) ativos += 1;
  if (document.getElementById('filtro-semaforo')?.value) ativos += 1;
  const ordenar = document.getElementById('filtro-ordenar')?.value;
  if (ordenar && ordenar !== 'PADRAO') ativos += 1;
  if (document.getElementById('filtro-tomadas')?.checked) ativos += 1;
  if (document.getElementById('filtro-wifi')?.checked) ativos += 1;
  if (document.getElementById('filtro-gratuito')?.checked) ativos += 1;
  if (document.getElementById('filtro-favoritos')?.checked) ativos += 1;
  if (document.getElementById('filtro-seguidos')?.checked) ativos += 1;

  if (badge) {
    badge.textContent = String(ativos);
    badge.classList.toggle('hidden', ativos === 0);
  }
}

function formatarRotuloTipo(tipo) {
  const mapa = {
    BIBLIOTECA: { iconeHtml: icone('bookOpen', 'w-3.5 h-3.5'), texto: 'Biblioteca' },
    CAFETERIA: { iconeHtml: icone('coffee', 'w-3.5 h-3.5'), texto: 'Cafeteria Parceira' },
    COWORKING: { iconeHtml: icone('laptop', 'w-3.5 h-3.5'), texto: 'Coworking' },
  };
  return mapa[tipo] || { iconeHtml: icone('mapPin', 'w-3.5 h-3.5'), texto: tipo };
}

function formatarRotuloSilencio(nivel) {
  const mapa = {
    SILENCIOSO: {
      iconeHtml: icone('volumeOff', 'w-3.5 h-3.5'),
      texto: 'Silencioso',
      classe: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    MODERADO: {
      iconeHtml: icone('volumeLow', 'w-3.5 h-3.5'),
      texto: 'Ruído Moderado',
      classe: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    MOVIMENTADO: {
      iconeHtml: icone('volumeHigh', 'w-3.5 h-3.5'),
      texto: 'Movimentado',
      classe: 'bg-rose-50 text-rose-700 border-rose-200',
    },
  };
  return (
    mapa[nivel] || {
      iconeHtml: icone('volumeLow', 'w-3.5 h-3.5'),
      texto: nivel,
      classe: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
}

function renderizarRecomendacao(espacosVisiveis) {
  const bannerEl = document.getElementById('banner-recomendacao');
  if (!bannerEl) return;

  const comVagas = (espacosVisiveis || []).filter(
    (e) =>
      (e.statusTempoReal?.assentosDisponiveis || 0) > 0 &&
      (e.statusModeracao || 'ATIVO') === 'ATIVO'
  );

  if (comVagas.length === 0) {
    window.SpotWave?.limparCard?.(bannerEl);
    bannerEl.classList.add('hidden');
    bannerEl.innerHTML = '';
    return;
  }

  // Escolhe o espaço com melhor equilíbrio: menor taxaOcupacao + bônus de infraestrutura
  const ordenado = [...comVagas].sort((a, b) => {
    const scoreA =
      a.statusTempoReal.taxaOcupacao -
      (a.temTomadas ? 5 : 0) -
      (a.wifiRapido ? 5 : 0);
    const scoreB =
      b.statusTempoReal.taxaOcupacao -
      (b.temTomadas ? 5 : 0) -
      (b.wifiRapido ? 5 : 0);
    if (scoreA !== scoreB) return scoreA - scoreB;
    return b.statusTempoReal.assentosDisponiveis - a.statusTempoReal.assentosDisponiveis;
  });

  const melhor = ordenado[0];
  const st = melhor.statusTempoReal;

  window.SpotWave?.limparCard?.(bannerEl);
  bannerEl.classList.remove('hidden');
  bannerEl.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
            ${icone('target', 'w-3.5 h-3.5')}
            <span>Recomendação Agora</span>
          </span>
          <span class="inline-flex items-center gap-1.5 text-xs text-slate-600">
            ${indicadorSemaforo(st.semaforo.cor, 'w-2 h-2')}
            <span><strong class="text-slate-900">${st.assentosDisponiveis}</strong> de ${melhor.capacidadeTotal} assentos livres (${st.taxaOcupacao}% ocupado)</span>
          </span>
        </div>
        <h3 class="text-base sm:text-lg font-extrabold text-slate-900">
          ${escaparHtml(melhor.nome)}
        </h3>
        <p class="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="inline-flex items-center gap-1">${icone('mapPin', 'w-3.5 h-3.5 text-emerald-600')} ${escaparHtml(melhor.endereco)}</span>
          <span class="inline-flex items-center gap-1">${icone('clock', 'w-3.5 h-3.5 text-slate-400')} ${escaparHtml(melhor.horarioFuncionamento)}</span>
        </p>
      </div>

      <button
        type="button"
        data-recomendacao-espaco-id="${melhor.id}"
        class="btn-cta-recomendacao self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-extrabold text-xs transition shadow-md"
      >
        ${icone('chair', 'w-4 h-4')}
        <span>Garantir Assento Aqui</span>
      </button>
    </div>
  `;
}

function renderizarCardEspaco(espaco) {
  const status = espaco.statusTempoReal;
  const semaforo = status.semaforo;
  const estilos = obterEstilosSemaforo(semaforo.cor);
  const tipoInfo = formatarRotuloTipo(espaco.tipo);
  const silencioInfo = formatarRotuloSilencio(status.nivelSilencioAtual);
  const capaPadrao = imagemCategoriaEspaco(espaco.tipo);
  const capaSrc = espaco.bannerUrl || capaPadrao.src;
  const capaEstilo = espaco.bannerUrl
    ? estiloMidiaEnquadrada(espaco.bannerPosX, espaco.bannerPosY, espaco.bannerZoom)
    : '';
  const espacoSuspenso = (espaco.statusModeracao || 'ATIVO') === 'SUSPENSO';
  const semVagas = status.assentosDisponiveis <= 0 || espacoSuspenso;
  const social = espaco.social || {
    totalCurtidas: 0,
    totalSeguidores: 0,
    euCurti: false,
    euSigo: false,
    amigosEstudandoAgora: [],
  };
  const ehCurtido = Boolean(estadoGlobal.usuario && social.euCurti);
  const ehSeguido = Boolean(estadoGlobal.usuario && social.euSigo);
  const ehFavorito = estadoGlobal.favoritosIds.includes(Number(espaco.id));
  const mostrarAdmin = ehAdminLogado();
  const podeEditarLocal = Boolean(espaco.podeGerenciar) || mostrarAdmin;
  const podeExcluirLocal = Boolean(espaco.podeExcluir) || mostrarAdmin;
  const mostrarBarraGestao = podeEditarLocal || podeExcluirLocal;
  const ehProprietarioLocal = !mostrarAdmin && mostrarBarraGestao;

  const relato = status.ultimoRelato;
  const autorRelatoHtml = relato
    ? relato.usuarioId
      ? `<button type="button" data-acao="abrir-perfil-usuario" data-usuario-id="${relato.usuarioId}" class="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-indigo-600 transition">
           ${icone('messageSquare', 'w-3.5 h-3.5 text-slate-500')}
           <span class="underline decoration-dotted underline-offset-2">${escaparHtml(relato.autor)}</span>
         </button>`
      : `<span class="inline-flex items-center gap-1.5 font-semibold text-slate-700">
           ${icone('messageSquare', 'w-3.5 h-3.5 text-slate-500')}
           <span>${escaparHtml(relato.autor)}</span>
         </span>`
    : '';

  const ultimoRelatoHtml = relato
    ? `
      <div class="bg-slate-50 rounded-xl p-3 border border-slate-200/80 text-xs space-y-1.5">
        <div class="flex items-center justify-between gap-2 text-[11px] text-slate-500">
          ${autorRelatoHtml}
          <span>às ${formatarDataHora(relato.criadoEm)}</span>
        </div>
        <p class="text-slate-600 italic leading-snug">
          "${escaparHtml(relato.comentario || `Reportou ambiente ${relato.nivelBarulhoReportado.toLowerCase()} e lotação ${relato.percepcaoLotacao.toLowerCase()}.`)}"
        </p>
        <div class="flex items-center justify-end gap-1.5 pt-1">
          <button
            type="button"
            data-acao="reagir-aviso"
            data-avaliacao-id="${relato.id}"
            data-reacao-tipo="LIKE"
            title="Marcar aviso como útil"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold transition ${
              relato.minhaReacao === 'LIKE'
                ? 'bg-emerald-100 border-emerald-400 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
            }"
          >
            ${icone('thumbsUp', 'w-3 h-3')}
            <span>${Number(relato.totalLikes || 0)}</span>
          </button>
          <button
            type="button"
            data-acao="reagir-aviso"
            data-avaliacao-id="${relato.id}"
            data-reacao-tipo="DISLIKE"
            title="Marcar aviso como desatualizado"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold transition ${
              relato.minhaReacao === 'DISLIKE'
                ? 'bg-rose-100 border-rose-400 text-rose-800'
                : 'bg-white border-slate-200 text-slate-600 hover:border-rose-300'
            }"
          >
            ${icone('thumbsDown', 'w-3 h-3')}
            <span>${Number(relato.totalDislikes || 0)}</span>
          </button>
        </div>
      </div>
    `
    : `
      <div class="bg-slate-50 rounded-xl p-2.5 border border-slate-100 text-[11px] text-slate-400 text-center">
        Nenhum relato colaborativo recente. Seja o primeiro a informar!
      </div>
    `;

  const amigosAqui = Array.isArray(social.amigosEstudandoAgora) ? social.amigosEstudandoAgora : [];
  const faixaAmigosHtml =
    amigosAqui.length > 0
      ? `
        <div class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
          ${icone('users', 'w-3.5 h-3.5 text-emerald-600 shrink-0')}
          <span class="truncate">${amigosAqui.length === 1 ? `${escaparHtml(amigosAqui[0].nome)} está estudando aqui agora` : `${amigosAqui.length} amigos estudando aqui agora`}</span>
        </div>
      `
      : '';

  const barraAdminHtml = mostrarBarraGestao
    ? `
      <div class="flex items-center justify-between gap-2 pt-2 border-t border-dashed ${ehProprietarioLocal ? 'border-amber-300' : 'border-indigo-200'} text-[11px]">
        <span class="inline-flex items-center gap-1 font-bold ${ehProprietarioLocal ? 'text-amber-700' : 'text-indigo-700'} uppercase tracking-wider">
          ${icone(ehProprietarioLocal ? 'building' : 'shield', 'w-3.5 h-3.5')}
          <span>${ehProprietarioLocal ? 'Seu Local' : 'Admin'}</span>
        </span>
        <div class="flex items-center gap-1.5">
          ${
            podeEditarLocal
              ? `
                <button
                  type="button"
                  data-acao="editar-espaco"
                  data-espaco-id="${espaco.id}"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-semibold transition"
                >
                  ${icone('edit', 'w-3 h-3')}
                  <span>Editar</span>
                </button>
              `
              : ''
          }
          ${
            podeExcluirLocal
              ? `
                <button
                  type="button"
                  data-acao="excluir-espaco"
                  data-espaco-id="${espaco.id}"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold transition"
                >
                  ${icone('trash', 'w-3 h-3')}
                  <span>Excluir</span>
                </button>
              `
              : ''
          }
        </div>
      </div>
    `
    : '';

  const alertaSuspensaoEspacoHtml = espacoSuspenso
    ? `
      <div class="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-[11px] text-rose-800 space-y-0.5">
        <p class="font-extrabold inline-flex items-center gap-1">
          ${icone('alertTriangle', 'w-3.5 h-3.5 text-rose-600')}
          <span>Estabelecimento suspenso${espaco.suspensoAte ? ` até ${formatarDataCompleta(espaco.suspensoAte)}` : ''}</span>
        </p>
        ${espaco.motivoPunicao ? `<p class="leading-snug">${escaparHtml(espaco.motivoPunicao)}</p>` : ''}
      </div>
    `
    : '';

  const tintSemaforo =
    semaforo.cor === 'VERDE'
      ? 'emerald'
      : semaforo.cor === 'AMARELO'
        ? 'amber'
        : 'rose';

  return `
    <article class="card-espaco card-fluido bg-white rounded-2xl border ${estilos.cardBorder} shadow-sm flex flex-col justify-between" data-fluid-tint="${tintSemaforo}">
      <div>
        <!-- Capa Ilustrada ou Banner Customizado do Estabelecimento -->
        <div class="capa-espaco-clip relative h-36 sm:h-40 xl:h-44 w-full overflow-hidden rounded-t-[15px] bg-slate-900">
          <img
            src="${escaparHtml(capaSrc)}"
            alt="${escaparHtml(capaPadrao.alt)}"
            loading="lazy"
            class="capa-espaco-img w-full h-full object-cover"
            ${capaEstilo ? `style="${capaEstilo}"` : ''}
          />
          <div class="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent"></div>

          <!-- Topo sobre a capa: Categoria + Badge de Lotação de Alta Opacidade -->
          <div class="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
            <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-slate-900/90 text-white backdrop-blur-xs border border-white/20 shadow-sm">
              ${tipoInfo.iconeHtml}
              <span>${escaparHtml(tipoInfo.texto)}</span>
            </span>

            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-extrabold ${estilos.badgeBg}">
              <span class="w-2.5 h-2.5 rounded-full ${estilos.dotClass}"></span>
              <span>${escaparHtml(semaforo.rotulo)} (${status.taxaOcupacao}%)</span>
            </div>
          </div>

          <!-- Barra Social Discreta no Rodapé da Capa: Curtir + Seguir + Favoritar -->
          <div class="absolute bottom-2.5 right-3 flex items-center gap-1.5">
            <button
              type="button"
              data-acao="curtir-espaco"
              data-espaco-id="${espaco.id}"
              title="${ehCurtido ? 'Remover curtida' : 'Curtir estabelecimento'}"
              aria-pressed="${ehCurtido ? 'true' : 'false'}"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border backdrop-blur-xs text-[11px] font-bold transition ${
                ehCurtido
                  ? 'bg-rose-500/95 border-rose-300 text-white'
                  : 'bg-slate-900/85 border-white/20 text-slate-100 hover:bg-slate-800'
              }"
            >
              ${icone(ehCurtido ? 'heartFilled' : 'heart', 'w-3.5 h-3.5')}
              <span>${Number(social.totalCurtidas || 0)}</span>
            </button>
            <button
              type="button"
              data-acao="seguir-espaco"
              data-espaco-id="${espaco.id}"
              title="${ehSeguido ? 'Deixar de seguir estabelecimento' : 'Seguir estabelecimento'}"
              aria-pressed="${ehSeguido ? 'true' : 'false'}"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border backdrop-blur-xs text-[11px] font-bold transition ${
                ehSeguido
                  ? 'bg-indigo-500/95 border-indigo-300 text-white'
                  : 'bg-slate-900/85 border-white/20 text-slate-100 hover:bg-slate-800'
              }"
            >
              ${icone(ehSeguido ? 'check' : 'plus', 'w-3.5 h-3.5')}
              <span>${ehSeguido ? 'Seguindo' : 'Seguir'} (${Number(social.totalSeguidores || 0)})</span>
            </button>
            <button
              type="button"
              data-acao="favoritar-espaco"
              data-espaco-id="${espaco.id}"
              title="${ehFavorito ? 'Remover dos favoritos' : 'Salvar nos favoritos'}"
              aria-label="${ehFavorito ? 'Remover dos favoritos' : 'Salvar nos favoritos'}"
              aria-pressed="${ehFavorito ? 'true' : 'false'}"
              class="inline-flex items-center justify-center px-2 py-1 rounded-lg border backdrop-blur-xs text-[11px] font-bold transition ${
                ehFavorito
                  ? 'bg-amber-400/95 border-amber-200 text-slate-950'
                  : 'bg-slate-900/85 border-white/20 text-slate-100 hover:bg-slate-800'
              }"
            >
              ${icone(ehFavorito ? 'starFilled' : 'star', 'w-3.5 h-3.5')}
            </button>
          </div>
        </div>

        <div class="p-5 pb-4 space-y-3.5">
          <!-- Nome e Endereço -->
          <div>
            <h3 class="text-base font-extrabold text-slate-900 leading-snug">
              ${escaparHtml(espaco.nome)}
            </h3>
            <p class="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
              ${icone('mapPin', 'w-3.5 h-3.5 text-slate-400')}
              <span>${escaparHtml(espaco.endereco)}</span>
            </p>
          </div>

          ${alertaSuspensaoEspacoHtml}
          ${faixaAmigosHtml}

          <!-- Barra de Ocupação de Assentos/Bancadas -->
          <div class="bg-slate-50 rounded-xl p-3 border border-slate-200/70 space-y-2">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                ${icone('chair', 'w-3.5 h-3.5 text-slate-500')}
                <span>Assentos Livres: <strong class="text-slate-950">${status.assentosDisponiveis}</strong> de ${espaco.capacidadeTotal}</span>
              </span>
              <span class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                ${icone('clock', 'w-3 h-3')}
                <span>${escaparHtml(espaco.horarioFuncionamento)}</span>
              </span>
            </div>
            <div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div class="h-full ${estilos.barBg} rounded-full transition-all duration-500" style="width: ${Math.min(100, status.taxaOcupacao)}%"></div>
            </div>
          </div>

          <!-- Badges de Infraestrutura e Filtros Inteligentes -->
          <div class="flex flex-wrap gap-1.5 text-[11px] font-semibold">
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${silencioInfo.classe}">
              ${silencioInfo.iconeHtml}
              <span>${escaparHtml(silencioInfo.texto)}</span>
            </span>

            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
              espaco.temTomadas && status.tomadasDisponiveisAgora
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }">
              ${icone(espaco.temTomadas ? 'plug' : 'ban', 'w-3.5 h-3.5')}
              <span>${espaco.temTomadas ? (status.tomadasDisponiveisAgora ? 'Tomadas Livres' : 'Tomadas Disputadas') : 'Sem Tomadas'}</span>
            </span>

            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
              espaco.wifiRapido
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }">
              ${icone(espaco.wifiRapido ? 'zap' : 'wifi', 'w-3.5 h-3.5')}
              <span>${espaco.wifiRapido ? 'Wi-Fi Rápido' : 'Wi-Fi Básico'}</span>
            </span>

            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
              espaco.consumoMinimo
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-teal-50 text-teal-800 border-teal-200'
            }">
              ${icone(espaco.consumoMinimo ? 'coffee' : 'graduation', 'w-3.5 h-3.5')}
              <span>${
                espaco.consumoMinimo
                  ? `Consumo mín. ${formatarMoeda(espaco.valorConsumoMinimo || 0)}`
                  : 'Entrada Franca'
              }</span>
            </span>
          </div>

          <!-- Último Relato Crowdsourcing -->
          ${ultimoRelatoHtml}
        </div>
      </div>

      <!-- Rodapé de Ações do Card -->
      <div class="px-5 pb-5 pt-3 border-t border-slate-100 flex flex-col gap-2">
        <button
          type="button"
          data-acao="abrir-reserva"
          data-espaco-id="${espaco.id}"
          ${semVagas ? 'disabled' : ''}
          class="w-full py-2.5 px-4 rounded-xl font-bold text-xs transition shadow-xs flex items-center justify-center gap-1.5 ${
            semVagas
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : estadoGlobal.usuario
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-white'
          }"
        >
          ${icone(semVagas ? 'ban' : estadoGlobal.usuario ? 'chair' : 'lock', 'w-3.5 h-3.5')}
          <span>${
            espacoSuspenso
              ? 'Reservas Pausadas (Local Suspenso)'
              : semVagas
                ? 'Lotação Máxima Atingida (0 vagas)'
                : estadoGlobal.usuario
                  ? 'Garantir Meu Lugar (Mapa de Assentos)'
                  : 'Entrar para Garantir Lugar'
          }</span>
        </button>

        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-acao="abrir-crowd"
            data-espaco-id="${espaco.id}"
            class="py-2 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-[11px] transition flex items-center justify-center gap-1.5"
          >
            ${icone('megaphone', 'w-3.5 h-3.5')}
            <span>Reportar Status</span>
          </button>

          <button
            type="button"
            data-acao="abrir-detalhes"
            data-espaco-id="${espaco.id}"
            class="py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] transition flex items-center justify-center gap-1.5"
          >
            ${icone('building', 'w-3.5 h-3.5')}
            <span>Perfil &amp; Avisos</span>
          </button>
        </div>

        ${barraAdminHtml}
      </div>
    </article>
  `;
}

function renderizarListaEspacosNaTela() {
  const vazioEl = document.getElementById('vazio-espacos');
  const gridEl = document.getElementById('grid-espacos');
  const subtituloEl = document.getElementById('subtitulo-contagem-espacos');
  const apenasFavoritos = document.getElementById('filtro-favoritos')?.checked;
  const apenasSeguidos = document.getElementById('filtro-seguidos')?.checked;

  let espacosFiltrados = estadoGlobal.espacos || [];
  atualizarContadorFavoritos();
  const contadorSeguidosEl = document.getElementById('contador-seguidos');
  if (contadorSeguidosEl) {
    const totalSeguidos = estadoGlobal.usuario
      ? espacosFiltrados.filter((e) => Boolean(e.social?.euSigo)).length
      : 0;
    contadorSeguidosEl.textContent = totalSeguidos;
  }

  if (apenasFavoritos) {
    espacosFiltrados = espacosFiltrados.filter((e) =>
      estadoGlobal.favoritosIds.includes(Number(e.id))
    );
  }
  if (apenasSeguidos) {
    espacosFiltrados = espacosFiltrados.filter((e) =>
      Boolean(estadoGlobal.usuario && e.social?.euSigo)
    );
  }

  if (subtituloEl) {
    subtituloEl.textContent = `Exibindo ${espacosFiltrados.length} espaço(s) monitorado(s) em tempo real`;
  }

  renderizarRecomendacao(espacosFiltrados);

  if (espacosFiltrados.length === 0) {
    if (gridEl) gridEl.innerHTML = '';
    vazioEl?.classList.remove('hidden');
  } else {
    vazioEl?.classList.add('hidden');
    if (gridEl) {
      gridEl.innerHTML = espacosFiltrados.map(renderizarCardEspaco).join('');
    }
  }

  atualizarMetricasResumo();
}

async function carregarEspacos(silencioso = false) {
  const loadingEl = document.getElementById('loading-espacos');
  const erroEl = document.getElementById('erro-espacos');
  const erroMsgEl = document.getElementById('erro-espacos-mensagem');
  const vazioEl = document.getElementById('vazio-espacos');
  const gridEl = document.getElementById('grid-espacos');
  const subtituloEl = document.getElementById('subtitulo-contagem-espacos');

  estadoGlobal.carregandoEspacos = true;
  erroEl?.classList.add('hidden');

  if (!silencioso) {
    loadingEl?.classList.remove('hidden');
    vazioEl?.classList.add('hidden');
    if (gridEl) gridEl.innerHTML = '';
  }

  try {
    const query = obterQueryParamsFiltros();
    const espacos = await requisitarApi(`/api/espacos${query}`);
    estadoGlobal.espacos = espacos;

    loadingEl?.classList.add('hidden');
    renderizarListaEspacosNaTela();
  } catch (erro) {
    loadingEl?.classList.add('hidden');
    erroEl?.classList.remove('hidden');
    if (erroMsgEl) {
      erroMsgEl.textContent = erro.message;
    }
    if (subtituloEl) {
      subtituloEl.textContent = 'Erro ao sincronizar espaços com a API.';
    }
  } finally {
    estadoGlobal.carregandoEspacos = false;
  }
}

// ----------------------------------------------------------------------------
// LISTAGEM E AÇÕES DE RESERVAS (COM TEMPO RESTANTE E TITULARIDADE RBAC)
// ----------------------------------------------------------------------------

function obterBadgeStatusReserva(status) {
  switch (status) {
    case 'ATIVA':
      return `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">${icone('clock', 'w-3 h-3')} <span>Reservado (Aguardando Check-in)</span></span>`;
    case 'EM_ANDAMENTO':
      return `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">${indicadorSemaforo('VERDE', 'w-2 h-2')} <span>Check-in Ativo (Estudando)</span></span>`;
    case 'CONCLUIDA':
      return `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-300">${icone('checkCircle', 'w-3 h-3')} <span>Concluída (Vaga Liberada)</span></span>`;
    case 'CANCELADA':
    default:
      return `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">${icone('ban', 'w-3 h-3')} <span>Cancelada</span></span>`;
  }
}

function usuarioAtualEhTitularReserva(reserva) {
  if (!estadoGlobal.usuario || !estadoGlobal.token) return false;
  if (reserva.usuarioId === null || reserva.usuarioId === undefined) return false;
  return Number(estadoGlobal.usuario.id) === Number(reserva.usuarioId);
}

function renderizarCardReserva(reserva) {
  const podeCheckIn = reserva.status === 'ATIVA';
  const ativaOuAndamento =
    reserva.status === 'ATIVA' || reserva.status === 'EM_ANDAMENTO';
  const ehTitular = usuarioAtualEhTitularReserva(reserva);
  const adminEmReservaAlheia = ehAdminLogado() && !ehTitular;
  const minRestantes = Number(reserva.tempoRestanteMinutos || 0);
  const alertaQuaseExpirando = ativaOuAndamento && minRestantes > 0 && minRestantes <= 30;

  const badgeTempoHtml = ativaOuAndamento
    ? `
      <span class="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border ${
        alertaQuaseExpirando
          ? 'bg-amber-100 text-amber-900 border-amber-300'
          : 'bg-indigo-50 text-indigo-700 border-indigo-200'
      }">
        ${icone('clock', 'w-3 h-3')}
        <span>${escaparHtml(formatarTempoRestante(minRestantes))}</span>
      </span>
    `
    : '';

  let rodapeAcoesHtml = '';
  if (ativaOuAndamento) {
    if (ehTitular) {
      rodapeAcoesHtml = `
        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
          ${
            podeCheckIn
              ? `
            <button
              type="button"
              data-acao="checkin-reserva"
              data-reserva-id="${reserva.id}"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
            >
              ${icone('mapPin', 'w-3.5 h-3.5')}
              <span>Fazer Check-in</span>
            </button>
          `
              : ''
          }

          <button
            type="button"
            data-acao="abrir-checkout"
            data-reserva-id="${reserva.id}"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition"
          >
            ${icone('logout', 'w-3.5 h-3.5')}
            <span>Fazer Check-out</span>
          </button>

          <button
            type="button"
            data-acao="cancelar-reserva"
            data-reserva-id="${reserva.id}"
            class="ml-auto px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold transition"
          >
            Cancelar
          </button>
        </div>
      `;
    } else if (adminEmReservaAlheia) {
      rodapeAcoesHtml = `
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/80">
          <button
            type="button"
            data-acao="cancelar-reserva"
            data-reserva-id="${reserva.id}"
            class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition shrink-0"
          >
            ${icone('ban', 'w-3.5 h-3.5')}
            <span>Cancelar Reserva</span>
          </button>
        </div>
      `;
    } else {
      const textoBloqueio = !estadoGlobal.usuario
        ? 'Faça login para realizar check-in ou check-out'
        : reserva.usuarioId === null || reserva.usuarioId === undefined
          ? 'Gerenciada pela administração'
          : 'Vinculada a outro usuário';
      rodapeAcoesHtml = `
        <div class="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
          <span class="inline-flex items-center gap-1.5">${icone('lock', 'w-3.5 h-3.5')} <span>${textoBloqueio}</span></span>
          ${
            !estadoGlobal.usuario
              ? `<button type="button" data-acao="solicitar-login-reserva" class="font-bold text-indigo-600 hover:underline">Entrar</button>`
              : ''
          }
        </div>
      `;
    }
  }

  const tintReserva =
    reserva.status === 'EM_ANDAMENTO'
      ? 'emerald'
      : reserva.status === 'ATIVA'
        ? 'amber'
        : reserva.status === 'CANCELADA'
          ? 'rose'
          : 'indigo';

  return `
    <div class="card-fluido card-fluido-compacto rounded-xl p-4 border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3" data-fluid-tint="${tintReserva}">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-700">
            ${icone('building', 'w-3.5 h-3.5')}
            <span>${escaparHtml(reserva.espaco?.nome || `Espaço #${reserva.espacoId}`)}</span>
          </span>
          ${obterBadgeStatusReserva(reserva.status)}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
            ${icone('chair', 'w-4 h-4 text-slate-500')}
            <span>${escaparHtml(reserva.identificadorAssento)}</span>
          </h4>
          <div class="flex items-center gap-1.5">
            ${badgeTempoHtml}
            <span class="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
              ${icone('clock', 'w-3 h-3')}
              <span>${reserva.duracaoHoras}h</span>
            </span>
          </div>
        </div>

        <p class="inline-flex items-center gap-1.5 text-xs text-slate-600">
          ${icone('user', 'w-3.5 h-3.5 text-slate-400')}
          <span><strong>${escaparHtml(reserva.nomeUsuario)}</strong> (${escaparHtml(reserva.emailUsuario)})</span>
        </p>

        <p class="text-[11px] text-slate-500">
          Início: <strong>${formatarDataHora(reserva.dataHoraInicio)}</strong> • Previsão término: <strong>${formatarDataHora(reserva.dataHoraFimPrevista)}</strong>
        </p>
      </div>

      ${rodapeAcoesHtml}
    </div>
  `;
}

async function carregarReservas(silencioso = false) {
  const loadingEl = document.getElementById('loading-reservas');
  const listaEl = document.getElementById('lista-reservas');
  const statusFiltro = document.getElementById('filtro-status-reserva')?.value || '';
  const apenasMinhas = document.getElementById('filtro-apenas-minhas')?.checked;

  estadoGlobal.carregandoReservas = true;
  if (!silencioso) loadingEl?.classList.remove('hidden');

  try {
    const params = new URLSearchParams();
    if (statusFiltro) params.set('status', statusFiltro);
    if (apenasMinhas && estadoGlobal.token) params.set('apenasMinhas', 'true');

    const qs = params.toString();
    const reservas = await requisitarApi(`/api/reservas${qs ? `?${qs}` : ''}`);
    estadoGlobal.reservas = reservas;

    loadingEl?.classList.add('hidden');

    if (listaEl) {
      if (!estadoGlobal.usuario || !estadoGlobal.token) {
        listaEl.innerHTML = `
          <div class="col-span-full py-9 px-4 text-center space-y-3 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <div class="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              ${icone('lock', 'w-5 h-5')}
            </div>
            <div class="space-y-1">
              <p class="text-sm font-bold text-slate-800">Suas reservas são privadas</p>
              <p class="text-xs text-slate-500 max-w-md mx-auto">
                Por privacidade, cada pessoa visualiza apenas as próprias reservas. Entre na sua conta para acompanhar horários, fazer check-in ou check-out.
              </p>
            </div>
            <button type="button" data-acao="solicitar-login-reserva" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition">
              ${icone('login', 'w-3.5 h-3.5')}
              <span>Entrar / Criar Conta</span>
            </button>
          </div>
        `;
      } else if (reservas.length === 0) {
        listaEl.innerHTML = `
          <div class="col-span-full py-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            Nenhuma reserva encontrada para o filtro selecionado.
          </div>
        `;
      } else {
        listaEl.innerHTML = reservas.map(renderizarCardReserva).join('');
      }
    }

    atualizarMetricasResumo();
  } catch (erro) {
    loadingEl?.classList.add('hidden');
    if (listaEl) {
      listaEl.innerHTML = `
        <div class="col-span-full p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">
          Erro ao carregar reservas: ${escaparHtml(erro.message)}
        </div>
      `;
    }
  } finally {
    estadoGlobal.carregandoReservas = false;
  }
}

function atualizarMetricasResumo() {
  const totalEspacosEl = document.getElementById('metrica-total-espacos');
  const assentosLivresEl = document.getElementById('metrica-assentos-livres');
  const espacosVerdesEl = document.getElementById('metrica-espacos-verdes');
  const reservasAtivasEl = document.getElementById('metrica-reservas-ativas');
  const contadorNavEl = document.getElementById('contador-nav-reservas');

  const espacos = estadoGlobal.espacos || [];
  const totalAssentosLivres = espacos.reduce(
    (acc, esp) => acc + (esp.statusTempoReal?.assentosDisponiveis || 0),
    0
  );
  const totalOcupados = espacos.reduce(
    (acc, esp) => acc + (esp.statusTempoReal?.assentosOcupados || 0),
    0
  );
  const totalVerdes = espacos.filter(
    (esp) => esp.statusTempoReal?.semaforo?.cor === 'VERDE'
  ).length;

  if (totalEspacosEl) totalEspacosEl.textContent = espacos.length;
  if (assentosLivresEl) assentosLivresEl.textContent = totalAssentosLivres;
  if (espacosVerdesEl) espacosVerdesEl.textContent = totalVerdes;
  if (reservasAtivasEl) reservasAtivasEl.textContent = totalOcupados;
  if (contadorNavEl) contadorNavEl.textContent = totalOcupados;
}

// ----------------------------------------------------------------------------
// MAPA VISUAL DE ASSENTOS E MODAIS INTERATIVOS
// ----------------------------------------------------------------------------

let elementoFocoAnterior = null;
let resolverConfirmacaoAtual = null;

function abrirModal(idModal) {
  const modal = document.getElementById(idModal);
  if (!modal) return;
  elementoFocoAnterior = document.activeElement;
  modal.classList.remove('hidden');
  const focavel = modal.querySelector(
    'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
  );
  if (focavel && typeof focavel.focus === 'function') {
    setTimeout(() => focavel.focus(), 20);
  }
}

function fecharModal(idModal) {
  const modal = document.getElementById(idModal);
  if (!modal) return;
  modal.classList.add('hidden');

  if (idModal === 'modal-auth') {
    ['login-senha', 'registro-senha'].forEach((campoId) => {
      const campo = document.getElementById(campoId);
      if (campo) campo.type = 'password';
      const btn = document.querySelector(`[data-toggle-senha="${campoId}"]`);
      if (btn) btn.innerHTML = icone('eye', 'w-4 h-4');
    });
  }

  if (idModal === 'modal-confirmacao' && resolverConfirmacaoAtual) {
    const resolver = resolverConfirmacaoAtual;
    resolverConfirmacaoAtual = null;
    resolver(false);
  }

  if (elementoFocoAnterior && typeof elementoFocoAnterior.focus === 'function') {
    elementoFocoAnterior.focus();
    elementoFocoAnterior = null;
  }
}

function solicitarConfirmacaoModal({
  titulo = 'Confirmar ação',
  mensagem = 'Deseja continuar?',
  textoBotao = 'Confirmar',
} = {}) {
  const tituloEl = document.getElementById('confirmacao-titulo');
  const msgEl = document.getElementById('confirmacao-mensagem');
  const btnOk = document.getElementById('btn-confirmacao-ok');

  if (tituloEl) tituloEl.textContent = titulo;
  if (msgEl) msgEl.textContent = mensagem;
  if (btnOk) btnOk.textContent = textoBotao;

  abrirModal('modal-confirmacao');

  return new Promise((resolve) => {
    resolverConfirmacaoAtual = resolve;
  });
}

function finalizarConfirmacaoModal(confirmado) {
  const resolver = resolverConfirmacaoAtual;
  resolverConfirmacaoAtual = null;
  fecharModal('modal-confirmacao');
  if (resolver) resolver(confirmado);
}

async function abrirModalUsuarios() {
  if (window.SpotSocial?.abrirModalUsuariosComModeracao) {
    return window.SpotSocial.abrirModalUsuariosComModeracao();
  }
  if (!ehAdminLogado()) {
    exibirToast('Acesso restrito a administradores.', 'erro');
    return;
  }

  const listaEl = document.getElementById('lista-usuarios-admin');
  const subtituloEl = document.getElementById('subtitulo-modal-usuarios');

  if (listaEl) {
    listaEl.innerHTML = `<div class="py-8 text-center text-xs text-slate-500">Carregando contas cadastradas...</div>`;
  }
  abrirModal('modal-usuarios');

  try {
    const usuarios = await requisitarApi('/api/auth/usuarios');
    if (subtituloEl) {
      subtituloEl.textContent = `${usuarios.length} conta(s) registrada(s) na plataforma`;
    }

    if (!listaEl) return;

    if (usuarios.length === 0) {
      listaEl.innerHTML = `<div class="py-6 text-center text-xs text-slate-400">Nenhuma conta cadastrada.</div>`;
      return;
    }

    listaEl.innerHTML = usuarios
      .map((u) => {
        const ehAdmin = u.papel === 'ADMIN';
        const badgePapel = ehAdmin
          ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 text-indigo-800 border border-indigo-200">${icone('shield', 'w-3 h-3')} <span>ADMIN</span></span>`
          : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">${icone('graduation', 'w-3 h-3')} <span>USUÁRIO</span></span>`;

        return `
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div class="space-y-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <strong class="text-slate-900">${escaparHtml(u.nome)}</strong>
                ${badgePapel}
              </div>
              <p class="text-slate-500">${escaparHtml(u.email)}</p>
            </div>
            <div class="flex items-center gap-3 text-[11px] text-slate-500 shrink-0">
              <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold text-slate-700">
                ${icone('chair', 'w-3 h-3')}
                <span>${Number(u.totalReservas || 0)} reserva(s)</span>
              </span>
              <span>Desde ${formatarDataCompleta(u.criadoEm)}</span>
            </div>
          </div>
        `;
      })
      .join('');
  } catch (erro) {
    if (listaEl) {
      listaEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">${escaparHtml(erro.message)}</div>`;
    }
  }
}

function gerarMapaVisualAssentos(espaco) {
  const ocupados = (espaco.reservasAtivas || []).map((r) => ({
    rotulo: r.identificadorAssento,
    chave: r.identificadorAssento.trim().toLowerCase(),
    ocupado: true,
    usuario: r.nomeUsuario,
  }));

  const ocupadosSet = new Set(ocupados.map((o) => o.chave));
  const vagasRestantes = Math.max(0, espaco.capacidadeTotal - ocupados.length);
  const livres = [];

  let contadorSugestao = 1;
  while (livres.length < vagasRestantes && contadorSugestao <= espaco.capacidadeTotal + 30) {
    const rotuloCandidato = `Bancada Principal - Assento ${String(contadorSugestao).padStart(2, '0')}`;
    if (!ocupadosSet.has(rotuloCandidato.toLowerCase())) {
      livres.push({
        rotulo: rotuloCandidato,
        chave: rotuloCandidato.toLowerCase(),
        ocupado: false,
      });
    }
    contadorSugestao += 1;
  }

  return [...livres, ...ocupados];
}

function renderizarGridAssentosNoModal(espaco, assentoSelecionado) {
  const gridEl = document.getElementById('mapa-assentos-grid');
  if (!gridEl) return;

  const itens = gerarMapaVisualAssentos(espaco);
  const chaveSelecionada = String(assentoSelecionado || '').trim().toLowerCase();

  gridEl.innerHTML = itens
    .map((item) => {
      if (item.ocupado) {
        return `
          <button
            type="button"
            disabled
            title="Ocupado por ${escaparHtml(item.usuario || 'usuário')}"
            class="inline-flex items-center gap-1.5 p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-semibold text-left opacity-75 cursor-not-allowed truncate"
          >
            ${icone('lock', 'w-3 h-3')}
            <span class="truncate">${escaparHtml(item.rotulo)}</span>
          </button>
        `;
      }

      const selecionado = item.chave === chaveSelecionada;
      return `
        <button
          type="button"
          data-selecionar-assento="${escaparHtml(item.rotulo)}"
          class="inline-flex items-center gap-1.5 p-2 rounded-lg border text-[11px] font-bold text-left transition truncate ${
            selecionado
              ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
              : 'border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800'
          }"
        >
          ${icone('chair', 'w-3 h-3')}
          <span class="truncate">${escaparHtml(item.rotulo)}</span>
        </button>
      `;
    })
    .join('');
}

function configurarModalReserva(espacoId) {
  if (!estadoGlobal.usuario || !estadoGlobal.token) {
    exibirToast('Faça login ou crie uma conta para reservar um assento.', 'info');
    alternarAbaAuth('login');
    abrirModal('modal-auth');
    return;
  }

  const espaco = estadoGlobal.espacos.find((e) => e.id === Number(espacoId));
  if (!espaco) return;

  document.getElementById('reserva-espaco-id').value = espaco.id;
  document.getElementById('modal-reserva-nome-espaco').textContent = `${espaco.nome} (${espaco.statusTempoReal.assentosDisponiveis} vagas livres de ${espaco.capacidadeTotal})`;

  // Autopreenchimento se o usuário estiver autenticado
  if (estadoGlobal.usuario) {
    document.getElementById('reserva-nome').value = estadoGlobal.usuario.nome;
    document.getElementById('reserva-email').value = estadoGlobal.usuario.email;
  }

  const mapa = gerarMapaVisualAssentos(espaco);
  const primeiroLivre = mapa.find((m) => !m.ocupado);
  const sugestaoAssento = primeiroLivre
    ? primeiroLivre.rotulo
    : 'Bancada Principal - Assento 01';

  document.getElementById('reserva-assento').value = sugestaoAssento;
  renderizarGridAssentosNoModal(espaco, sugestaoAssento);

  const ocupados = (espaco.reservasAtivas || []).map((r) => r.identificadorAssento);
  const sugestaoEl = document.getElementById('sugestao-assentos-ocupados');
  if (sugestaoEl) {
    sugestaoEl.textContent =
      ocupados.length > 0
        ? `Clique em um assento livre acima ou digite a identificação da posição desejada.`
        : 'Todos os assentos deste espaço estão livres neste instante!';
  }

  abrirModal('modal-reserva');
}

function configurarModalCrowdsourcing(espacoId) {
  const espaco = estadoGlobal.espacos.find((e) => e.id === Number(espacoId));
  if (!espaco) return;

  document.getElementById('crowd-espaco-id').value = espaco.id;
  document.getElementById('modal-crowd-nome-espaco').textContent = espaco.nome;
  document.getElementById('crowd-barulho').value = espaco.statusTempoReal.nivelSilencioAtual;
  document.getElementById('crowd-comentario').value = '';
  document.getElementById('crowd-autor').value = estadoGlobal.usuario?.nome || '';

  abrirModal('modal-crowdsourcing');
}

function atualizarVisibilidadeAvaliacaoCheckout(incluir) {
  const camposEl = document.getElementById('checkout-campos-avaliacao');
  const btnSubmit = document.getElementById('btn-submit-checkout');
  if (camposEl) {
    camposEl.classList.toggle('hidden', !incluir);
  }
  if (btnSubmit) {
    btnSubmit.innerHTML = incluir
      ? `${icone('send', 'w-3.5 h-3.5')} <span>Concluir Check-out e Avaliar</span>`
      : `${icone('logout', 'w-3.5 h-3.5')} <span>Confirmar Check-out</span>`;
  }
}

function configurarModalCheckout(reservaId) {
  const reserva = estadoGlobal.reservas.find((r) => r.id === Number(reservaId));
  document.getElementById('checkout-reserva-id').value = reservaId;
  document.getElementById('checkout-comentario').value = '';

  const chkAvaliacao = document.getElementById('checkout-incluir-avaliacao');
  if (chkAvaliacao) chkAvaliacao.checked = false;
  atualizarVisibilidadeAvaliacaoCheckout(false);

  const resumoEl = document.getElementById('modal-checkout-resumo');
  if (resumoEl && reserva) {
    resumoEl.textContent = `${reserva.identificadorAssento} • ${reserva.espaco?.nome || ''} (${reserva.nomeUsuario})`;
  }

  abrirModal('modal-checkout');
}

function abrirModalCadastroEspaco() {
  document.getElementById('form-novo-espaco')?.reset();
  document.getElementById('espaco-editando-id').value = '';
  const sub = document.getElementById('subtitulo-modal-espaco');
  if (sub) {
    sub.textContent = ehAdminLogado()
      ? 'Gestão Administrativa (ADMIN)'
      : 'Gestão do Proprietário (DONO Verificado)';
  }
  document.getElementById('titulo-modal-espaco').innerHTML = `${icone('building', 'w-4 h-4 text-indigo-600')} <span>Cadastrar Espaço de Estudo</span>`;
  document.getElementById('btn-submit-novo-espaco').innerHTML = `${icone('plus', 'w-3.5 h-3.5')} <span>Cadastrar Espaço</span>`;
  document.getElementById('novo-espaco-capacidade').value = '10';
  document.getElementById('novo-espaco-horario').value = '08:00 às 22:00';
  document.getElementById('novo-espaco-tomadas').checked = true;
  document.getElementById('novo-espaco-wifi').checked = true;
  const campoEmail = document.getElementById('novo-espaco-email-contato');
  if (campoEmail && ehDonoLogado()) {
    campoEmail.value = estadoGlobal.usuario?.emailContato || estadoGlobal.usuario?.email || '';
  }
  abrirModal('modal-novo-espaco');
}

function abrirModalEdicaoEspaco(espacoId, espacoFornecido = null) {
  const espaco =
    espacoFornecido || estadoGlobal.espacos.find((e) => e.id === Number(espacoId));
  if (!espaco) return;

  const sub = document.getElementById('subtitulo-modal-espaco');
  if (sub) {
    sub.textContent = ehAdminLogado()
      ? 'Gestão Administrativa (ADMIN)'
      : 'Gestão do Proprietário (DONO Verificado)';
  }
  document.getElementById('espaco-editando-id').value = espaco.id;
  document.getElementById('titulo-modal-espaco').innerHTML = `${icone('edit', 'w-4 h-4 text-indigo-600')} <span>Editar Espaço Parceiro</span>`;
  document.getElementById('btn-submit-novo-espaco').innerHTML = `${icone('save', 'w-3.5 h-3.5')} <span>Salvar Alterações</span>`;

  document.getElementById('novo-espaco-nome').value = espaco.nome;
  document.getElementById('novo-espaco-tipo').value = espaco.tipo;
  document.getElementById('novo-espaco-endereco').value = espaco.endereco;
  const campoEmail = document.getElementById('novo-espaco-email-contato');
  if (campoEmail) campoEmail.value = espaco.emailContato || '';
  document.getElementById('novo-espaco-descricao').value = espaco.descricao || '';
  document.getElementById('novo-espaco-capacidade').value = espaco.capacidadeTotal;
  document.getElementById('novo-espaco-silencio').value = espaco.nivelSilencioPadrao;
  document.getElementById('novo-espaco-horario').value = espaco.horarioFuncionamento;
  document.getElementById('novo-espaco-tomadas').checked = Boolean(espaco.temTomadas);
  document.getElementById('novo-espaco-wifi').checked = Boolean(espaco.wifiRapido);
  document.getElementById('novo-espaco-consumo').checked = Boolean(espaco.consumoMinimo);
  document.getElementById('novo-espaco-valor-consumo').value =
    espaco.valorConsumoMinimo !== null && espaco.valorConsumoMinimo !== undefined
      ? espaco.valorConsumoMinimo
      : '';

  abrirModal('modal-novo-espaco');
}

async function excluirEspacoConfirmado(espacoId, botao, espacoFornecido = null) {
  const espaco =
    espacoFornecido || estadoGlobal.espacos.find((e) => e.id === Number(espacoId));
  if (!espaco) return false;

  const confirmar = await solicitarConfirmacaoModal({
    titulo: 'Excluir Espaço Parceiro',
    mensagem: `Deseja realmente remover o espaço "${espaco.nome}" e todas as reservas e relatos associados? Esta ação não poderá ser desfeita.`,
    textoBotao: 'Excluir Espaço',
  });
  if (!confirmar) return false;

  try {
    if (botao) definirBotaoCarregando(botao, true, 'Excluindo...');
    const res = await requisitarApi(`/api/espacos/${espaco.id}`, {
      method: 'DELETE',
    });
    exibirToast(res.mensagem || 'Espaço removido com sucesso.', 'info');
    await sincronizarTudo();
    return true;
  } catch (erro) {
    exibirToast(erro.message, 'erro');
    if (botao) definirBotaoCarregando(botao, false);
    return false;
  }
}

async function abrirModalDetalhesEspaco(espacoId) {
  if (window.SpotSocial?.abrirPerfilEstabelecimento) {
    return window.SpotSocial.abrirPerfilEstabelecimento(espacoId);
  }
  const corpoEl = document.getElementById('detalhes-corpo');
  const nomeEl = document.getElementById('detalhes-nome');
  const enderecoEl = document.getElementById('detalhes-endereco');
  const tipoBadgeEl = document.getElementById('detalhes-tipo-badge');

  if (corpoEl) {
    corpoEl.innerHTML = `<div class="py-8 text-center text-xs text-slate-500">Carregando detalhes completos do espaço...</div>`;
  }
  abrirModal('modal-detalhes');

  try {
    const espaco = await requisitarApi(`/api/espacos/${espacoId}`);
    const tipoInfo = formatarRotuloTipo(espaco.tipo);
    const capa = imagemCategoriaEspaco(espaco.tipo);

    if (tipoBadgeEl) {
      tipoBadgeEl.innerHTML = `${tipoInfo.iconeHtml} <span>${escaparHtml(tipoInfo.texto)}</span>`;
    }
    if (nomeEl) nomeEl.textContent = espaco.nome;
    if (enderecoEl) enderecoEl.textContent = `${espaco.endereco} • Funcionamento: ${espaco.horarioFuncionamento}`;

    const reservasHtml =
      (espaco.reservasAtivas || []).length > 0
        ? espaco.reservasAtivas
            .map(
              (r) => `
            <li class="flex items-center justify-between gap-2 py-2 px-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <span class="inline-flex items-center gap-1.5">${icone('chair', 'w-3.5 h-3.5 text-slate-500')} <span><strong>${escaparHtml(r.identificadorAssento)}</strong> — ${escaparHtml(r.nomeUsuario)}</span></span>
              <span class="inline-flex items-center gap-1.5 font-semibold text-slate-600 shrink-0">${r.duracaoHoras}h (${r.status === 'EM_ANDAMENTO' ? `${indicadorSemaforo('VERDE', 'w-2 h-2')} No local` : `${icone('clock', 'w-3 h-3')} Reservado`})</span>
            </li>
          `
            )
            .join('')
        : `<p class="text-xs text-slate-400">Nenhuma bancada reservada neste instante.</p>`;

    const avaliacoesHtml =
      (espaco.avaliacoesRecentes || []).length > 0
        ? espaco.avaliacoesRecentes
            .map(
              (av) => `
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
              <div class="flex items-center justify-between">
                <strong class="inline-flex items-center gap-1.5 text-slate-800">${icone('messageSquare', 'w-3.5 h-3.5 text-slate-500')} <span>${escaparHtml(av.autor)}</span></strong>
                <span class="text-[11px] text-slate-400">às ${formatarDataHora(av.criadoEm)}</span>
              </div>
              <div class="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span class="px-2 py-0.5 rounded bg-white border border-slate-200">Ruído: ${escaparHtml(av.nivelBarulhoReportado)}</span>
                <span class="px-2 py-0.5 rounded bg-white border border-slate-200">Percepção: ${escaparHtml(av.percepcaoLotacao)}</span>
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200">${icone(av.tomadasDisponiveis ? 'plug' : 'ban', 'w-3 h-3')} <span>${av.tomadasDisponiveis ? 'Tomadas livres' : 'Sem tomadas livres'}</span></span>
              </div>
              ${av.comentario ? `<p class="text-slate-600 italic pt-1">"${escaparHtml(av.comentario)}"</p>` : ''}
            </div>
          `
            )
            .join('')
        : `<p class="text-xs text-slate-400">Ainda não há relatos colaborativos para este espaço.</p>`;

    if (corpoEl) {
      corpoEl.innerHTML = `
        <div class="rounded-xl overflow-hidden border border-slate-200 h-40 w-full bg-slate-900">
          <img
            src="${capa.src}"
            alt="${escaparHtml(capa.alt)}"
            class="w-full h-full object-cover"
          />
        </div>

        <p class="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          ${escaparHtml(espaco.descricao || 'Espaço parceiro monitorado em tempo real.')}
        </p>

        <div>
          <h4 class="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            ${icone('chair', 'w-3.5 h-3.5')}
            <span>Posições Ocupadas Agora (${(espaco.reservasAtivas || []).length}/${espaco.capacidadeTotal})</span>
          </h4>
          <ul class="space-y-1.5">${reservasHtml}</ul>
        </div>

        <div>
          <h4 class="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            ${icone('radio', 'w-3.5 h-3.5')}
            <span>Histórico Recente de Crowdsourcing (${(espaco.avaliacoesRecentes || []).length})</span>
          </h4>
          <div class="space-y-2">${avaliacoesHtml}</div>
        </div>
      `;
    }
  } catch (erro) {
    if (corpoEl) {
      corpoEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">${escaparHtml(erro.message)}</div>`;
    }
  }
}

// ----------------------------------------------------------------------------
// SUBMISSÃO DE FORMULÁRIOS E EVENT LISTENERS
// ----------------------------------------------------------------------------

async function sincronizarTudo(silencioso = false) {
  await Promise.all([
    verificarHealthApi(),
    carregarEspacos(silencioso),
    carregarReservas(silencioso),
    window.SpotSocial?.atualizarBadgeNotificacoes ? window.SpotSocial.atualizarBadgeNotificacoes() : Promise.resolve(),
  ]);
}

document.addEventListener('DOMContentLoaded', async () => {
  window.SpotIcons?.hidratarIcones();
  inicializarTema();
  carregarEstadoLocal();
  atualizarContadorFavoritos();
  atualizarInterfaceAutenticacao();
  configurarAutoSync(true);

  await validarSessaoSalvaNoServidor();
  await sincronizarTudo();

  // Botão de Modo Escuro / Claro (Slide Switch com transição gradual)
  document.getElementById('btn-toggle-tema')?.addEventListener('click', () => {
    aplicarTema(!estadoGlobal.modoEscuro, true);
  });

  // Toggle Auto-Sync 30s
  document.getElementById('btn-auto-sync')?.addEventListener('click', () => {
    const novoEstado = !estadoGlobal.autoSyncAtivo;
    configurarAutoSync(novoEstado);
    exibirToast(
      novoEstado
        ? 'Sincronização automática (30s) ativada!'
        : 'Sincronização automática pausada.',
      'info'
    );
  });

  // Botão atualizar tudo
  document.getElementById('btn-atualizar-tudo')?.addEventListener('click', () => {
    exibirToast('Sincronizando lotação em tempo real...', 'info');
    sincronizarTudo();
  });

  document.getElementById('btn-tentar-novamente')?.addEventListener('click', () =>
    sincronizarTudo()
  );

  // Abrir modal de autenticação e alternar abas
  document.getElementById('btn-abrir-auth')?.addEventListener('click', () => {
    alternarAbaAuth('login');
    abrirModal('modal-auth');
  });

  document.getElementById('tab-btn-login')?.addEventListener('click', () =>
    alternarAbaAuth('login')
  );
  document.getElementById('tab-btn-registro')?.addEventListener('click', () => {
    alternarAbaAuth('registro');
  });

  // Links "Ainda não possui conta? Registre-se aqui" / Cadastrar Loja / Voltar para Login / Ler Regras
  document.getElementById('btn-link-ir-registro')?.addEventListener('click', () => {
    alternarTipoCadastro('USUARIO');
    alternarAbaAuth('registro');
  });
  document.getElementById('btn-link-ir-registro-loja')?.addEventListener('click', () => {
    alternarTipoCadastro('ESTABELECIMENTO');
    alternarAbaAuth('registro');
  });
  document.getElementById('btn-link-ir-login')?.addEventListener('click', () => {
    alternarAbaAuth('login');
  });
  document.getElementById('btn-link-ver-regras-auth')?.addEventListener('click', (evento) => {
    // Impede que o listener global de "clique fora" feche o menu logo após abri-lo
    evento.preventDefault();
    evento.stopPropagation();
    fecharModal('modal-auth');
    alternarAbaMenuHamburguer('regras');
    alternarMenuFiltros(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    document.getElementById('menu-aba-regras')?.scrollIntoView?.({ block: 'nearest' });
  });

  document.querySelectorAll('[data-tipo-conta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      alternarTipoCadastro(btn.getAttribute('data-tipo-conta'));
    });
  });

  // Abas e atalhos do Menu Hambúrguer (Filtros, Regras, Cadastrar Loja, Meus Estabelecimentos, Moderação)
  document.querySelectorAll('[data-aba-menu]').forEach((btn) => {
    btn.addEventListener('click', () => {
      alternarAbaMenuHamburguer(btn.getAttribute('data-aba-menu'));
    });
  });
  document.getElementById('btn-regras-fechar-menu')?.addEventListener('click', () => {
    alternarMenuFiltros(false);
  });
  document.getElementById('menu-btn-cadastrar-loja')?.addEventListener('click', () => {
    alternarMenuFiltros(false);
    alternarTipoCadastro('ESTABELECIMENTO');
    alternarAbaAuth('registro');
    abrirModal('modal-auth');
  });
  document.getElementById('btn-regras-ir-cadastro-loja')?.addEventListener('click', () => {
    alternarMenuFiltros(false);
    alternarTipoCadastro('ESTABELECIMENTO');
    alternarAbaAuth('registro');
    abrirModal('modal-auth');
  });
  document.getElementById('menu-btn-meus-espacos')?.addEventListener('click', () => {
    alternarMenuFiltros(false);
    window.SpotSocial?.abrirModalMeusEspacos?.();
  });
  document.getElementById('btn-banner-meus-espacos')?.addEventListener('click', () => {
    window.SpotSocial?.abrirModalMeusEspacos?.();
  });
  document.getElementById('menu-btn-moderacao-admin')?.addEventListener('click', () => {
    alternarMenuFiltros(false);
    window.SpotSocial?.abrirModalUsuariosComModeracao?.('verificacoes');
  });

  // Logout
  document.getElementById('btn-logout')?.addEventListener('click', async () => {
    limparSessaoAutenticada();
    exibirToast('Sessão encerrada com sucesso.', 'info');
    await sincronizarTudo(true);
  });

  // Submissão de Login
  document.getElementById('form-login')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const btn = document.getElementById('btn-submit-login');
    const email = document.getElementById('login-email').value.trim();
    const senha = document.getElementById('login-senha').value;

    try {
      definirBotaoCarregando(btn, true, 'Autenticando...');
      const res = await requisitarApi('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, senha }),
      });

      salvarSessaoAutenticada(res.token, res.usuario);
      fecharModal('modal-auth');
      document.getElementById('form-login').reset();
      exibirToast(`Bem-vindo(a), ${res.usuario.nome}! (${res.usuario.papel})`, 'sucesso');
      await sincronizarTudo(true);
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btn, false);
    }
  });

  // Submissão de Registro (Conta Pessoal ou Loja/Estabelecimento)
  document.getElementById('form-registro')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const btn = document.getElementById('btn-submit-registro');
    const tipoConta = document.getElementById('registro-tipo-conta')?.value || 'USUARIO';
    const nome = document.getElementById('registro-nome').value.trim();
    const email = document.getElementById('registro-email').value.trim();
    const senha = document.getElementById('registro-senha').value;

    const payload = { tipoConta, nome, email, senha };
    if (tipoConta === 'ESTABELECIMENTO') {
      payload.emailContato = document.getElementById('registro-email-contato')?.value.trim() || email;
      const nomeLoja = document.getElementById('registro-loja-nome')?.value.trim() || '';
      if (nomeLoja) {
        payload.estabelecimento = {
          nome: nomeLoja,
          tipo: document.getElementById('registro-loja-tipo')?.value || 'CAFETERIA',
          endereco: document.getElementById('registro-loja-endereco')?.value.trim() || '',
          capacidadeTotal: Number(document.getElementById('registro-loja-capacidade')?.value || 10),
          horarioFuncionamento:
            document.getElementById('registro-loja-horario')?.value.trim() || '08:00 às 20:00',
          descricao: document.getElementById('registro-loja-descricao')?.value.trim() || '',
        };
      }
    }

    try {
      definirBotaoCarregando(
        btn,
        true,
        tipoConta === 'ESTABELECIMENTO' ? 'Enviando cadastro...' : 'Criando conta...'
      );
      const res = await requisitarApi('/api/auth/registro', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      salvarSessaoAutenticada(res.token, res.usuario);
      fecharModal('modal-auth');
      document.getElementById('form-registro').reset();
      alternarTipoCadastro('USUARIO');
      exibirToast(res.mensagem || 'Conta criada com sucesso!', 'sucesso');
      await sincronizarTudo(true);
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btn, false);
    }
  });

  // Clique no banner de Recomendação Inteligente
  document.getElementById('banner-recomendacao')?.addEventListener('click', (evento) => {
    const botao = evento.target.closest('button[data-recomendacao-espaco-id]');
    if (!botao) return;
    configurarModalReserva(botao.dataset.recomendacaoEspacoId);
  });

  // Clique nos assentos livres do Mapa Visual de Assentos no Modal de Reserva
  document.getElementById('mapa-assentos-grid')?.addEventListener('click', (evento) => {
    const botao = evento.target.closest('button[data-selecionar-assento]');
    if (!botao) return;
    const assentoEscolhido = botao.dataset.selecionarAssento;
    const espacoId = Number(document.getElementById('reserva-espaco-id').value);
    const espaco = estadoGlobal.espacos.find((e) => e.id === espacoId);

    document.getElementById('reserva-assento').value = assentoEscolhido;
    if (espaco) {
      renderizarGridAssentosNoModal(espaco, assentoEscolhido);
    }
  });

  // Menu Hambúrguer à Esquerda (Pesquisa + Filtros animados para baixo)
  document.getElementById('btn-menu-filtros')?.addEventListener('click', (evento) => {
    evento.stopPropagation();
    alternarMenuFiltros();
  });

  document.getElementById('btn-fechar-menu-filtros')?.addEventListener('click', () => {
    alternarMenuFiltros(false);
  });

  document.getElementById('btn-limpar-busca-texto')?.addEventListener('click', () => {
    const campo = document.getElementById('filtro-busca');
    if (campo) {
      campo.value = '';
      campo.focus();
    }
    atualizarContadorFiltrosAtivos();
    carregarEspacos();
  });

  document.addEventListener('click', (evento) => {
    const drawer = document.getElementById('menu-filtros-drawer');
    const btnMenu = document.getElementById('btn-menu-filtros');
    if (!drawer || !drawer.classList.contains('is-open')) return;
    if (drawer.contains(evento.target) || btnMenu?.contains(evento.target)) return;
    // Cliques dentro de modais (login, cadastro, etc.) nunca fecham o menu hambúrguer
    if (evento.target.closest?.('[role="dialog"]')) return;
    // Alvo removido do DOM durante o próprio clique (ex.: re-render) não deve fechar o menu
    if (!document.body.contains(evento.target)) return;
    alternarMenuFiltros(false);
  });

  // Eventos de Filtros Inteligentes e Ordenação
  const idsFiltrosApi = [
    'filtro-tipo',
    'filtro-silencio',
    'filtro-semaforo',
    'filtro-ordenar',
    'filtro-tomadas',
    'filtro-wifi',
    'filtro-gratuito',
  ];
  idsFiltrosApi.forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      atualizarContadorFiltrosAtivos();
      carregarEspacos();
    });
  });

  document.getElementById('filtro-favoritos')?.addEventListener('change', () => {
    atualizarContadorFiltrosAtivos();
    renderizarListaEspacosNaTela();
  });

  document.getElementById('filtro-seguidos')?.addEventListener('change', () => {
    atualizarContadorFiltrosAtivos();
    renderizarListaEspacosNaTela();
  });

  let timeoutBusca = null;
  document.getElementById('filtro-busca')?.addEventListener('input', () => {
    atualizarContadorFiltrosAtivos();
    clearTimeout(timeoutBusca);
    timeoutBusca = setTimeout(() => carregarEspacos(), 300);
  });

  document.getElementById('btn-limpar-filtros')?.addEventListener('click', () => {
    document.getElementById('form-filtros')?.reset();
    const campoBusca = document.getElementById('filtro-busca');
    if (campoBusca) campoBusca.value = '';
    document.getElementById('filtro-tomadas').checked = false;
    document.getElementById('filtro-wifi').checked = false;
    document.getElementById('filtro-gratuito').checked = false;
    document.getElementById('filtro-favoritos').checked = false;
    const chkSeguidos = document.getElementById('filtro-seguidos');
    if (chkSeguidos) chkSeguidos.checked = false;
    atualizarContadorFiltrosAtivos();
    carregarEspacos();
  });

  // Filtros de reservas
  document.getElementById('filtro-status-reserva')?.addEventListener('change', () =>
    carregarReservas()
  );
  document.getElementById('filtro-apenas-minhas')?.addEventListener('change', () =>
    carregarReservas()
  );

  // Abrir modal de novo espaço e painel de usuários (ADMIN)
  document.getElementById('btn-abrir-novo-espaco')?.addEventListener('click', () => {
    abrirModalCadastroEspaco();
  });

  document.getElementById('btn-abrir-usuarios')?.addEventListener('click', () => {
    abrirModalUsuarios();
  });

  // Botões do modal de confirmação estilizado
  document.getElementById('btn-confirmacao-ok')?.addEventListener('click', () => {
    finalizarConfirmacaoModal(true);
  });
  document.getElementById('btn-confirmacao-cancelar')?.addEventListener('click', () => {
    finalizarConfirmacaoModal(false);
  });
  document.getElementById('btn-confirmacao-fechar')?.addEventListener('click', () => {
    finalizarConfirmacaoModal(false);
  });

  // Mostrar / ocultar senha nos formulários de autenticação
  document.querySelectorAll('[data-toggle-senha]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const alvoId = btn.getAttribute('data-toggle-senha');
      const input = document.getElementById(alvoId);
      if (!input) return;
      const mostrar = input.type === 'password';
      input.type = mostrar ? 'text' : 'password';
      btn.innerHTML = icone(mostrar ? 'eyeOff' : 'eye', 'w-4 h-4');
    });
  });

  // Fechar modais via atributo data-close-modal
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fecharModal(btn.getAttribute('data-close-modal'));
    });
  });

  // Acessibilidade: fechar modal ao clicar no backdrop (overlay)
  document.querySelectorAll('[role="dialog"]').forEach((modal) => {
    modal.addEventListener('click', (evento) => {
      if (evento.target === modal) {
        fecharModal(modal.id);
      }
    });
  });

  // Acessibilidade: fechar modal ou menu hambúrguer ao pressionar tecla Escape
  document.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape') return;
    const modaisAbertos = Array.from(document.querySelectorAll('[role="dialog"]')).filter(
      (m) => !m.classList.contains('hidden')
    );
    if (modaisAbertos.length > 0) {
      const ultimoAberto = modaisAbertos[modaisAbertos.length - 1];
      fecharModal(ultimoAberto.id);
      return;
    }
    const drawer = document.getElementById('menu-filtros-drawer');
    if (drawer?.classList.contains('is-open')) {
      alternarMenuFiltros(false);
    }
  });

  // Delegação de eventos nos Cards de Espaços
  document.getElementById('grid-espacos')?.addEventListener('click', (evento) => {
    const botao = evento.target.closest('button[data-acao]');
    if (!botao) return;

    const acao = botao.dataset.acao;
    const espacoId = botao.dataset.espacoId;

    if (acao === 'abrir-reserva') configurarModalReserva(espacoId);
    if (acao === 'abrir-crowd') configurarModalCrowdsourcing(espacoId);
    if (acao === 'abrir-detalhes') abrirModalDetalhesEspaco(espacoId);
    if (acao === 'favoritar-espaco') alternarFavoritoEspaco(espacoId);
    if (acao === 'curtir-espaco') window.SpotSocial?.alternarCurtidaEspaco(espacoId);
    if (acao === 'seguir-espaco') window.SpotSocial?.alternarSeguirEspaco(espacoId);
    if (acao === 'abrir-perfil-usuario') window.SpotSocial?.abrirPerfilUsuario(botao.dataset.usuarioId);
    if (acao === 'reagir-aviso') window.SpotSocial?.reagirAvaliacao(botao.dataset.avaliacaoId, botao.dataset.reacaoTipo);
    if (acao === 'editar-espaco') abrirModalEdicaoEspaco(espacoId);
    if (acao === 'excluir-espaco') excluirEspacoConfirmado(espacoId, botao);
  });

  // Delegação de eventos na Lista de Reservas (Check-in, Check-out, Cancelar)
  document.getElementById('lista-reservas')?.addEventListener('click', async (evento) => {
    const botao = evento.target.closest('button[data-acao]');
    if (!botao) return;

    const acao = botao.dataset.acao;
    const reservaId = botao.dataset.reservaId;

    if (acao === 'solicitar-login-reserva') {
      alternarAbaAuth('login');
      abrirModal('modal-auth');
      return;
    }

    if (acao === 'abrir-checkout') {
      configurarModalCheckout(reservaId);
      return;
    }

    if (acao === 'checkin-reserva') {
      try {
        definirBotaoCarregando(botao, true, 'Check-in...');
        const resposta = await requisitarApi(`/api/reservas/${reservaId}/checkin`, {
          method: 'PATCH',
        });
        exibirToast(resposta.mensagem || 'Check-in realizado com sucesso!', 'sucesso');
        await sincronizarTudo(true);
      } catch (erro) {
        exibirToast(erro.message, 'erro');
        definirBotaoCarregando(botao, false);
      }
    }

    if (acao === 'cancelar-reserva') {
      try {
        definirBotaoCarregando(botao, true, 'Cancelando...');
        const resposta = await requisitarApi(`/api/reservas/${reservaId}/cancelar`, {
          method: 'PATCH',
        });
        exibirToast(resposta.mensagem || 'Reserva cancelada e assento liberado.', 'info');
        await sincronizarTudo(true);
      } catch (erro) {
        exibirToast(erro.message, 'erro');
        definirBotaoCarregando(botao, false);
      }
    }
  });

  // Submissão: Reserva Rápida de Assento (2 a 4 horas)
  document.getElementById('form-reserva')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const btnSubmit = document.getElementById('btn-submit-reserva');

    const espacoId = Number(document.getElementById('reserva-espaco-id').value);
    const nomeUsuario = document.getElementById('reserva-nome').value.trim();
    const emailUsuario = document.getElementById('reserva-email').value.trim();
    const identificadorAssento = document.getElementById('reserva-assento').value.trim();
    const duracaoSelecionada = document.querySelector('input[name="duracaoHoras"]:checked')?.value;

    try {
      definirBotaoCarregando(btnSubmit, true, 'Reservando assento...');
      const resultado = await requisitarApi('/api/reservas', {
        method: 'POST',
        body: JSON.stringify({
          espacoId,
          nomeUsuario,
          emailUsuario,
          identificadorAssento,
          duracaoHoras: Number(duracaoSelecionada),
        }),
      });

      fecharModal('modal-reserva');
      document.getElementById('form-reserva').reset();
      exibirToast(resultado.mensagem || 'Assento reservado com sucesso!', 'sucesso');
      await sincronizarTudo(true);
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btnSubmit, false);
    }
  });

  // Alternar campos opcionais de avaliação no modal de Check-out
  document.getElementById('checkout-incluir-avaliacao')?.addEventListener('change', (evento) => {
    atualizarVisibilidadeAvaliacaoCheckout(Boolean(evento.target.checked));
  });

  // Submissão: Check-out Rápido + Avaliação Colaborativa Opcional (Crowdsourcing)
  document.getElementById('form-checkout')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const btnSubmit = document.getElementById('btn-submit-checkout');
    const reservaId = document.getElementById('checkout-reserva-id').value;
    const incluirAvaliacao = Boolean(
      document.getElementById('checkout-incluir-avaliacao')?.checked
    );

    const payload = incluirAvaliacao
      ? {
          avaliacao: {
            nivelBarulhoReportado: document.getElementById('checkout-barulho').value,
            percepcaoLotacao: document.getElementById('checkout-lotacao').value,
            tomadasDisponiveis: document.getElementById('checkout-tomadas').checked,
            comentario: document.getElementById('checkout-comentario').value.trim(),
          },
        }
      : {};

    try {
      definirBotaoCarregando(btnSubmit, true, 'Liberando vaga...');
      const resultado = await requisitarApi(`/api/reservas/${reservaId}/checkout`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      fecharModal('modal-checkout');
      exibirToast(resultado.mensagem || 'Check-out realizado e vaga liberada!', 'sucesso');
      await sincronizarTudo(true);
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btnSubmit, false);
    }
  });

  // Submissão: Relato Colaborativo Avulso (Crowdsourcing)
  document.getElementById('form-crowdsourcing')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const btnSubmit = document.getElementById('btn-submit-crowd');
    const espacoId = document.getElementById('crowd-espaco-id').value;

    const payload = {
      autor: document.getElementById('crowd-autor').value.trim(),
      nivelBarulhoReportado: document.getElementById('crowd-barulho').value,
      percepcaoLotacao: document.getElementById('crowd-lotacao').value,
      tomadasDisponiveis: document.getElementById('crowd-tomadas').checked,
      comentario: document.getElementById('crowd-comentario').value.trim(),
    };

    try {
      definirBotaoCarregando(btnSubmit, true, 'Enviando relato...');
      await requisitarApi(`/api/espacos/${espacoId}/avaliacoes`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      fecharModal('modal-crowdsourcing');
      exibirToast('Relato colaborativo enviado! Status de lotação atualizado.', 'sucesso');
      await sincronizarTudo(true);
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btnSubmit, false);
    }
  });

  // Submissão: Cadastro ou Edição de Espaço Parceiro (ADMIN - POST ou PATCH)
  document.getElementById('form-novo-espaco')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const btnSubmit = document.getElementById('btn-submit-novo-espaco');
    const idEditando = document.getElementById('espaco-editando-id').value.trim();

    const payload = {
      nome: document.getElementById('novo-espaco-nome').value.trim(),
      tipo: document.getElementById('novo-espaco-tipo').value,
      endereco: document.getElementById('novo-espaco-endereco').value.trim(),
      emailContato: document.getElementById('novo-espaco-email-contato')?.value.trim() || null,
      descricao: document.getElementById('novo-espaco-descricao').value.trim(),
      capacidadeTotal: Number(document.getElementById('novo-espaco-capacidade').value),
      nivelSilencioPadrao: document.getElementById('novo-espaco-silencio').value,
      horarioFuncionamento: document.getElementById('novo-espaco-horario').value.trim(),
      temTomadas: document.getElementById('novo-espaco-tomadas').checked,
      wifiRapido: document.getElementById('novo-espaco-wifi').checked,
      consumoMinimo: document.getElementById('novo-espaco-consumo').checked,
      valorConsumoMinimo: document.getElementById('novo-espaco-valor-consumo').value,
    };

    try {
      definirBotaoCarregando(btnSubmit, true, 'Salvando...');
      if (idEditando) {
        await requisitarApi(`/api/espacos/${idEditando}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        exibirToast('Espaço atualizado com sucesso!', 'sucesso');
      } else {
        await requisitarApi('/api/espacos', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        exibirToast('Novo espaço cadastrado com sucesso!', 'sucesso');
      }

      fecharModal('modal-novo-espaco');
      document.getElementById('form-novo-espaco').reset();
      await sincronizarTudo(true);
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btnSubmit, false);
    }
  });
});

// Expõe utilitários compartilhados para o módulo social/perfis/moderação (public/js/social-ui.js)
window.SpotApp = {
  estadoGlobal,
  requisitarApi,
  exibirToast,
  definirBotaoCarregando,
  escaparHtml,
  icone,
  indicadorSemaforo,
  imagemCategoriaEspaco,
  formatarDataHora,
  formatarDataCompleta,
  formatarRotuloTipo,
  abrirModal,
  fecharModal,
  alternarAbaAuth,
  alternarTipoCadastro,
  alternarMenuFiltros,
  alternarAbaMenuHamburguer,
  ehAdminLogado,
  ehDonoLogado,
  ehDonoVerificadoLogado,
  abrirModalCadastroEspaco,
  abrirModalEdicaoEspaco,
  excluirEspacoConfirmado,
  sincronizarTudo,
  renderizarListaEspacosNaTela,
  atualizarInterfaceAutenticacao,
  alternarFavoritoEspaco,
  obterIniciais,
  estiloMidiaEnquadrada,
  renderizarAvatarHtml,
  solicitarConfirmacaoModal,
};
