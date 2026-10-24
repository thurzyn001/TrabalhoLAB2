/**
 * ============================================================================
 * FRONTEND CLIENT (FETCH API) - SPOTSTUDY WAZE (MVP Nº 20)
 * Disciplina: Laboratório de Programação - Ciência da Computação (UNIFACVEST)
 * ============================================================================
 */

const estadoGlobal = {
  espacos: [],
  reservas: [],
  carregandoEspacos: false,
  carregandoReservas: false,
};

// ----------------------------------------------------------------------------
// UTILITÁRIOS DE SEGURANÇA E FORMATAÇÃO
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

function formatarMoeda(valor) {
  if (valor === null || valor === undefined) return '';
  return Number(valor).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

// ----------------------------------------------------------------------------
// FEEDBACK VISUAL (TOASTS E ESTADOS DE BOTÃO LOADING)
// ----------------------------------------------------------------------------

function exibirToast(mensagem, tipo = 'sucesso') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const cores = {
    sucesso: 'bg-emerald-600 border-emerald-500 text-white',
    erro: 'bg-rose-600 border-rose-500 text-white',
    info: 'bg-slate-900 border-slate-700 text-white',
  };

  const icones = {
    sucesso: '✅',
    erro: '⚠️',
    info: 'ℹ️',
  };

  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl border shadow-xl text-xs font-semibold modal-content-animate ${
    cores[tipo] || cores.info
  }`;
  toast.innerHTML = `
    <span class="text-base leading-none">${icones[tipo] || 'ℹ️'}</span>
    <div class="flex-1 leading-relaxed">${escaparHtml(mensagem)}</div>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 250);
  }, 4200);
}

function definirBotaoCarregando(botao, carregando, textoCarregando = 'Processando...') {
  if (!botao) return;
  if (carregando) {
    botao.dataset.textoOriginal = botao.innerHTML;
    botao.disabled = true;
    botao.classList.add('opacity-70', 'cursor-not-allowed');
    botao.innerHTML = `<span class="inline-block animate-spin mr-1">⏳</span> ${escaparHtml(textoCarregando)}`;
  } else {
    botao.disabled = false;
    botao.classList.remove('opacity-70', 'cursor-not-allowed');
    if (botao.dataset.textoOriginal) {
      botao.innerHTML = botao.dataset.textoOriginal;
    }
  }
}

// ----------------------------------------------------------------------------
// CLIENTE HTTP CENTRALIZADO (FETCH API COM TRATAMENTO DE ERROS)
// ----------------------------------------------------------------------------

async function requisitarApi(endpoint, opcoes = {}) {
  const config = {
    headers: {
      'Content-Type': 'application/json',
      ...(opcoes.headers || {}),
    },
    ...opcoes,
  };

  const resposta = await fetch(endpoint, config);
  let dados = null;

  try {
    dados = await resposta.json();
  } catch (_err) {
    dados = null;
  }

  if (!resposta.ok) {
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
// VERIFICAÇÃO DE HEALTHCHECK DA API
// ----------------------------------------------------------------------------

async function verificarHealthApi() {
  const dot = document.getElementById('dot-api-status');
  const texto = document.getElementById('texto-api-status');

  try {
    const saude = await requisitarApi('/api/health');
    if (dot && texto) {
      dot.className = 'w-2 h-2 rounded-full bg-emerald-400';
      texto.textContent = `API & PostgreSQL Online (${saude.status})`;
    }
  } catch (erro) {
    if (dot && texto) {
      dot.className = 'w-2 h-2 rounded-full bg-rose-500';
      texto.textContent = 'Banco Offline (Verifique o Docker)';
    }
  }
}

// ----------------------------------------------------------------------------
// LISTAGEM DE ESPAÇOS, FILTROS INTELIGENTES E SEMÁFORO EM TEMPO REAL
// ----------------------------------------------------------------------------

function obterQueryParamsFiltros() {
  const params = new URLSearchParams();

  const busca = document.getElementById('filtro-busca')?.value.trim();
  const tipo = document.getElementById('filtro-tipo')?.value;
  const nivelSilencio = document.getElementById('filtro-silencio')?.value;
  const corSemaforo = document.getElementById('filtro-semaforo')?.value;
  const temTomadas = document.getElementById('filtro-tomadas')?.checked;
  const wifiRapido = document.getElementById('filtro-wifi')?.checked;
  const gratuito = document.getElementById('filtro-gratuito')?.checked;

  if (busca) params.set('busca', busca);
  if (tipo) params.set('tipo', tipo);
  if (nivelSilencio) params.set('nivelSilencio', nivelSilencio);
  if (corSemaforo) params.set('corSemaforo', corSemaforo);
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
        badgeBg: 'bg-emerald-50 border-emerald-300 text-emerald-800',
        dotClass: 'bg-emerald-500 dot-semaforo-verde',
        barBg: 'bg-emerald-500',
        cardBorder: 'border-slate-200 hover:border-emerald-300',
      };
    case 'AMARELO':
      return {
        badgeBg: 'bg-amber-50 border-amber-300 text-amber-900',
        dotClass: 'bg-amber-500 dot-semaforo-amarelo',
        barBg: 'bg-amber-500',
        cardBorder: 'border-amber-200 hover:border-amber-400',
      };
    case 'VERMELHO':
    default:
      return {
        badgeBg: 'bg-rose-50 border-rose-300 text-rose-800',
        dotClass: 'bg-rose-500 dot-semaforo-vermelho',
        barBg: 'bg-rose-500',
        cardBorder: 'border-rose-200 hover:border-rose-400',
      };
  }
}

