/**
 * ============================================================================
 * CONTORNO & CORPO FLUIDO COM ONDA PROPAGADA - SPOTSTUDY
 * Física de membrana elástica 1D com densidade constante em pixels (140 a 760 nós):
 * - O próprio fundo do card (cinza/branco/escuro) e a borda são renderizados
 *   no mesmo <path> vetorial atrás do conteúdo, acompanhando 100% a ondulação;
 * - Ao passar o mouse, o ponto exato de entrada afunda levemente (~3px) e uma
 *   onda suave se propaga a partir dali em ambas as direções até o lado oposto,
 *   levando junto a cor da borda e o leve crescimento externo (+2.0px) com a
 *   mesma sensação física em cards pequenos, médios e largos;
 * - Ao sair do card, o ponto exato de saída sofre um impulso externo simétrico
 *   (~+3px acima da borda, como uma flecha atravessando para fora) e a membrana
 *   relaxa em onda suave a partir dali até retornar ao repouso;
 * - Leve elevação (-2px inteiros) e sombra externa no contorno vetorial,
 *   sem jamais aplicar scale() ou blur sobre o texto (100% nítido).
 *
 * RECONFIGURAÇÃO RÁPIDA:
 * - Edite `CONFIG_PADRAO` abaixo ou teste ao vivo no console:
 *     SpotWave.reconfigurar({ profundidadeEntrada: 0.9, crescimentoHoverPx: 2.8 })
 *     SpotWave.desativar() / SpotWave.ativar()
 * ============================================================================
 */

