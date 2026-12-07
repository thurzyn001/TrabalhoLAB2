/**
 * ============================================================================
 * EFEITO VISCOELÁSTICO / FLUIDO NOS CARDS - SPOTSTUDY
 * Cria uma resposta tátil suave ("nem 100% sólido nem 100% líquido") ao passar
 * o mouse: leve crescimento, inclinação 3D amortecida, micro-distorção orgânica
 * pela velocidade do cursor e reflexo cromático líquido nas bordas.
 *
 * RECONFIGURAÇÃO RÁPIDA:
 * - Altere os valores em CONFIG_PADRAO abaixo (ou as variáveis `--fluid-*` no
 *   topo de `public/css/styles.css`).
 * - Em tempo real no console do navegador:
 *     SpotFluid.reconfigurar({ escalaHover: 1.02, inclinacaoMaxGraus: 2.2 })
 *     SpotFluid.desativar() / SpotFluid.ativar()
 * ============================================================================
 */

(function inicializarCardsFluidos(globalObj) {
  const CONFIG_PADRAO = {
    ativo: true,
    seletorCards: '.card-fluido',
    seletorPaineis: '.card-fluido-painel',
    inclinacaoMaxGraus: 1.7,
    escalaHover: 1.015,
    elevacaoPx: -3,
    distorcaoMaxGraus: 0.38,
    viscosidade: 0.12,
    perspectivaPx: 960,
  };

  const config = { ...CONFIG_PADRAO };
  const estados = new WeakMap();
  const elementosEmAnimacao = new Set();
  let rafId = null;
  let cardAtual = null;
  let painelAtual = null;

  function prefereMovimentoReduzido() {
    return (
      typeof globalObj.matchMedia === 'function' &&
      globalObj.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function limitar(valor, min, max) {
    return Math.max(min, Math.min(max, valor));
  }

  function obterEstado(el, ehPainel = false) {
    let st = estados.get(el);
    if (!st) {
      st = {
        ehPainel,
        ativo: false,
        pressionado: false,
        targetX: 50,
        targetY: 50,
        curX: 50,
        curY: 50,
        prevX: 50,
        prevY: 50,
        targetSkewX: 0,
        targetSkewY: 0,
        curSkewX: 0,
        curSkewY: 0,
        curRx: 0,
        curRy: 0,
        curScale: 1,
        curLift: 0,
        curIntensidade: 0,
      };
      estados.set(el, st);
    }
    return st;
  }

  function iniciarLoop() {
    if (rafId !== null) return;
    rafId = globalObj.requestAnimationFrame(passoAnimacao);
  }

  function limparEstilosInline(el) {
    el.style.removeProperty('transform');
    el.style.removeProperty('--mx');
    el.style.removeProperty('--my');
    el.style.removeProperty('--fluid-intensity');
    el.classList.remove('is-fluid-hover');
  }

  function passoAnimacao() {
    rafId = null;
    const fator = limitar(Number(config.viscosidade) || 0.12, 0.04, 0.35);

    for (const el of Array.from(elementosEmAnimacao)) {
      if (!el.isConnected) {
        elementosEmAnimacao.delete(el);
        continue;
      }

      const st = estados.get(el);
      if (!st) {
        elementosEmAnimacao.delete(el);
        continue;
      }

      // Alvos de repouso vs hover ativo
      const alvoIntensidade = st.ativo ? 1 : 0;
      st.curX += (st.targetX - st.curX) * Math.min(1, fator * 1.45);
      st.curY += (st.targetY - st.curY) * Math.min(1, fator * 1.45);
      st.curIntensidade += (alvoIntensidade - st.curIntensidade) * fator;

      el.style.setProperty('--mx', `${st.curX.toFixed(2)}%`);
      el.style.setProperty('--my', `${st.curY.toFixed(2)}%`);
      el.style.setProperty('--fluid-intensity', st.curIntensidade.toFixed(3));

      if (!st.ehPainel) {
        // Normalização [-1, 1] a partir do centro do card
        const nx = (st.curX - 50) / 50;
        const ny = (st.curY - 50) / 50;

        const maxTilt = Number(config.inclinacaoMaxGraus) || 0;
        const alvoRx = st.ativo ? -ny * maxTilt : 0;
        const alvoRy = st.ativo ? nx * maxTilt : 0;
        const escalaBase = Number(config.escalaHover) || 1;
        const alvoScale = st.ativo
          ? st.pressionado
            ? Math.max(0.996, escalaBase - 0.012)
            : escalaBase
          : 1;
        const alvoLift = st.ativo
          ? st.pressionado
            ? (Number(config.elevacaoPx) || 0) * 0.35
            : Number(config.elevacaoPx) || 0
          : 0;

        // Relaxa a micro-distorção de cisalhamento (efeito gel/viscoelástico)
        st.targetSkewX *= 0.78;
        st.targetSkewY *= 0.78;
        const alvoSkewX = st.ativo ? st.targetSkewX : 0;
        const alvoSkewY = st.ativo ? st.targetSkewY : 0;

        st.curRx += (alvoRx - st.curRx) * fator;
        st.curRy += (alvoRy - st.curRy) * fator;
        st.curScale += (alvoScale - st.curScale) * fator;
        st.curLift += (alvoLift - st.curLift) * fator;
        st.curSkewX += (alvoSkewX - st.curSkewX) * fator;
        st.curSkewY += (alvoSkewY - st.curSkewY) * fator;

        const transformCss =
          `perspective(${Number(config.perspectivaPx) || 960}px) ` +
          `translate3d(0, ${st.curLift.toFixed(2)}px, 0) ` +
          `scale(${st.curScale.toFixed(4)}) ` +
          `rotateX(${st.curRx.toFixed(3)}deg) ` +
          `rotateY(${st.curRy.toFixed(3)}deg) ` +
          `skew(${st.curSkewX.toFixed(3)}deg, ${st.curSkewY.toFixed(3)}deg)`;

        el.style.transform = transformCss;
      }

      const emRepouso =
        !st.ativo &&
        st.curIntensidade < 0.005 &&
        Math.abs(st.curScale - 1) < 0.0005 &&
        Math.abs(st.curLift) < 0.05 &&
        Math.abs(st.curRx) < 0.01 &&
        Math.abs(st.curRy) < 0.01 &&
        Math.abs(st.curSkewX) < 0.01 &&
        Math.abs(st.curSkewY) < 0.01;

      if (emRepouso) {
        limparEstilosInline(el);
        elementosEmAnimacao.delete(el);
      }
    }

    if (elementosEmAnimacao.size > 0) {
      iniciarLoop();
    }
  }

  function atualizarAlvoPointer(el, evento, ehPainel) {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const st = obterEstado(el, ehPainel);
    const novoX = limitar(((evento.clientX - rect.left) / rect.width) * 100, 0, 100);
    const novoY = limitar(((evento.clientY - rect.top) / rect.height) * 100, 0, 100);

    if (!ehPainel && st.ativo) {
      const dx = novoX - st.prevX;
      const dy = novoY - st.prevY;
      const maxSkew = Number(config.distorcaoMaxGraus) || 0;
      st.targetSkewX = limitar(st.targetSkewX + dx * 0.03, -maxSkew, maxSkew);
      st.targetSkewY = limitar(st.targetSkewY + dy * 0.025, -maxSkew, maxSkew);
    }

    st.prevX = novoX;
    st.prevY = novoY;
    st.targetX = novoX;
    st.targetY = novoY;
    st.ativo = true;
    el.classList.add('is-fluid-hover');

    elementosEmAnimacao.add(el);
    iniciarLoop();
  }

  function liberarElemento(el) {
    if (!el) return;
    const st = estados.get(el);
    if (!st) return;
    st.ativo = false;
    st.pressionado = false;
    el.classList.remove('is-fluid-hover');
    elementosEmAnimacao.add(el);
    iniciarLoop();
  }

  function lidarPointerMove(evento) {
    if (!config.ativo || prefereMovimentoReduzido() || evento.pointerType === 'touch') {
      return;
    }

    const alvoCard = evento.target?.closest?.(config.seletorCards) || null;
    if (cardAtual && cardAtual !== alvoCard) {
      liberarElemento(cardAtual);
    }
    cardAtual = alvoCard;
    if (cardAtual) {
      atualizarAlvoPointer(cardAtual, evento, false);
    }

    const alvoPainel = evento.target?.closest?.(config.seletorPaineis) || null;
    if (painelAtual && painelAtual !== alvoPainel) {
      liberarElemento(painelAtual);
    }
    painelAtual = alvoPainel;
    if (painelAtual) {
      atualizarAlvoPointer(painelAtual, evento, true);
    }
  }

  function lidarPointerDown(evento) {
    if (!config.ativo || prefereMovimentoReduzido() || evento.pointerType === 'touch') return;
    const alvoCard = evento.target?.closest?.(config.seletorCards);
    if (!alvoCard) return;
    const st = obterEstado(alvoCard, false);
    st.pressionado = true;
    elementosEmAnimacao.add(alvoCard);
    iniciarLoop();
  }

  function lidarPointerUp() {
    if (cardAtual) {
      const st = estados.get(cardAtual);
      if (st && st.pressionado) {
        st.pressionado = false;
        elementosEmAnimacao.add(cardAtual);
        iniciarLoop();
      }
    }
  }

  function lidarSaidaJanela() {
    if (cardAtual) {
      liberarElemento(cardAtual);
      cardAtual = null;
    }
    if (painelAtual) {
      liberarElemento(painelAtual);
      painelAtual = null;
    }
  }

  function desativar() {
    config.ativo = false;
    document.documentElement.classList.add('fluid-off');
    lidarSaidaJanela();
    for (const el of Array.from(elementosEmAnimacao)) {
      limparEstilosInline(el);
    }
    elementosEmAnimacao.clear();
  }

  function ativar() {
    config.ativo = true;
    document.documentElement.classList.remove('fluid-off');
  }

  function reconfigurar(novasOpcoes = {}) {
    Object.assign(config, novasOpcoes);
    if (config.ativo === false) {
      desativar();
    } else {
      ativar();
    }
    return { ...config };
  }

  document.addEventListener('pointermove', lidarPointerMove, { passive: true });
  document.addEventListener('pointerdown', lidarPointerDown, { passive: true });
  document.addEventListener('pointerup', lidarPointerUp, { passive: true });
  document.addEventListener('pointercancel', lidarSaidaJanela, { passive: true });
  globalObj.addEventListener('blur', lidarSaidaJanela);
  document.addEventListener('mouseleave', lidarSaidaJanela);

  globalObj.SpotFluid = {
    config,
    reconfigurar,
    ativar,
    desativar,
  };
})(window);