function formatarRotuloTipo(tipo) {
  const mapa = {
    BIBLIOTECA: { icone: '📚', texto: 'Biblioteca' },
    CAFETERIA: { icone: '☕', texto: 'Cafeteria Parceira' },
    COWORKING: { icone: '💻', texto: 'Coworking' },
  };
  return mapa[tipo] || { icone: '📍', texto: tipo };
}

function formatarRotuloSilencio(nivel) {
  const mapa = {
    SILENCIOSO: { icone: '🤫', texto: 'Silencioso', classe: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    MODERADO: { icone: '🔉', texto: 'Ruído Moderado', classe: 'bg-amber-50 text-amber-800 border-amber-200' },
    MOVIMENTADO: { icone: '🗣️', texto: 'Movimentado', classe: 'bg-rose-50 text-rose-700 border-rose-200' },
  };
  return mapa[nivel] || { icone: '🔊', texto: nivel, classe: 'bg-slate-100 text-slate-700 border-slate-200' };
}

function renderizarCardEspaco(espaco) {
  const status = espaco.statusTempoReal;
  const semaforo = status.semaforo;
  const estilos = obterEstilosSemaforo(semaforo.cor);
  const tipoInfo = formatarRotuloTipo(espaco.tipo);
  const silencioInfo = formatarRotuloSilencio(status.nivelSilencioAtual);
  const semVagas = status.assentosDisponiveis <= 0;

  const ultimoRelatoHtml = status.ultimoRelato
    ? `
      <div class="bg-slate-50 rounded-xl p-3 border border-slate-200/80 text-xs space-y-1">
        <div class="flex items-center justify-between text-[11px] text-slate-500">
          <span class="font-semibold text-slate-700">💬 ${escaparHtml(status.ultimoRelato.autor)}</span>
          <span>às ${formatarDataHora(status.ultimoRelato.criadoEm)}</span>
        </div>
        <p class="text-slate-600 italic leading-snug">
          "${escaparHtml(status.ultimoRelato.comentario || `Reportou ambiente ${status.ultimoRelato.nivelBarulhoReportado.toLowerCase()} e lotação ${status.ultimoRelato.percepcaoLotacao.toLowerCase()}.`)}"
        </p>
      </div>
    `
    : `
      <div class="bg-slate-50 rounded-xl p-2.5 border border-slate-100 text-[11px] text-slate-400 text-center">
        Nenhum relato colaborativo recente. Seja o primeiro a informar!
      </div>
    `;

  return `
    <article class="card-espaco bg-white rounded-2xl p-5 border ${estilos.cardBorder} shadow-sm flex flex-col justify-between gap-4">
      <div class="space-y-3.5">
        <!-- Topo: Categoria + Badge Semáforo em Tempo Real -->
        <div class="flex items-start justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
            <span>${tipoInfo.icone}</span>
            <span>${escaparHtml(tipoInfo.texto)}</span>
          </span>

          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-extrabold ${estilos.badgeBg}">
            <span class="w-2.5 h-2.5 rounded-full ${estilos.dotClass}"></span>
            <span>${escaparHtml(semaforo.rotulo)} (${status.taxaOcupacao}%)</span>
          </div>
        </div>

        <!-- Nome e Endereço -->
        <div>
          <h3 class="text-base font-extrabold text-slate-900 leading-snug">
            ${escaparHtml(espaco.nome)}
          </h3>
          <p class="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
            <span>📍</span>
            <span>${escaparHtml(espaco.endereco)}</span>
          </p>
        </div>

        <!-- Barra de Ocupação de Assentos/Bancadas -->
        <div class="bg-slate-50 rounded-xl p-3 border border-slate-200/70 space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-slate-700">
              💺 Assentos Livres: <strong class="text-slate-950">${status.assentosDisponiveis}</strong> de ${espaco.capacidadeTotal}
            </span>
            <span class="text-[11px] font-semibold text-slate-500">
              🕒 ${escaparHtml(espaco.horarioFuncionamento)}
            </span>
          </div>
          <div class="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div class="h-full ${estilos.barBg} rounded-full transition-all duration-500" style="width: ${Math.min(100, status.taxaOcupacao)}%"></div>
          </div>
        </div>

        <!-- Badges de Infraestrutura e Filtros Inteligentes -->
        <div class="flex flex-wrap gap-1.5 text-[11px] font-semibold">
          <span class="px-2.5 py-1 rounded-lg border ${silencioInfo.classe}">
            ${silencioInfo.icone} ${escaparHtml(silencioInfo.texto)}
          </span>

          <span class="px-2.5 py-1 rounded-lg border ${
            espaco.temTomadas && status.tomadasDisponiveisAgora
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-slate-100 text-slate-500 border-slate-200'
          }">
            ${espaco.temTomadas ? (status.tomadasDisponiveisAgora ? '🔌 Tomadas Livres' : '🔌 Tomadas Disputadas') : '🚫 Sem Tomadas'}
          </span>

          <span class="px-2.5 py-1 rounded-lg border ${
            espaco.wifiRapido
              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
              : 'bg-slate-100 text-slate-500 border-slate-200'
          }">
            ${espaco.wifiRapido ? '⚡ Wi-Fi Rápido' : '📶 Wi-Fi Básico'}
          </span>

          <span class="px-2.5 py-1 rounded-lg border ${
            espaco.consumoMinimo
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-teal-50 text-teal-800 border-teal-200'
          }">
            ${
              espaco.consumoMinimo
                ? `☕ Consumo mín. ${formatarMoeda(espaco.valorConsumoMinimo || 0)}`
                : '🎓 Entrada Franca'
            }
          </span>
        </div>

        <!-- Último Relato Crowdsourcing -->
        ${ultimoRelatoHtml}
      </div>

      <!-- Rodapé de Ações do Card -->
      <div class="pt-3 border-t border-slate-100 flex flex-col gap-2">
        <button
          type="button"
          data-acao="abrir-reserva"
          data-espaco-id="${espaco.id}"
          ${semVagas ? 'disabled' : ''}
          class="w-full py-2.5 px-4 rounded-xl font-bold text-xs transition shadow-xs flex items-center justify-center gap-1.5 ${
            semVagas
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          }"
        >
          <span>${semVagas ? '🔴' : '🪑'}</span>
          <span>${semVagas ? 'Lotação Máxima Atingida (0 vagas)' : 'Garantir Meu Lugar (2h a 4h)'}</span>
        </button>

        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-acao="abrir-crowd"
            data-espaco-id="${espaco.id}"
            class="py-2 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-[11px] transition flex items-center justify-center gap-1"
          >
            <span>📢</span>
            <span>Reportar Status</span>
          </button>

          <button
            type="button"
            data-acao="abrir-detalhes"
            data-espaco-id="${espaco.id}"
            class="py-2 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold text-[11px] transition flex items-center justify-center gap-1"
          >
            <span>🔎</span>
            <span>Ver Detalhes</span>
          </button>
        </div>
      </div>
    </article>
  `;
}

async function carregarEspacos() {
  const loadingEl = document.getElementById('loading-espacos');
  const erroEl = document.getElementById('erro-espacos');
  const erroMsgEl = document.getElementById('erro-espacos-mensagem');
  const vazioEl = document.getElementById('vazio-espacos');
  const gridEl = document.getElementById('grid-espacos');
  const subtituloEl = document.getElementById('subtitulo-contagem-espacos');

  estadoGlobal.carregandoEspacos = true;
  loadingEl?.classList.remove('hidden');
  erroEl?.classList.add('hidden');
  vazioEl?.classList.add('hidden');
  if (gridEl) gridEl.innerHTML = '';

  try {
    const query = obterQueryParamsFiltros();
    const espacos = await requisitarApi(`/api/espacos${query}`);
    estadoGlobal.espacos = espacos;

    loadingEl?.classList.add('hidden');

    if (subtituloEl) {
      subtituloEl.textContent = `Exibindo ${espacos.length} espaço(s) monitorado(s) em tempo real`;
    }

    if (espacos.length === 0) {
      vazioEl?.classList.remove('hidden');
    } else if (gridEl) {
      gridEl.innerHTML = espacos.map(renderizarCardEspaco).join('');
    }

    atualizarMetricasResumo();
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
// LISTAGEM E AÇÕES DE RESERVAS (CHECK-IN, CHECK-OUT COLABORATIVO, CANCELAR)
// ----------------------------------------------------------------------------

function obterBadgeStatusReserva(status) {
  switch (status) {
    case 'ATIVA':
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">⏳ Reservado (Aguardando Check-in)</span>`;
    case 'EM_ANDAMENTO':
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">🟢 Check-in Ativo (Estudando)</span>`;
    case 'CONCLUIDA':
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-300">✅ Concluída (Vaga Liberada)</span>`;
    case 'CANCELADA':
    default:
      return `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">🚫 Cancelada</span>`;
  }
}

function renderizarCardReserva(reserva) {
  const podeCheckIn = reserva.status === 'ATIVA';
  const podeCheckOut = reserva.status === 'ATIVA' || reserva.status === 'EM_ANDAMENTO';

  return `
    <div class="rounded-xl p-4 border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-extrabold text-indigo-700">
            🏛️ ${escaparHtml(reserva.espaco?.nome || `Espaço #${reserva.espacoId}`)}
          </span>
          ${obterBadgeStatusReserva(reserva.status)}
        </div>

        <div class="flex items-center justify-between">
          <h4 class="text-sm font-bold text-slate-900">
            🪑 ${escaparHtml(reserva.identificadorAssento)}
          </h4>
          <span class="text-xs font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
            ⏱️ Bloco de ${reserva.duracaoHoras}h
          </span>
        </div>

        <p class="text-xs text-slate-600">
          👤 <strong>${escaparHtml(reserva.nomeUsuario)}</strong> (${escaparHtml(reserva.emailUsuario)})
        </p>

        <p class="text-[11px] text-slate-500">
          Início: <strong>${formatarDataHora(reserva.dataHoraInicio)}</strong> • Previsão término: <strong>${formatarDataHora(reserva.dataHoraFimPrevista)}</strong>
        </p>
      </div>

      ${
        podeCheckOut
          ? `
        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
          ${
            podeCheckIn
              ? `
            <button
              type="button"
              data-acao="checkin-reserva"
              data-reserva-id="${reserva.id}"
              class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
            >
              📍 Fazer Check-in
            </button>
          `
              : ''
          }

          <button
            type="button"
            data-acao="abrir-checkout"
            data-reserva-id="${reserva.id}"
            class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition"
          >
            👋 Fazer Check-out + Avaliar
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
      `
          : ''
      }
    </div>
  `;
}

async function carregarReservas() {
  const loadingEl = document.getElementById('loading-reservas');
  const listaEl = document.getElementById('lista-reservas');
  const statusFiltro = document.getElementById('filtro-status-reserva')?.value || 'ATIVAS_AGORA';

  estadoGlobal.carregandoReservas = true;
  loadingEl?.classList.remove('hidden');

  try {
    const query = statusFiltro ? `?status=${encodeURIComponent(statusFiltro)}` : '';
    const reservas = await requisitarApi(`/api/reservas${query}`);
    estadoGlobal.reservas = reservas;

    loadingEl?.classList.add('hidden');

    if (listaEl) {
      if (reservas.length === 0) {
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
// CONTROLE DE MODAIS E FORMULÁRIOS INTERATIVOS
// ----------------------------------------------------------------------------

function abrirModal(idModal) {
  const modal = document.getElementById(idModal);
  if (modal) modal.classList.remove('hidden');
}

function fecharModal(idModal) {
  const modal = document.getElementById(idModal);
  if (modal) modal.classList.add('hidden');
}

function configurarModalReserva(espacoId) {
  const espaco = estadoGlobal.espacos.find((e) => e.id === Number(espacoId));
  if (!espaco) return;

  document.getElementById('reserva-espaco-id').value = espaco.id;
  document.getElementById('modal-reserva-nome-espaco').textContent = `${espaco.nome} (${espaco.statusTempoReal.assentosDisponiveis} vagas livres de ${espaco.capacidadeTotal})`;

  const ocupados = (espaco.reservasAtivas || []).map((r) => r.identificadorAssento);
  const sugestaoEl = document.getElementById('sugestao-assentos-ocupados');
  if (sugestaoEl) {
    sugestaoEl.textContent =
      ocupados.length > 0
        ? `Assentos já ocupados agora: ${ocupados.slice(0, 4).join(', ')}${ocupados.length > 4 ? '...' : ''}`
        : 'Todos os assentos deste espaço estão livres no momento!';
  }

  // Sugere automaticamente um assento livre
  const proximoNumero = ocupados.length + 1;
  document.getElementById('reserva-assento').value = `Bancada Principal - Assento ${String(proximoNumero).padStart(2, '0')}`;

  abrirModal('modal-reserva');
}

function configurarModalCrowdsourcing(espacoId) {
  const espaco = estadoGlobal.espacos.find((e) => e.id === Number(espacoId));
  if (!espaco) return;

  document.getElementById('crowd-espaco-id').value = espaco.id;
  document.getElementById('modal-crowd-nome-espaco').textContent = espaco.nome;
  document.getElementById('crowd-barulho').value = espaco.statusTempoReal.nivelSilencioAtual;
  document.getElementById('crowd-comentario').value = '';

  abrirModal('modal-crowdsourcing');
}

function configurarModalCheckout(reservaId) {
  const reserva = estadoGlobal.reservas.find((r) => r.id === Number(reservaId));
  document.getElementById('checkout-reserva-id').value = reservaId;
  document.getElementById('checkout-comentario').value = '';

  const resumoEl = document.getElementById('modal-checkout-resumo');
  if (resumoEl && reserva) {
    resumoEl.textContent = `${reserva.identificadorAssento} • ${reserva.espaco?.nome || ''} (${reserva.nomeUsuario})`;
  }

  abrirModal('modal-checkout');
}

async function abrirModalDetalhesEspaco(espacoId) {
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

    if (tipoBadgeEl) tipoBadgeEl.textContent = `${tipoInfo.icone} ${tipoInfo.texto}`;
    if (nomeEl) nomeEl.textContent = espaco.nome;
    if (enderecoEl) enderecoEl.textContent = `${espaco.endereco} • Funcionamento: ${espaco.horarioFuncionamento}`;

    const reservasHtml =
      (espaco.reservasAtivas || []).length > 0
        ? espaco.reservasAtivas
            .map(
              (r) => `
            <li class="flex items-center justify-between py-2 px-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <span>🪑 <strong>${escaparHtml(r.identificadorAssento)}</strong> — ${escaparHtml(r.nomeUsuario)}</span>
              <span class="font-semibold text-slate-600">${r.duracaoHoras}h (${r.status === 'EM_ANDAMENTO' ? '🟢 No local' : '⏳ Reservado'})</span>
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
                <strong class="text-slate-800">💬 ${escaparHtml(av.autor)}</strong>
                <span class="text-[11px] text-slate-400">às ${formatarDataHora(av.criadoEm)}</span>
              </div>
              <div class="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                <span class="px-2 py-0.5 rounded bg-white border border-slate-200">Ruído: ${escaparHtml(av.nivelBarulhoReportado)}</span>
                <span class="px-2 py-0.5 rounded bg-white border border-slate-200">Percepção: ${escaparHtml(av.percepcaoLotacao)}</span>
                <span class="px-2 py-0.5 rounded bg-white border border-slate-200">${av.tomadasDisponiveis ? '🔌 Tomadas livres' : '🚫 Sem tomadas livres'}</span>
              </div>
              ${av.comentario ? `<p class="text-slate-600 italic pt-1">"${escaparHtml(av.comentario)}"</p>` : ''}
            </div>
          `
            )
            .join('')
        : `<p class="text-xs text-slate-400">Ainda não há relatos colaborativos para este espaço.</p>`;

    if (corpoEl) {
      corpoEl.innerHTML = `
        <p class="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
          ${escaparHtml(espaco.descricao || 'Espaço parceiro monitorado em tempo real.')}
        </p>

        <div>
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            🪑 Posições Ocupadas Agora (${(espaco.reservasAtivas || []).length}/${espaco.capacidadeTotal})
          </h4>
          <ul class="space-y-1.5">${reservasHtml}</ul>
        </div>

        <div>
          <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            📡 Histórico Recente de Crowdsourcing (${(espaco.avaliacoesRecentes || []).length})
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

async function sincronizarTudo() {
  await Promise.all([verificarHealthApi(), carregarEspacos(), carregarReservas()]);
}

document.addEventListener('DOMContentLoaded', () => {
  sincronizarTudo();

  // Botão atualizar tudo
  document.getElementById('btn-atualizar-tudo')?.addEventListener('click', () => {
    exibirToast('Sincronizando lotação em tempo real...', 'info');
    sincronizarTudo();
  });

  document.getElementById('btn-tentar-novamente')?.addEventListener('click', sincronizarTudo);

  // Eventos de Filtros Inteligentes
  const idsFiltrosChange = [
    'filtro-tipo',
    'filtro-silencio',
    'filtro-semaforo',
    'filtro-tomadas',
    'filtro-wifi',
    'filtro-gratuito',
  ];
  idsFiltrosChange.forEach((id) => {
    document.getElementById(id)?.addEventListener('change', carregarEspacos);
  });

  let timeoutBusca = null;
  document.getElementById('filtro-busca')?.addEventListener('input', () => {
    clearTimeout(timeoutBusca);
    timeoutBusca = setTimeout(carregarEspacos, 300);
  });

  document.getElementById('btn-limpar-filtros')?.addEventListener('click', () => {
    document.getElementById('form-filtros')?.reset();
    document.getElementById('filtro-tomadas').checked = false;
    document.getElementById('filtro-wifi').checked = false;
    document.getElementById('filtro-gratuito').checked = false;
    carregarEspacos();
  });

  // Filtro de status de reservas
  document.getElementById('filtro-status-reserva')?.addEventListener('change', carregarReservas);

  // Abrir modal de novo espaço
  document.getElementById('btn-abrir-novo-espaco')?.addEventListener('click', () => {
    abrirModal('modal-novo-espaco');
  });

  // Fechar modais via atributo data-close-modal
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fecharModal(btn.getAttribute('data-close-modal'));
    });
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
  });

  // Delegação de eventos na Lista de Reservas (Check-in, Check-out, Cancelar)
  document.getElementById('lista-reservas')?.addEventListener('click', async (evento) => {
    const botao = evento.target.closest('button[data-acao]');
    if (!botao) return;

    const acao = botao.dataset.acao;
    const reservaId = botao.dataset.reservaId;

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
        await sincronizarTudo();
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
        await sincronizarTudo();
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
      await sincronizarTudo();
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btnSubmit, false);
    }
  });

  // Submissão: Check-out Rápido + Avaliação Colaborativa (Crowdsourcing)
  document.getElementById('form-checkout')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const btnSubmit = document.getElementById('btn-submit-checkout');
    const reservaId = document.getElementById('checkout-reserva-id').value;

    const payload = {
      avaliacao: {
        nivelBarulhoReportado: document.getElementById('checkout-barulho').value,
        percepcaoLotacao: document.getElementById('checkout-lotacao').value,
        tomadasDisponiveis: document.getElementById('checkout-tomadas').checked,
        comentario: document.getElementById('checkout-comentario').value.trim(),
      },
    };

    try {
      definirBotaoCarregando(btnSubmit, true, 'Liberando vaga...');
      const resultado = await requisitarApi(`/api/reservas/${reservaId}/checkout`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      fecharModal('modal-checkout');
      exibirToast(resultado.mensagem || 'Check-out realizado e vaga liberada!', 'sucesso');
      await sincronizarTudo();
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
      exibirToast('Relato colaborativo enviado! O semáforo foi atualizado.', 'sucesso');
      await sincronizarTudo();
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btnSubmit, false);
    }
  });

  // Submissão: Cadastro de Novo Espaço Parceiro
  document.getElementById('form-novo-espaco')?.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const btnSubmit = document.getElementById('btn-submit-novo-espaco');

    const payload = {
      nome: document.getElementById('novo-espaco-nome').value.trim(),
      tipo: document.getElementById('novo-espaco-tipo').value,
      endereco: document.getElementById('novo-espaco-endereco').value.trim(),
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
      definirBotaoCarregando(btnSubmit, true, 'Cadastrando...');
      await requisitarApi('/api/espacos', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      fecharModal('modal-novo-espaco');
      document.getElementById('form-novo-espaco').reset();
      exibirToast('Novo espaço cadastrado com sucesso!', 'sucesso');
      await sincronizarTudo();
    } catch (erro) {
      exibirToast(erro.message, 'erro');
    } finally {
      definirBotaoCarregando(btnSubmit, false);
    }
  });
});