(function inicializarCardWave(globalObj) {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const CONFIG_PADRAO = {
    ativo: true,
    seletorCards: '.card-fluido',
    espacamentoNoPx: 4.2,         // Densidade constante em pixels (mesma sensação em cards pequenos e grandes)
    nosMinimos: 140,              // Mínimo de pontos no perímetro
    nosMaximos: 760,              // Máximo de pontos (mantém ~4.2px/nó até em painéis largos como filtros)
    margemSvgPx: 28,              // Folga externa para crescimento + sombra externa
    profundidadeEntrada: 0.74,    // Afundamento calibrado no padrão dos 5 cards do topo (~3px)
    larguraImpactoPx: 28,         // Largura física constante do ponto de entrada e saída (em px)
    crescimentoHoverPx: 2.0,      // Leve crescimento externo uniforme em todos os cards
    framesPropagacaoFrente: 34,   // Tempo constante (~0.55s) para a onda percorrer qualquer card na entrada
    framesPropagacaoSaida: 30,    // Propagação suave da onda de saída a partir do ponto atravessado (~0.48s)
    larguraTransicaoFrentePx: 48, // Suavidade física da frente de onda (em px)
    forcaSaida: 0.9,              // Impulso externo simétrico no ponto de saída (~+3px, "flecha atravessando")
    forcaBordaMovimento: 0.2,     // Micro-ondulação sutil ao deslizar perto da borda
    distanciaBordaPx: 28,         // Faixa de proximidade da borda
    velocidadeOnda: 0.28,         // Constante c^2 da equação de onda (estável <= 0.35)
    rigidezEncaixe: 0.012,        // Força elástica de acomodação/encaixe
    amortecimento: 0.942,         // Fluidez suave
    deslocamentoMaxPx: 6.5,       // Limite físico de amplitude
    subpassosPorFrame: 2,         // Sub-integração estável
    espessuraBorda: 1.5,          // Espessura nítida do contorno
  };

  const CORES_TINT = {
    emerald: '#10b981',
    amber: '#f59e0b',
    rose: '#f43f5e',
    indigo: '#6366f1',
    padrao: '#10b981',
  };

  const config = { ...CONFIG_PADRAO };
  const estados = new WeakMap();
  const ativosLoop = new Set();
  let rafId = null;
  let cardAtual = null;
  let contadorIds = 0;
  let ultimoPointerX = null;
  let ultimoPointerY = null;

  function prefereMovimentoReduzido() {
    return (
      typeof globalObj.matchMedia === 'function' &&
      globalObj.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function limitar(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function smoothstep(edge0, edge1, x) {
    const t = limitar((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function calcularContagemNos(largura, altura, raioOriginal) {
    const w = Math.max(12, largura);
    const h = Math.max(12, altura);
    const r = limitar(raioOriginal || 14, 4, Math.min(w / 2, h / 2));
    const perimetro = 2 * Math.max(0, w - 2 * r) + 2 * Math.max(0, h - 2 * r) + 2 * Math.PI * r;
    const espacamento = Math.max(2.5, Number(config.espacamentoNoPx) || 4.2);
    const n = Math.round(perimetro / espacamento);
    return {
      n: limitar(n, Number(config.nosMinimos) || 140, Number(config.nosMaximos) || 760),
      perimetro,
    };
  }

  /**
   * Amostra `N` nós uniformemente espaçados pelo comprimento do arco
   * no retângulo arredondado exato do card (coordenadas da padding-box).
   */
  function gerarPerimetroRetangulo(largura, altura, raioOriginal, n) {
    const w = Math.max(12, largura);
    const h = Math.max(12, altura);
    const r = limitar(raioOriginal || 14, 4, Math.min(w / 2, h / 2));

    const segTopo = Math.max(0, w - 2 * r);
    const segLado = Math.max(0, h - 2 * r);
    const segArco = (Math.PI / 2) * r;
    const perimetroTotal = 2 * segTopo + 2 * segLado + 4 * segArco;

    const bx = new Float32Array(n);
    const by = new Float32Array(n);
    const nx = new Float32Array(n);
    const ny = new Float32Array(n);

    const c1 = segTopo;
    const c2 = c1 + segArco;
    const c3 = c2 + segLado;
    const c4 = c3 + segArco;
    const c5 = c4 + segTopo;
    const c6 = c5 + segArco;
    const c7 = c6 + segLado;

    for (let i = 0; i < n; i += 1) {
      const s = (i / n) * perimetroTotal;
      let x = 0;
      let y = 0;
      let ux = 0;
      let uy = 0;

      if (s < c1) {
        x = r + s;
        y = 0;
        ux = 0;
        uy = -1;
      } else if (s < c2) {
        const ang = -Math.PI / 2 + ((s - c1) / segArco) * (Math.PI / 2);
        ux = Math.cos(ang);
        uy = Math.sin(ang);
        x = w - r + ux * r;
        y = r + uy * r;
      } else if (s < c3) {
        x = w;
        y = r + (s - c2);
        ux = 1;
        uy = 0;
      } else if (s < c4) {
        const ang = ((s - c3) / segArco) * (Math.PI / 2);
        ux = Math.cos(ang);
        uy = Math.sin(ang);
        x = w - r + ux * r;
        y = h - r + uy * r;
      } else if (s < c5) {
        x = w - r - (s - c4);
        y = h;
        ux = 0;
        uy = 1;
      } else if (s < c6) {
        const ang = Math.PI / 2 + ((s - c5) / segArco) * (Math.PI / 2);
        ux = Math.cos(ang);
        uy = Math.sin(ang);
        x = r + ux * r;
        y = h - r + uy * r;
      } else if (s < c7) {
        x = 0;
        y = h - r - (s - c6);
        ux = -1;
        uy = 0;
      } else {
        const ang = Math.PI + ((s - c7) / segArco) * (Math.PI / 2);
        ux = Math.cos(ang);
        uy = Math.sin(ang);
        x = r + ux * r;
        y = r + uy * r;
      }

      // Alinha exatamente ao centro da borda de 1px do card (fora da padding-box em +0.5px na normal)
      bx[i] = x + ux * 0.5;
      by[i] = y + uy * 0.5;
      nx[i] = ux;
      ny[i] = uy;
    }

    return { bx, by, nx, ny, w: largura, h: altura, r, perimetroTotal, pxPorNo: perimetroTotal / n };
  }

  function capturarEstiloCard(card) {
    const cs = globalObj.getComputedStyle(card);
    const ehBannerGradiente = card.id === 'banner-recomendacao';
    const bg = cs.backgroundColor || '#ffffff';
    const bordaOriginal = cs.borderTopColor || 'rgba(148, 163, 184, 0.35)';
    const raio = parseFloat(cs.borderTopLeftRadius) || 14;
    return { bg, bordaOriginal, raio, ehBannerGradiente };
  }

  function calcularDistanciaMaximaBorda(px, py, w, h) {
    return (
      Math.max(
        Math.hypot(px, py),
        Math.hypot(w - px, py),
        Math.hypot(px, h - py),
        Math.hypot(w - px, h - py)
      ) + 28
    );
  }

  function criarCamadasSvg(card, estilo) {
    const pad = Number(config.margemSvgPx) || 28;
    const tint = card.getAttribute('data-fluid-tint') || 'padrao';
    const corDestaque = CORES_TINT[tint] || CORES_TINT.padrao;
    const usaCamadaTopo = card.classList.contains('card-espaco');
    const uid = ++contadorIds;
    const idMaskCor = `spot-wave-mask-${uid}`;
    const idGradMaskIn = `spot-wave-mask-in-${uid}`;
    const idGradMaskOut = `spot-wave-mask-out-${uid}`;
    const idGradBanner = `spot-wave-banner-${uid}`;

    // Camada de fundo (z-index: 0, atrás do texto) -> carrega o fundo cinza/branco + sombra externa
    const svgFundo = document.createElementNS(SVG_NS, 'svg');
    svgFundo.setAttribute('class', 'card-wave-svg card-wave-svg-back');
    svgFundo.setAttribute('aria-hidden', 'true');
    svgFundo.style.inset = `-${pad}px`;
    svgFundo.style.width = `calc(100% + ${pad * 2}px)`;
    svgFundo.style.height = `calc(100% + ${pad * 2}px)`;

    // Máscara vetorial de cor com dois círculos independentes:
    // 1) circleEntrada (branco): revela a cor a partir do ponto exato de entrada;
    // 2) circleSaida (preto): apaga a cor a partir do ponto exato de saída (acompanhando a onda de saída).
    const gradMaskIn = document.createElementNS(SVG_NS, 'radialGradient');
    gradMaskIn.setAttribute('id', idGradMaskIn);
    gradMaskIn.setAttribute('cx', '50%');
    gradMaskIn.setAttribute('cy', '50%');
    gradMaskIn.setAttribute('r', '50%');
    [
      ['0%', '#ffffff', '1'],
      ['78%', '#ffffff', '1'],
      ['100%', '#ffffff', '0'],
    ].forEach(([offset, cor, op]) => {
      const stop = document.createElementNS(SVG_NS, 'stop');
      stop.setAttribute('offset', offset);
      stop.setAttribute('stop-color', cor);
      stop.setAttribute('stop-opacity', op);
      gradMaskIn.appendChild(stop);
    });

    const gradMaskOut = document.createElementNS(SVG_NS, 'radialGradient');
    gradMaskOut.setAttribute('id', idGradMaskOut);
    gradMaskOut.setAttribute('cx', '50%');
    gradMaskOut.setAttribute('cy', '50%');
    gradMaskOut.setAttribute('r', '50%');
    [
      ['0%', '#000000', '1'],
      ['78%', '#000000', '1'],
      ['100%', '#000000', '0'],
    ].forEach(([offset, cor, op]) => {
      const stop = document.createElementNS(SVG_NS, 'stop');
      stop.setAttribute('offset', offset);
      stop.setAttribute('stop-color', cor);
      stop.setAttribute('stop-opacity', op);
      gradMaskOut.appendChild(stop);
    });

    const maskCor = document.createElementNS(SVG_NS, 'mask');
    maskCor.setAttribute('id', idMaskCor);
    maskCor.setAttribute('maskUnits', 'userSpaceOnUse');
    maskCor.setAttribute('maskContentUnits', 'userSpaceOnUse');

    const maskFundoPreto = document.createElementNS(SVG_NS, 'rect');
    maskFundoPreto.setAttribute('fill', '#000000');
    maskCor.appendChild(maskFundoPreto);

    const circleEntrada = document.createElementNS(SVG_NS, 'circle');
    circleEntrada.setAttribute('cx', '0');
    circleEntrada.setAttribute('cy', '0');
    circleEntrada.setAttribute('r', '0');
    circleEntrada.setAttribute('fill', `url(#${idGradMaskIn})`);
    circleEntrada.style.display = 'none';
    maskCor.appendChild(circleEntrada);

    const circleSaida = document.createElementNS(SVG_NS, 'circle');
    circleSaida.setAttribute('cx', '0');
    circleSaida.setAttribute('cy', '0');
    circleSaida.setAttribute('r', '0');
    circleSaida.setAttribute('fill', `url(#${idGradMaskOut})`);
    circleSaida.style.display = 'none';
    maskCor.appendChild(circleSaida);

    const defsFundo = document.createElementNS(SVG_NS, 'defs');
    if (!usaCamadaTopo) {
      defsFundo.appendChild(gradMaskIn);
      defsFundo.appendChild(gradMaskOut);
      defsFundo.appendChild(maskCor);
    }

    let fillCorpo = estilo.bg;
    if (estilo.ehBannerGradiente) {
      const escuroAtual = document.documentElement.classList.contains('dark');
      const gradBanner = document.createElementNS(SVG_NS, 'linearGradient');
      gradBanner.setAttribute('id', idGradBanner);
      gradBanner.setAttribute('x1', '0%');
      gradBanner.setAttribute('y1', '0%');
      gradBanner.setAttribute('x2', '100%');
      gradBanner.setAttribute('y2', '0%');
      const paradas = escuroAtual
        ? [
            ['0%', '#064e3b'],
            ['52%', '#0f172a'],
            ['100%', '#1e1b4b'],
          ]
        : [
            ['0%', '#ecfdf5'],
            ['52%', '#ffffff'],
            ['100%', '#eef2ff'],
          ];
      paradas.forEach(([off, cor]) => {
        const s = document.createElementNS(SVG_NS, 'stop');
        s.setAttribute('offset', off);
        s.setAttribute('stop-color', cor);
        gradBanner.appendChild(s);
      });
      defsFundo.appendChild(gradBanner);
      fillCorpo = `url(#${idGradBanner})`;
    }

    if (defsFundo.childNodes.length > 0) {
      svgFundo.appendChild(defsFundo);
    }

    const pathCorpo = document.createElementNS(SVG_NS, 'path');
    pathCorpo.setAttribute('class', 'card-wave-body');
    pathCorpo.setAttribute('fill', fillCorpo);
    if (usaCamadaTopo) {
      pathCorpo.setAttribute('stroke', 'none');
    } else {
      pathCorpo.setAttribute('stroke', estilo.bordaOriginal);
      pathCorpo.setAttribute('stroke-width', String(config.espessuraBorda));
      pathCorpo.setAttribute('stroke-linejoin', 'round');
    }
    svgFundo.appendChild(pathCorpo);

    const pathBordaCor = document.createElementNS(SVG_NS, 'path');
    pathBordaCor.setAttribute('fill', 'none');
    pathBordaCor.setAttribute('stroke', corDestaque);
    pathBordaCor.setAttribute('stroke-width', String(config.espessuraBorda));
    pathBordaCor.setAttribute('stroke-linejoin', 'round');
    pathBordaCor.setAttribute('mask', `url(#${idMaskCor})`);
    pathBordaCor.style.display = 'none';

    if (!usaCamadaTopo) {
      svgFundo.appendChild(pathBordaCor);
    }

    // Insere como primeiro filho para ficar estritamente atrás do conteúdo textual (z-index: 0)
    card.insertBefore(svgFundo, card.firstChild);

    // Para cards com imagem de capa (.card-espaco), renderiza a borda neutra + borda colorida mascarada
    // acima da foto com seu próprio <defs> local (sem dupla sobreposição de stroke)
    let svgTopo = null;
    let pathBordaTopo = null;
    if (usaCamadaTopo) {
      svgTopo = document.createElementNS(SVG_NS, 'svg');
      svgTopo.setAttribute('class', 'card-wave-svg card-wave-svg-front');
      svgTopo.setAttribute('aria-hidden', 'true');
      svgTopo.style.inset = `-${pad}px`;
      svgTopo.style.width = `calc(100% + ${pad * 2}px)`;
      svgTopo.style.height = `calc(100% + ${pad * 2}px)`;

      const defsTopo = document.createElementNS(SVG_NS, 'defs');
      defsTopo.appendChild(gradMaskIn);
      defsTopo.appendChild(gradMaskOut);
      defsTopo.appendChild(maskCor);
      svgTopo.appendChild(defsTopo);

      pathBordaTopo = document.createElementNS(SVG_NS, 'path');
      pathBordaTopo.setAttribute('fill', 'none');
      pathBordaTopo.setAttribute('stroke', estilo.bordaOriginal);
      pathBordaTopo.setAttribute('stroke-width', String(config.espessuraBorda));
      pathBordaTopo.setAttribute('stroke-linejoin', 'round');
      svgTopo.appendChild(pathBordaTopo);
      svgTopo.appendChild(pathBordaCor);
      card.appendChild(svgTopo);
    }

    return {
      svgFundo,
      svgTopo,
      maskCor,
      maskFundoPreto,
      circleEntrada,
      circleSaida,
      bordaOriginal: estilo.bordaOriginal,
      corDestaque,
      pathCorpo,
      pathBordaTopo,
      pathBordaCor,
    };
  }

  function atualizarViewBox(st, w, h) {
    const pad = Number(config.margemSvgPx) || 28;
    const vbW = w + pad * 2;
    const vbH = h + pad * 2;
    const vb = `${-pad} ${-pad} ${vbW} ${vbH}`;
    st.svgFundo.setAttribute('viewBox', vb);
    if (st.svgTopo) {
      st.svgTopo.setAttribute('viewBox', vb);
    }
    st.maskCor.setAttribute('x', String(-pad));
    st.maskCor.setAttribute('y', String(-pad));
    st.maskCor.setAttribute('width', String(vbW));
    st.maskCor.setAttribute('height', String(vbH));
    st.maskFundoPreto.setAttribute('x', String(-pad));
    st.maskFundoPreto.setAttribute('y', String(-pad));
    st.maskFundoPreto.setAttribute('width', String(vbW));
    st.maskFundoPreto.setAttribute('height', String(vbH));
  }

  function desenharPathEstado(st) {
    const d = construirPathSuave(st);
    st.pathCorpo.setAttribute('d', d);
    if (st.pathBordaTopo) {
      st.pathBordaTopo.setAttribute('d', d);
    }
    st.pathBordaCor.setAttribute('d', d);
    if (st.capaEl) {
      st.capaEl.style.clipPath = `path('${d}')`;
    }
  }

  function atualizarMascaraCor(st, esconderCor = false) {
    if (esconderCor || st.raioCorEntradaPx <= 1.5) {
      st.pathBordaCor.style.display = 'none';
      st.circleEntrada.style.display = 'none';
      st.circleSaida.style.display = 'none';
      return;
    }

    st.pathBordaCor.style.display = '';
    st.circleEntrada.style.display = '';
    st.circleEntrada.setAttribute('cx', st.entradaX.toFixed(1));
    st.circleEntrada.setAttribute('cy', st.entradaY.toFixed(1));
    st.circleEntrada.setAttribute('r', st.raioCorEntradaPx.toFixed(1));

    if (st.raioCorSaidaPx <= 1) {
      st.circleSaida.style.display = 'none';
    } else {
      st.circleSaida.style.display = '';
      st.circleSaida.setAttribute('cx', st.saidaX.toFixed(1));
      st.circleSaida.setAttribute('cy', st.saidaY.toFixed(1));
      st.circleSaida.setAttribute('r', st.raioCorSaidaPx.toFixed(1));
    }
  }

  function sincronizarGeometriaCard(card, st) {
    if (!card || !st || !card.isConnected) return false;
    const w = card.clientWidth;
    const h = card.clientHeight;
    if (w < 12 || h < 12) return false;
    if (Math.abs(w - st.w) <= 1 && Math.abs(h - st.h) <= 1) return false;

    const { n: novoN } = calcularContagemNos(w, h, st.r);
    const geom = gerarPerimetroRetangulo(w, h, st.r, novoN);
    const crescimentoAlvo = Number(config.crescimentoHoverPx) || 2.0;
    const fracEntradaAntiga =
      st.diagMaxEntradaPx > 0 ? limitar((st.raioCorEntradaPx * 0.78) / st.diagMaxEntradaPx, 0, 1) : 0;
    const fracSaidaAntiga =
      st.diagMaxSaidaPx > 0 ? limitar((st.raioCorSaidaPx * 0.78) / st.diagMaxSaidaPx, 0, 1) : 0;

    Object.assign(st, geom);

    if (novoN !== st.n) {
      const escalaIdx = novoN / Math.max(1, st.n);
      st.n = novoN;
      st.noEntrada = limitar(Math.round(st.noEntrada * escalaIdx), 0, novoN - 1);
      st.noSaida = limitar(Math.round(st.noSaida * escalaIdx), 0, novoN - 1);
      st.raioFrenteNos *= escalaIdx;
      st.raioSaidaNos *= escalaIdx;
      st.ultimoNoMovimento = st.ultimoNoMovimento >= 0
        ? limitar(Math.round(st.ultimoNoMovimento * escalaIdx), 0, novoN - 1)
        : -1;

      const valorEquilibrio = st.hoverAtivo ? crescimentoAlvo : 0;
      st.u = new Float32Array(novoN).fill(valorEquilibrio);
      st.v = new Float32Array(novoN);
      st.uAlvo = new Float32Array(novoN).fill(valorEquilibrio);
      st.uAlvoSaida = new Float32Array(novoN).fill(valorEquilibrio);
    } else if (!ativosLoop.has(card)) {
      const valorEquilibrio = st.hoverAtivo ? crescimentoAlvo : 0;
      st.u.fill(valorEquilibrio);
      st.v.fill(0);
      st.uAlvo.fill(valorEquilibrio);
    }

    st.entradaX = st.bx[st.noEntrada];
    st.entradaY = st.by[st.noEntrada];
    st.saidaX = st.bx[st.noSaida];
    st.saidaY = st.by[st.noSaida];
    st.diagMaxEntradaPx = calcularDistanciaMaximaBorda(st.entradaX, st.entradaY, w, h);
    st.diagMaxSaidaPx = calcularDistanciaMaximaBorda(st.saidaX, st.saidaY, w, h);

    if (st.hoverAtivo) {
      st.raioCorEntradaPx = Math.max(st.raioCorEntradaPx, (fracEntradaAntiga * st.diagMaxEntradaPx) / 0.78);
    } else if (fracSaidaAntiga > 0) {
      st.raioCorSaidaPx = (fracSaidaAntiga * st.diagMaxSaidaPx) / 0.78;
    }

    atualizarViewBox(st, w, h);
    atualizarMascaraCor(st, !st.hoverAtivo && fracSaidaAntiga >= 1);
    desenharPathEstado(st);
    return true;
  }

  function prepararEstado(card) {
    const w = card.clientWidth;
    const h = card.clientHeight;

    let st = estados.get(card);
    if (!st) {
      // Captura fundo e borda originais ANTES de aplicar .is-wave-active
      const estilo = capturarEstiloCard(card);
      const { n } = calcularContagemNos(w, h, estilo.raio);
      const geom = gerarPerimetroRetangulo(w, h, estilo.raio, n);
      const camadas = criarCamadasSvg(card, estilo);
      const capaEl = card.querySelector('.capa-espaco-clip');
      const diagInicial = Math.hypot(w, h) + 28;

      st = {
        ...geom,
        ...camadas,
        capaEl,
        n,
        u: new Float32Array(n),
        v: new Float32Array(n),
        uAlvo: new Float32Array(n),
        uAlvoSaida: new Float32Array(n),
        hoverAtivo: false,
        noEntrada: 0,
        entradaX: w * 0.5,
        entradaY: h * 0.5,
        noSaida: 0,
        saidaX: w * 0.5,
        saidaY: h * 0.5,
        raioFrenteNos: 0,
        raioSaidaNos: 0,
        raioCorEntradaPx: 0,
        raioCorSaidaPx: 0,
        diagMaxEntradaPx: diagInicial,
        diagMaxSaidaPx: diagInicial,
        progressoSombra: 0,
        ultimoNoMovimento: -1,
        ultimoTimestampMovimento: 0,
        resizeObserver: null,
      };

      if (typeof globalObj.ResizeObserver === 'function') {
        const ro = new globalObj.ResizeObserver(() => {
          const estadoAtual = estados.get(card);
          if (!estadoAtual) return;
          sincronizarGeometriaCard(card, estadoAtual);
        });
        ro.observe(card);
        st.resizeObserver = ro;
      }

      estados.set(card, st);
      atualizarViewBox(st, w, h);
    } else {
      sincronizarGeometriaCard(card, st);
      atualizarViewBox(st, card.clientWidth, card.clientHeight);
    }

    return st;
  }

  function encontrarNoMaisProximo(st, lx, ly) {
    let melhorIdx = 0;
    let menorDist2 = Infinity;
    for (let i = 0; i < st.n; i += 1) {
      const dx = st.bx[i] - lx;
      const dy = st.by[i] - ly;
      const d2 = dx * dx + dy * dy;
      if (d2 < menorDist2) {
        menorDist2 = d2;
        melhorIdx = i;
      }
    }
    return { indice: melhorIdx, distancia: Math.sqrt(menorDist2) };
  }

  function aplicarImpulso(st, indiceCentro, amplitude, larguraNos) {
    const n = st.n;
    const sigma = Math.max(1.8, larguraNos);
    const doisSigma2 = 2 * sigma * sigma;
    const alcance = Math.ceil(sigma * 3.4);

    for (let offset = -alcance; offset <= alcance; offset += 1) {
      const idx = (indiceCentro + offset + n) % n;
      const peso = Math.exp(-(offset * offset) / doisSigma2);
      st.v[idx] += amplitude * peso;
    }
  }

  function construirPathSuave(st) {
    const n = st.n;
    const px = new Float32Array(n);
    const py = new Float32Array(n);

    for (let i = 0; i < n; i += 1) {
      px[i] = st.bx[i] + st.nx[i] * st.u[i];
      py[i] = st.by[i] + st.ny[i] * st.u[i];
    }

    const xInicio = (px[n - 1] + px[0]) * 0.5;
    const yInicio = (py[n - 1] + py[0]) * 0.5;
    let d = `M ${xInicio.toFixed(2)} ${yInicio.toFixed(2)}`;

    for (let i = 0; i < n; i += 1) {
      const prox = (i + 1) % n;
      const mx = (px[i] + px[prox]) * 0.5;
      const my = (py[i] + py[prox]) * 0.5;
      d += ` Q ${px[i].toFixed(2)} ${py[i].toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
    }

    return `${d} Z`;
  }

  function iniciarLoop() {
    if (rafId !== null) return;
    rafId = globalObj.requestAnimationFrame(passoAnimacao);
  }

  function destruirEstado(card) {
    const st = estados.get(card);
    if (!st) return;
    st.resizeObserver?.disconnect();
    st.svgFundo?.remove();
    st.svgTopo?.remove();
    if (st.capaEl) {
      st.capaEl.style.removeProperty('clip-path');
    }
    estados.delete(card);
    ativosLoop.delete(card);
    if (cardAtual === card) {
      cardAtual = null;
    }
    card.classList.remove('is-wave-active', 'is-wave-hovered');
  }

  function passoAnimacao() {
    rafId = null;
    const c2 = limitar(Number(config.velocidadeOnda) || 0.28, 0.05, 0.35);
    const kRest = limitar(Number(config.rigidezEncaixe) || 0.012, 0.004, 0.08);
    const damp = limitar(Number(config.amortecimento) || 0.942, 0.85, 0.985);
    const maxAmp = Number(config.deslocamentoMaxPx) || 6.5;
    const subpassos = Math.max(1, Math.min(4, Number(config.subpassosPorFrame) || 2));
    const framesFrente = Math.max(12, Number(config.framesPropagacaoFrente) || 34);
    const framesSaida = Math.max(12, Number(config.framesPropagacaoSaida) || 30);
    const largFrentePx = Number(config.larguraTransicaoFrentePx) || 48;
    const crescimentoAlvo = Number(config.crescimentoHoverPx) || 2.0;

    for (const card of Array.from(ativosLoop)) {
      if (!card.isConnected) {
        destruirEstado(card);
        continue;
      }

      const st = estados.get(card);
      if (!st) {
        ativosLoop.delete(card);
        continue;
      }

      // Garante sincronia instantânea caso o card mude de altura/largura durante a animação
      sincronizarGeometriaCard(card, st);

      const n = st.n;
      const metadeN = n * 0.5;
      const velFrente = metadeN / framesFrente;
      const velFrenteSaida = metadeN / framesSaida;
      const largFrente = Math.max(8, largFrentePx / (st.pxPorNo || 4.2));
      const u = st.u;
      const v = st.v;
      const uAlvo = st.uAlvo;

      // Avança a frente de entrada ou propaga a frente de saída ("flecha atravessando")
      const frenteSaidaConcluida = !st.hoverAtivo && st.raioSaidaNos >= metadeN + largFrente;
      if (st.hoverAtivo) {
        st.raioFrenteNos = Math.min(metadeN + largFrente + 4, st.raioFrenteNos + velFrente);
        const fracCor = limitar(st.raioFrenteNos / (metadeN + largFrente), 0, 1);
        st.raioCorEntradaPx = Math.max(0, (fracCor * st.diagMaxEntradaPx) / 0.78);
        st.raioCorSaidaPx = 0;
        st.progressoSombra += (1 - st.progressoSombra) * 0.14;
      } else {
        st.raioSaidaNos = Math.min(metadeN + largFrente + 4, st.raioSaidaNos + velFrenteSaida);
        const fracSaida = limitar(st.raioSaidaNos / (metadeN + largFrente), 0, 1);
        st.raioCorSaidaPx = Math.max(0, (fracSaida * st.diagMaxSaidaPx) / 0.78);
        st.progressoSombra *= 0.88;
        if (st.progressoSombra < 0.01) st.progressoSombra = 0;
      }

      // Define o equilíbrio: cresce atrás da frente na entrada e relaxa atrás da frente na saída
      for (let i = 0; i < n; i += 1) {
        if (st.hoverAtivo) {
          let dist = Math.abs(i - st.noEntrada);
          if (dist > metadeN) dist = n - dist;
          const ativacao = smoothstep(
            st.raioFrenteNos + largFrente,
            st.raioFrenteNos - largFrente,
            dist
          );
          uAlvo[i] = ativacao * crescimentoAlvo;
        } else {
          let distSaida = Math.abs(i - st.noSaida);
          if (distSaida > metadeN) distSaida = n - distSaida;
          // Atrás da frente de saída relaxa para 0; à frente preserva somente o que já havia expandido
          const remanescente = smoothstep(
            st.raioSaidaNos - largFrente,
            st.raioSaidaNos + largFrente,
            distSaida
          );
          uAlvo[i] = remanescente * st.uAlvoSaida[i];
        }
      }

      // Equação da onda 1D amortecida (mantém ondulação fluida durante a travessia da saída)
      const dampAtual = st.hoverAtivo
        ? damp
        : frenteSaidaConcluida
          ? Math.min(damp, 0.895)
          : Math.min(damp, 0.932);
      const kAtual = st.hoverAtivo
        ? kRest
        : frenteSaidaConcluida
          ? Math.max(kRest, 0.024)
          : Math.max(kRest, 0.015);
      for (let sub = 0; sub < subpassos; sub += 1) {
        for (let i = 0; i < n; i += 1) {
          const ant = i === 0 ? n - 1 : i - 1;
          const prox = i === n - 1 ? 0 : i + 1;
          const du = u[i] - uAlvo[i];
          const laplaciano =
            (u[ant] - uAlvo[ant]) + (u[prox] - uAlvo[prox]) - 2 * du;
          const aceleracao = c2 * laplaciano - kAtual * du;
          v[i] = (v[i] + aceleracao) * dampAtual;
        }
        for (let i = 0; i < n; i += 1) {
          u[i] = limitar(u[i] + v[i], -maxAmp, maxAmp);
        }
      }

      let erroMax = 0;
      for (let i = 0; i < n; i += 1) {
        const err = Math.abs(u[i] - uAlvo[i]) + Math.abs(v[i]);
        if (err > erroMax) erroMax = err;
      }

      // Atualiza máscara de cor: expande do ponto de entrada no hover e apaga a partir do ponto de saída ao sair
      atualizarMascaraCor(st, frenteSaidaConcluida);

      // Atualiza sombra externa suave acompanhando o crescimento do card
      const escuro = document.documentElement.classList.contains('dark');
      const alphaSombra = (escuro ? 0.48 : 0.16) * st.progressoSombra;
      const ySombra = (10 * st.progressoSombra).toFixed(1);
      const blurSombra = (18 * st.progressoSombra).toFixed(1);
      st.pathCorpo.style.filter =
        st.progressoSombra > 0.02
          ? `drop-shadow(0 ${ySombra}px ${blurSombra}px rgba(${escuro ? '0, 0, 0' : '15, 23, 42'}, ${alphaSombra.toFixed(3)}))`
          : 'none';

      desenharPathEstado(st);

      const frenteConcluida = st.raioFrenteNos >= metadeN + largFrente;
      if (st.hoverAtivo && frenteConcluida && erroMax < 0.012 && st.progressoSombra > 0.98) {
        for (let i = 0; i < n; i += 1) {
          u[i] = crescimentoAlvo;
          v[i] = 0;
        }
        desenharPathEstado(st);
        ativosLoop.delete(card);
      } else if (
        !st.hoverAtivo &&
        frenteSaidaConcluida &&
        erroMax < 0.035 &&
        st.progressoSombra <= 0.01
      ) {
        destruirEstado(card);
        ativosLoop.delete(card);
      }
    }

    if (ativosLoop.size > 0) {
      iniciarLoop();
    }
  }

  function calcularPontoCruzamentoBorda(x0, y0, x1, y1, w, h) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dentroInicial = x0 >= 0 && x0 <= w && y0 >= 0 && y0 <= h;
    const foraFinal = x1 < 0 || x1 > w || y1 < 0 || y1 > h;

    if (dentroInicial && foraFinal && (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01)) {
      let menorT = Infinity;
      if (dx > 0) menorT = Math.min(menorT, (w - x0) / dx);
      if (dx < 0) menorT = Math.min(menorT, (0 - x0) / dx);
      if (dy > 0) menorT = Math.min(menorT, (h - y0) / dy);
      if (dy < 0) menorT = Math.min(menorT, (0 - y0) / dy);

      if (Number.isFinite(menorT) && menorT >= 0 && menorT <= 1) {
        return {
          x: limitar(x0 + dx * menorT, 0, w),
          y: limitar(y0 + dy * menorT, 0, h),
        };
      }
    }

    return {
      x: limitar(x1, 0, w),
      y: limitar(y1, 0, h),
    };
  }

  function entrarNoCard(card, evento) {
    const rect = card.getBoundingClientRect();
    const lx = limitar(evento.clientX - rect.left, 0, rect.width);
    const ly = limitar(evento.clientY - rect.top, 0, rect.height);

    const st = prepararEstado(card);
    st.hoverAtivo = true;
    card.classList.add('is-wave-active', 'is-wave-hovered');

    const { indice } = encontrarNoMaisProximo(st, lx, ly);
    st.noEntrada = indice;
    st.entradaX = st.bx[indice];
    st.entradaY = st.by[indice];
    st.ultimoDentroX = lx;
    st.ultimoDentroY = ly;
    st.diagMaxEntradaPx = calcularDistanciaMaximaBorda(st.entradaX, st.entradaY, st.w, st.h);
    st.raioFrenteNos = 0;
    st.raioSaidaNos = 0;
    st.raioCorEntradaPx = 0;
    st.raioCorSaidaPx = 0;

    const intensidade = Number(config.profundidadeEntrada) || 0.74;
    const larguraNos = Math.max(2.5, (Number(config.larguraImpactoPx) || 28) / (st.pxPorNo || 4.2));

    // Afunda levemente exatamente no ponto de entrada com a mesma proporção física em todos os cards
    aplicarImpulso(st, indice, -intensidade, larguraNos);

    st.ultimoNoMovimento = indice;
    st.ultimoTimestampMovimento = performance.now();

    ativosLoop.add(card);
    iniciarLoop();
  }

  function moverNoCard(card, evento) {
    const st = estados.get(card);
    if (!st || !st.hoverAtivo) return;

    const rect = card.getBoundingClientRect();
    const lx = evento.clientX - rect.left;
    const ly = evento.clientY - rect.top;
    st.ultimoDentroX = limitar(lx, 0, rect.width);
    st.ultimoDentroY = limitar(ly, 0, rect.height);

    const agora = performance.now();
    if (agora - st.ultimoTimestampMovimento < 55) return;

    const { indice, distancia } = encontrarNoMaisProximo(st, lx, ly);

    if (
      distancia <= (Number(config.distanciaBordaPx) || 28) &&
      Math.abs(indice - st.ultimoNoMovimento) >= 2
    ) {
      const fatorDist = 1 - distancia / (Number(config.distanciaBordaPx) || 28);
      const impulso = -(Number(config.forcaBordaMovimento) || 0.2) * fatorDist;
      const larguraMovNos = Math.max(2.2, 20 / (st.pxPorNo || 4.2));
      aplicarImpulso(st, indice, impulso, larguraMovNos);
      st.ultimoNoMovimento = indice;
      st.ultimoTimestampMovimento = agora;
      ativosLoop.add(card);
      iniciarLoop();
    }
  }

  function sairDoCard(card, evento) {
    const st = estados.get(card);
    if (!st) return;

    let indiceSaida = st.ultimoNoMovimento >= 0 ? st.ultimoNoMovimento : st.noEntrada;
    if (evento && typeof evento.clientX === 'number') {
      const rect = card.getBoundingClientRect();
      const rawX = evento.clientX - rect.left;
      const rawY = evento.clientY - rect.top;
      const pontoSaida =
        typeof st.ultimoDentroX === 'number' && typeof st.ultimoDentroY === 'number'
          ? calcularPontoCruzamentoBorda(
              st.ultimoDentroX,
              st.ultimoDentroY,
              rawX,
              rawY,
              rect.width,
              rect.height
            )
          : { x: limitar(rawX, 0, rect.width), y: limitar(rawY, 0, rect.height) };
      const { indice } = encontrarNoMaisProximo(st, pontoSaida.x, pontoSaida.y);
      indiceSaida = indice;
    }

    st.noSaida = indiceSaida;
    st.saidaX = st.bx[indiceSaida];
    st.saidaY = st.by[indiceSaida];
    st.diagMaxSaidaPx = calcularDistanciaMaximaBorda(st.saidaX, st.saidaY, st.w, st.h);
    st.raioSaidaNos = 0;
    st.raioCorSaidaPx = 0;
    st.uAlvoSaida.set(st.uAlvo);

    // Impulso externo no ponto exato de saída ("flecha atravessando" para fora),
    // com a mesma largura física do impacto de entrada
    const larguraSaidaNos = Math.max(2.5, (Number(config.larguraImpactoPx) || 28) / (st.pxPorNo || 4.2));
    aplicarImpulso(st, indiceSaida, Number(config.forcaSaida) || 0.9, larguraSaidaNos);

    st.hoverAtivo = false;
    card.classList.remove('is-wave-hovered');
    ativosLoop.add(card);
    iniciarLoop();
  }

  function resolverCardValido(elemento) {
    const alvoBruto = elemento?.closest?.(config.seletorCards) || null;
    if (!alvoBruto) return null;
    if (alvoBruto.closest?.('.menu-filtros-drawer:not(.is-open)')) {
      return null;
    }
    return alvoBruto;
  }

  function verificarSaidaSeDeslocou() {
    if (!cardAtual || ultimoPointerX === null || ultimoPointerY === null) return;
    if (!cardAtual.isConnected) {
      destruirEstado(cardAtual);
      return;
    }
    const sobPonteiro = document.elementFromPoint(ultimoPointerX, ultimoPointerY);
    const alvo = resolverCardValido(sobPonteiro);
    if (alvo !== cardAtual) {
      sairDoCard(cardAtual, { clientX: ultimoPointerX, clientY: ultimoPointerY });
      cardAtual = null;
    }
  }

  function lidarPointerMove(evento) {
    if (!config.ativo || prefereMovimentoReduzido() || evento.pointerType === 'touch') {
      return;
    }

    ultimoPointerX = evento.clientX;
    ultimoPointerY = evento.clientY;

    const alvo = resolverCardValido(evento.target);
    if (alvo !== cardAtual) {
      if (cardAtual) {
        sairDoCard(cardAtual, evento);
      }
      cardAtual = alvo;
      if (cardAtual) {
        entrarNoCard(cardAtual, evento);
      }
      return;
    }

    if (cardAtual) {
      moverNoCard(cardAtual, evento);
    }
  }

  function lidarSaidaGeral(evento) {
    const eventoSaida =
      evento && typeof evento.clientX === 'number'
        ? evento
        : ultimoPointerX !== null && ultimoPointerY !== null
          ? { clientX: ultimoPointerX, clientY: ultimoPointerY }
          : null;
    ultimoPointerX = null;
    ultimoPointerY = null;
    if (cardAtual) {
      sairDoCard(cardAtual, eventoSaida);
      cardAtual = null;
    }
  }

  function limparTudo() {
    cardAtual = null;
    for (const card of Array.from(ativosLoop)) {
      destruirEstado(card);
    }
    ativosLoop.clear();
    document.querySelectorAll('.card-fluido.is-wave-active').forEach((card) => {
      destruirEstado(card);
    });
  }

  function desativar() {
    config.ativo = false;
    limparTudo();
  }

  function ativar() {
    config.ativo = true;
  }

  function reconfigurar(novasOpcoes = {}) {
    Object.assign(config, novasOpcoes);
    if (config.ativo === false) {
      desativar();
    }
    return { ...config };
  }

  document.addEventListener('pointermove', lidarPointerMove, { passive: true });
  document.addEventListener('pointercancel', lidarSaidaGeral, { passive: true });
  document.addEventListener('mouseleave', lidarSaidaGeral);
  document.addEventListener('click', () => {
    globalObj.requestAnimationFrame(verificarSaidaSeDeslocou);
  }, { passive: true });
  globalObj.addEventListener('scroll', verificarSaidaSeDeslocou, { passive: true, capture: true });
  globalObj.addEventListener('blur', lidarSaidaGeral);
  globalObj.addEventListener('resize', limparTudo, { passive: true });

  function sincronizarCard(card) {
    if (!card) return;
    const st = estados.get(card);
    if (st) {
      sincronizarGeometriaCard(card, st);
    }
  }

  function limparCard(card) {
    if (!card) return;
    destruirEstado(card);
  }

  globalObj.SpotWave = {
    config,
    reconfigurar,
    limparTudo,
    limparCard,
    sincronizarCard,
    ativar,
    desativar,
  };
})(window);
