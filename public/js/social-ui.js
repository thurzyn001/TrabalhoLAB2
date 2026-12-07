/**
 * ============================================================================
 * MÓDULO SOCIAL, PERFIS, EDITOR DE MÍDIA, FEED, NOTIFICAÇÕES & MODERAÇÃO
 * SpotStudy — Etapas 1, 2 e 3 (RN09 a RN12)
 * ============================================================================
 */

(function inicializarSpotSocial(globalObj) {
  function api() {
    return globalObj.SpotApp;
  }

  const estadoSocial = {
    abaComunidadeAtual: 'feed',
    abaAdminAtual: 'verificacoes',
    espacoDetalhesAtualId: null,
    ordenacaoAvisosEspaco: 'RECENTES',
    perfilAbertoId: null,
    meusEspacosCache: [],
    adminEspacosCache: [],
    editor: {
      alvoTipo: 'USUARIO',
      alvoId: null,
      avatarUrl: null,
      avatarPosX: 50,
      avatarPosY: 50,
      avatarZoom: 100,
      bannerUrl: null,
      bannerPosX: 50,
      bannerPosY: 50,
      bannerZoom: 100,
      iniciaisPlaceholder: 'US',
    },
  };

  function exigirLoginComAviso(acaoTexto = 'realizar esta ação') {
    const app = api();
    if (app.estadoGlobal.usuario && app.estadoGlobal.token) return true;
    app.exibirToast(`Faça login para ${acaoTexto}.`, 'info');
    app.alternarAbaAuth('login');
    app.abrirModal('modal-auth');
    return false;
  }

  // ==========================================================================
  // VALIDAÇÃO CLIENT-SIDE & UPLOAD DE IMAGENS (AVATAR & BANNER)
  // ==========================================================================

  const REGRAS_MIDIA = {
    AVATAR: {
      maxBytes: 2 * 1024 * 1024,
      minW: 120,
      minH: 120,
      rotuloMax: '2 MB',
      rotuloMin: '120 × 120 px',
    },
    BANNER: {
      maxBytes: 4 * 1024 * 1024,
      minW: 480,
      minH: 140,
      rotuloMax: '4 MB',
      rotuloMin: '480 × 140 px',
    },
  };

  function lerArquivoComoDataUrl(arquivo) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
      reader.readAsDataURL(arquivo);
    });
  }

  function medirDimensoesImagem(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ largura: img.naturalWidth, altura: img.naturalHeight });
      img.onerror = () => reject(new Error('Arquivo de imagem corrompido ou não suportado.'));
      img.src = dataUrl;
    });
  }

  async function processarUploadMidia(arquivo, tipo) {
    const app = api();
    const regra = REGRAS_MIDIA[tipo];
    if (!arquivo || !regra) return null;

    const tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp'];
    if (!tiposPermitidos.includes(arquivo.type)) {
      throw new Error('Formato inválido. Use apenas imagens JPG, PNG ou WebP.');
    }

    if (arquivo.size > regra.maxBytes) {
      throw new Error(
        `A imagem excede o limite de ${regra.rotuloMax} para ${tipo === 'AVATAR' ? 'foto de perfil' : 'banner'}.`
      );
    }

    const dataUrl = await lerArquivoComoDataUrl(arquivo);
    const { largura, altura } = await medirDimensoesImagem(dataUrl);

    if (largura < regra.minW || altura < regra.minH) {
      throw new Error(
        `Resolução muito pequena (${largura}×${altura} px). Mínimo recomendado: ${regra.rotuloMin}.`
      );
    }

    const res = await app.requisitarApi('/api/uploads/imagem', {
      method: 'POST',
      body: JSON.stringify({ tipo, imagemBase64: dataUrl }),
    });

    return res.url;
  }

  function atualizarPreviewEditorMidia() {
    const app = api();
    const ed = estadoSocial.editor;

    // Preview Banner
    const bannerImg = document.getElementById('preview-banner-img');
    const bannerPlaceholder = document.getElementById('preview-banner-placeholder-label');
    const bx = document.getElementById('editor-banner-x');
    const by = document.getElementById('editor-banner-y');
    const bz = document.getElementById('editor-banner-zoom');

    if (bx) bx.value = String(ed.bannerPosX);
    if (by) by.value = String(ed.bannerPosY);
    if (bz) bz.value = String(ed.bannerZoom);

    const valBx = document.getElementById('val-banner-x');
    const valBy = document.getElementById('val-banner-y');
    const valBz = document.getElementById('val-banner-zoom');
    if (valBx) valBx.textContent = `${ed.bannerPosX}%`;
    if (valBy) valBy.textContent = `${ed.bannerPosY}%`;
    if (valBz) valBz.textContent = `${ed.bannerZoom}%`;

    if (bannerImg && bannerPlaceholder) {
      if (ed.bannerUrl) {
        bannerImg.src = ed.bannerUrl;
        bannerImg.setAttribute(
          'style',
          app.estiloMidiaEnquadrada(ed.bannerPosX, ed.bannerPosY, ed.bannerZoom)
        );
        bannerImg.classList.remove('hidden');
        bannerPlaceholder.classList.add('hidden');
      } else {
        bannerImg.removeAttribute('src');
        bannerImg.classList.add('hidden');
        bannerPlaceholder.classList.remove('hidden');
      }
    }

    // Preview Avatar
    const avatarImg = document.getElementById('preview-avatar-img');
    const avatarIniciais = document.getElementById('preview-avatar-iniciais');
    const ax = document.getElementById('editor-avatar-x');
    const ay = document.getElementById('editor-avatar-y');
    const az = document.getElementById('editor-avatar-zoom');

    if (ax) ax.value = String(ed.avatarPosX);
    if (ay) ay.value = String(ed.avatarPosY);
    if (az) az.value = String(ed.avatarZoom);

    const valAx = document.getElementById('val-avatar-x');
    const valAy = document.getElementById('val-avatar-y');
    const valAz = document.getElementById('val-avatar-zoom');
    if (valAx) valAx.textContent = `${ed.avatarPosX}%`;
    if (valAy) valAy.textContent = `${ed.avatarPosY}%`;
    if (valAz) valAz.textContent = `${ed.avatarZoom}%`;

    if (avatarIniciais) {
      avatarIniciais.textContent = ed.iniciaisPlaceholder;
    }

    if (avatarImg && avatarIniciais) {
      if (ed.avatarUrl) {
        avatarImg.src = ed.avatarUrl;
        avatarImg.setAttribute(
          'style',
          app.estiloMidiaEnquadrada(ed.avatarPosX, ed.avatarPosY, ed.avatarZoom)
        );
        avatarImg.classList.remove('hidden');
        avatarIniciais.classList.add('hidden');
      } else {
        avatarImg.removeAttribute('src');
        avatarImg.classList.add('hidden');
        avatarIniciais.classList.remove('hidden');
      }
    }
  }

  function configurarArrasteEnquadramento(stageId, prefixoCampo) {
    const stage = document.getElementById(stageId);
    if (!stage || stage.dataset.dragConfigurado === 'true') return;
    stage.dataset.dragConfigurado = 'true';

    let arrastando = false;
    let inicioX = 0;
    let inicioY = 0;
    let basePosX = 50;
    let basePosY = 50;

    stage.addEventListener('pointerdown', (e) => {
      const urlAtual = estadoSocial.editor[`${prefixoCampo}Url`];
      if (!urlAtual) return;
      arrastando = true;
      inicioX = e.clientX;
      inicioY = e.clientY;
      basePosX = estadoSocial.editor[`${prefixoCampo}PosX`];
      basePosY = estadoSocial.editor[`${prefixoCampo}PosY`];
      stage.setPointerCapture?.(e.pointerId);
    });

    stage.addEventListener('pointermove', (e) => {
      if (!arrastando) return;
      const rect = stage.getBoundingClientRect();
      const dxPct = ((e.clientX - inicioX) / Math.max(60, rect.width)) * 100;
      const dyPct = ((e.clientY - inicioY) / Math.max(60, rect.height)) * 100;
      estadoSocial.editor[`${prefixoCampo}PosX`] = Math.max(
        0,
        Math.min(100, Math.round(basePosX - dxPct))
      );
      estadoSocial.editor[`${prefixoCampo}PosY`] = Math.max(
        0,
        Math.min(100, Math.round(basePosY - dyPct))
      );
      atualizarPreviewEditorMidia();
    });

    const encerrar = () => {
      arrastando = false;
    };
    stage.addEventListener('pointerup', encerrar);
    stage.addEventListener('pointercancel', encerrar);
  }

  async function abrirEditorPerfilUsuario() {
    if (!exigirLoginComAviso('editar o seu perfil')) return;
    const app = api();

    try {
      const dados = await app.requisitarApi('/api/perfis/meu');
      const p = dados.perfil;

      estadoSocial.editor = {
        alvoTipo: 'USUARIO',
        alvoId: p.id,
        avatarUrl: p.avatarUrl || null,
        avatarPosX: p.avatarPosX ?? 50,
        avatarPosY: p.avatarPosY ?? 50,
        avatarZoom: p.avatarZoom ?? 100,
        bannerUrl: p.bannerUrl || null,
        bannerPosX: p.bannerPosX ?? 50,
        bannerPosY: p.bannerPosY ?? 50,
        bannerZoom: p.bannerZoom ?? 100,
        iniciaisPlaceholder: app.obterIniciais(p.nome),
      };

      document.getElementById('editor-alvo-tipo').value = 'USUARIO';
      document.getElementById('editor-alvo-id').value = String(p.id);
      document.getElementById('subtitulo-editor-midia-tag').textContent = 'Meu Perfil';
      document.getElementById('titulo-modal-editar-perfil').textContent = 'Editar Perfil & Aparência';
      document.getElementById('campos-editor-usuario')?.classList.remove('hidden');
      document.getElementById('campos-editor-espaco')?.classList.add('hidden');

      document.getElementById('editor-perfil-nome').required = true;
      document.getElementById('editor-perfil-username').required = true;
      document.getElementById('editor-perfil-nome').value = p.nome || '';
      document.getElementById('editor-perfil-username').value = p.username || '';
      document.getElementById('editor-perfil-bio').value = p.bio || '';
      document.getElementById('editor-perfil-tags').value = (p.tagsEstudo || []).join(', ');
      document.getElementById('editor-perfil-presenca').value = p.visibilidadePresenca || 'NINGUEM';

      const contBio = document.getElementById('contador-bio-perfil');
      if (contBio) contBio.textContent = `${(p.bio || '').length}/240`;

      atualizarPreviewEditorMidia();
      app.abrirModal('modal-editar-perfil');
    } catch (erro) {
      app.exibirToast(erro.message, 'erro');
    }
  }

  async function abrirEditorAparenciaEspaco(espacoId) {
    const app = api();
    if (!app.ehAdminLogado()) {
      app.exibirToast('Apenas administradores podem editar a aparência de estabelecimentos.', 'erro');
      return;
    }

    try {
      const esp = await app.requisitarApi(`/api/espacos/${espacoId}`);
      estadoSocial.editor = {
        alvoTipo: 'ESPACO',
        alvoId: esp.id,
        avatarUrl: esp.avatarUrl || null,
        avatarPosX: esp.avatarPosX ?? 50,
        avatarPosY: esp.avatarPosY ?? 50,
        avatarZoom: esp.avatarZoom ?? 100,
        bannerUrl: esp.bannerUrl || null,
        bannerPosX: esp.bannerPosX ?? 50,
        bannerPosY: esp.bannerPosY ?? 50,
        bannerZoom: esp.bannerZoom ?? 100,
        iniciaisPlaceholder: app.obterIniciais(esp.nome),
      };

      document.getElementById('editor-alvo-tipo').value = 'ESPACO';
      document.getElementById('editor-alvo-id').value = String(esp.id);
      document.getElementById('subtitulo-editor-midia-tag').textContent = 'Perfil do Estabelecimento (ADMIN)';
      document.getElementById('titulo-modal-editar-perfil').textContent = `Aparência de ${esp.nome}`;
      document.getElementById('campos-editor-usuario')?.classList.add('hidden');
      document.getElementById('campos-editor-espaco')?.classList.remove('hidden');

      document.getElementById('editor-perfil-nome').required = false;
      document.getElementById('editor-perfil-username').required = false;
      document.getElementById('editor-espaco-regras').value = esp.regrasLocal || '';

      atualizarPreviewEditorMidia();
      app.abrirModal('modal-editar-perfil');
    } catch (erro) {
      app.exibirToast(erro.message, 'erro');
    }
  }

  // ==========================================================================
  // INTERAÇÕES SOCIAIS (CURTIR, SEGUIR, AMIZADES, REAÇÕES EM AVISOS)
  // ==========================================================================

  const acoesEspacoEmAndamento = new Set();

  async function alternarCurtidaEspaco(espacoId) {
    if (!exigirLoginComAviso('curtir estabelecimentos')) return;
    const app = api();
    const idNum = Number(espacoId);
    const chave = `curtir:${idNum}`;
    if (acoesEspacoEmAndamento.has(chave)) return;
    acoesEspacoEmAndamento.add(chave);

    try {
      const res = await app.requisitarApi(`/api/espacos/${idNum}/curtir`, { method: 'POST' });
      const espLocal = (app.estadoGlobal.espacos || []).find((e) => Number(e.id) === idNum);
      if (espLocal) {
        espLocal.social = {
          ...(espLocal.social || {}),
          euCurti: Boolean(res.curtiu),
          totalCurtidas: Number(res.totalCurtidas ?? 0),
        };
        app.renderizarListaEspacosNaTela?.();
      }
      app.exibirToast(res.mensagem, res.curtiu ? 'sucesso' : 'info');
      await app.sincronizarTudo(true);
      if (estadoSocial.espacoDetalhesAtualId === idNum) {
        const modal = document.getElementById('modal-detalhes');
        if (modal && !modal.classList.contains('hidden')) {
          await abrirPerfilEstabelecimento(idNum);
        }
      }
    } catch (erro) {
      app.exibirToast(erro.message, 'erro');
    } finally {
      acoesEspacoEmAndamento.delete(chave);
    }
  }

  async function alternarSeguirEspaco(espacoId) {
    if (!exigirLoginComAviso('seguir estabelecimentos')) return;
    const app = api();
    const idNum = Number(espacoId);
    const chave = `seguir:${idNum}`;
    if (acoesEspacoEmAndamento.has(chave)) return;
    acoesEspacoEmAndamento.add(chave);

    try {
      const res = await app.requisitarApi(`/api/espacos/${idNum}/seguir`, { method: 'POST' });
      const espLocal = (app.estadoGlobal.espacos || []).find((e) => Number(e.id) === idNum);
      if (espLocal) {
        espLocal.social = {
          ...(espLocal.social || {}),
          euSigo: Boolean(res.seguindo),
          totalSeguidores: Number(res.totalSeguidores ?? 0),
        };
        app.renderizarListaEspacosNaTela?.();
      }
      app.exibirToast(res.mensagem, res.seguindo ? 'sucesso' : 'info');
      await app.sincronizarTudo(true);
      if (estadoSocial.espacoDetalhesAtualId === idNum) {
        const modal = document.getElementById('modal-detalhes');
        if (modal && !modal.classList.contains('hidden')) {
          await abrirPerfilEstabelecimento(idNum);
        }
      }
    } catch (erro) {
      app.exibirToast(erro.message, 'erro');
    } finally {
      acoesEspacoEmAndamento.delete(chave);
    }
  }

  async function reagirAvaliacao(avaliacaoId, tipo) {
    if (!exigirLoginComAviso('curtir ou marcar avisos')) return;
    const app = api();
    try {
      const res = await app.requisitarApi(`/api/avaliacoes/${avaliacaoId}/reacao`, {
        method: 'PUT',
        body: JSON.stringify({ tipo }),
      });
      app.exibirToast(res.mensagem, 'info');
      await app.sincronizarTudo(true);

      const modalDet = document.getElementById('modal-detalhes');
      if (modalDet && !modalDet.classList.contains('hidden') && estadoSocial.espacoDetalhesAtualId) {
        await abrirPerfilEstabelecimento(estadoSocial.espacoDetalhesAtualId);
      }
      const modalPerf = document.getElementById('modal-perfil-usuario');
      if (modalPerf && !modalPerf.classList.contains('hidden') && estadoSocial.perfilAbertoId) {
        await abrirPerfilUsuario(estadoSocial.perfilAbertoId);
      }
      const modalCom = document.getElementById('modal-comunidade');
      if (modalCom && !modalCom.classList.contains('hidden') && estadoSocial.abaComunidadeAtual === 'feed') {
        await renderizarAbaComunidade('feed');
      }
    } catch (erro) {
      app.exibirToast(erro.message, 'erro');
    }
  }

  async function excluirAvaliacaoConfirmada(avaliacaoId) {
    if (!exigirLoginComAviso('excluir avisos')) return;
    const app = api();
    const ok = await app.solicitarConfirmacaoModal({
      titulo: 'Excluir Aviso Colaborativo',
      mensagem: 'Deseja remover este aviso permanentemente?',
      textoBotao: 'Excluir Aviso',
    });
    if (!ok) return;

    try {
      const res = await app.requisitarApi(`/api/avaliacoes/${avaliacaoId}`, { method: 'DELETE' });
      app.exibirToast(res.mensagem, 'info');
      await app.sincronizarTudo(true);
      if (estadoSocial.espacoDetalhesAtualId) {
        await abrirPerfilEstabelecimento(estadoSocial.espacoDetalhesAtualId);
      }
    } catch (erro) {
      app.exibirToast(erro.message, 'erro');
    }
  }

  // ==========================================================================
  // PERFIL DE PESSOA (MODAL COMPLETO)
  // ==========================================================================

  async function abrirPerfilUsuario(identificador) {
    const app = api();
    const corpo = document.getElementById('corpo-perfil-usuario');
    const titulo = document.getElementById('titulo-modal-perfil');
    if (corpo) {
      corpo.innerHTML = `<div class="py-12 text-center text-xs text-slate-500">Carregando perfil...</div>`;
    }
    app.abrirModal('modal-perfil-usuario');

    try {
      const dados = await app.requisitarApi(`/api/perfis/${encodeURIComponent(identificador)}`);
      const p = dados.perfil;
      const c = dados.contadores;
      const rel = dados.relacaoComigo || {};
      estadoSocial.perfilAbertoId = p.id;

      if (titulo) {
        titulo.innerHTML = `${app.icone('user', 'w-4 h-4 text-emerald-600')} <span>${app.escaparHtml(p.nome)} (@${app.escaparHtml(p.username)})</span>`;
      }

      const bannerHtml = p.bannerUrl
        ? `<img src="${app.escaparHtml(p.bannerUrl)}" alt="Banner de ${app.escaparHtml(p.nome)}" class="w-full h-full object-cover" style="${app.estiloMidiaEnquadrada(p.bannerPosX, p.bannerPosY, p.bannerZoom)}" />`
        : `<div class="w-full h-full perfil-banner-placeholder"></div>`;

      const presencaHtml = dados.presencaAtual
        ? `
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold">
            ${app.indicadorSemaforo('VERDE', 'w-2 h-2')}
            <span>Estudando agora em ${app.escaparHtml(dados.presencaAtual.espacoNome)}</span>
          </div>
        `
        : '';

      const badgesHtml =
        (dados.badges || []).length > 0
          ? `<div class="flex flex-wrap gap-1.5">${dados.badges
              .map(
                (b) => `
              <span title="${app.escaparHtml(b.descricao)}" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-${b.cor}-50 text-${b.cor}-800 border border-${b.cor}-200 text-[11px] font-bold">
                ${app.icone(b.icone, 'w-3.5 h-3.5')}
                <span>${app.escaparHtml(b.titulo)}</span>
              </span>
            `
              )
              .join('')}</div>`
          : `<p class="text-[11px] text-slate-400">Participe de reservas, avisos e conexões para desbloquear selos automáticos.</p>`;

      let botoesAcaoHtml = '';
      if (rel.ehProprio) {
        botoesAcaoHtml = `
          <button type="button" data-perfil-acao="editar-meu-perfil" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs transition">
            ${app.icone('edit', 'w-3.5 h-3.5')}
            <span>Editar Perfil &amp; Fotos</span>
          </button>
        `;
      } else {
        let btnAmigo = `
          <button type="button" data-perfil-acao="solicitar-amizade" data-usuario-id="${p.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition">
            ${app.icone('userPlus', 'w-3.5 h-3.5')}
            <span>Adicionar Amigo</span>
          </button>
        `;

        if (rel.amizade) {
          if (rel.amizade.status === 'ACEITA') {
            btnAmigo = `
              <button type="button" data-perfil-acao="remover-amizade" data-amizade-id="${rel.amizade.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-rose-50 text-emerald-800 hover:text-rose-700 border border-emerald-300 hover:border-rose-300 text-xs font-bold transition">
                ${app.icone('userCheck', 'w-3.5 h-3.5')}
                <span>Amigos</span>
              </button>
            `;
          } else if (rel.amizade.status === 'PENDENTE') {
            btnAmigo = rel.amizade.souSolicitante
              ? `<button type="button" data-perfil-acao="remover-amizade" data-amizade-id="${rel.amizade.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold transition">
                   ${app.icone('clock', 'w-3.5 h-3.5')}
                   <span>Pedido Enviado (Cancelar)</span>
                 </button>`
              : `<button type="button" data-perfil-acao="aceitar-amizade" data-amizade-id="${rel.amizade.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition">
                   ${app.icone('check', 'w-3.5 h-3.5')}
                   <span>Aceitar Amizade</span>
                 </button>`;
          }
        }

        botoesAcaoHtml = `
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" data-perfil-acao="curtir-perfil" data-usuario-id="${p.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
              rel.euCurti
                ? 'bg-rose-500 border-rose-500 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:border-rose-300'
            }">
              ${app.icone(rel.euCurti ? 'heartFilled' : 'heart', 'w-3.5 h-3.5')}
              <span>${rel.euCurti ? 'Curtido' : 'Curtir'} (${c.totalCurtidas})</span>
            </button>
            <button type="button" data-perfil-acao="seguir-perfil" data-usuario-id="${p.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
              rel.euSigo
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-300'
            }">
              ${app.icone(rel.euSigo ? 'check' : 'plus', 'w-3.5 h-3.5')}
              <span>${rel.euSigo ? 'Seguindo' : 'Seguir'}</span>
            </button>
            ${btnAmigo}
          </div>
        `;
      }

      const tagsHtml = (p.tagsEstudo || []).length
        ? `<div class="flex flex-wrap gap-1.5">${p.tagsEstudo
            .map(
              (t) =>
                `<span class="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">#${app.escaparHtml(t)}</span>`
            )
            .join('')}</div>`
        : '';

      const avisosHtml = (dados.avisosRecentes || []).length
        ? dados.avisosRecentes
            .map(
              (av) => `
              <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <button type="button" data-perfil-acao="abrir-espaco" data-espaco-id="${av.espacoId}" class="font-bold text-indigo-700 hover:underline">
                    ${app.escaparHtml(av.espaco?.nome || `Espaço #${av.espacoId}`)}
                  </button>
                  <span class="text-[11px] text-slate-400">${app.formatarDataCompleta(av.criadoEm)}</span>
                </div>
                <p class="text-slate-600 italic">"${app.escaparHtml(av.comentario || `Reportou ${av.nivelBarulhoReportado.toLowerCase()} / ${av.percepcaoLotacao.toLowerCase()}.`)}"</p>
                <div class="flex items-center justify-between pt-1">
                  <span class="text-[11px] text-slate-500">Ruído: ${app.escaparHtml(av.nivelBarulhoReportado)} • Lotação: ${app.escaparHtml(av.percepcaoLotacao)}</span>
                  <div class="flex items-center gap-1.5">
                    <button type="button" data-perfil-acao="reagir-aviso" data-avaliacao-id="${av.id}" data-reacao-tipo="LIKE" class="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold ${
                      av.minhaReacao === 'LIKE' ? 'bg-emerald-100 border-emerald-400 text-emerald-800' : 'bg-white border-slate-200 text-slate-600'
                    }">${app.icone('thumbsUp', 'w-3 h-3')} <span>${av.totalLikes}</span></button>
                    <button type="button" data-perfil-acao="reagir-aviso" data-avaliacao-id="${av.id}" data-reacao-tipo="DISLIKE" class="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold ${
                      av.minhaReacao === 'DISLIKE' ? 'bg-rose-100 border-rose-400 text-rose-800' : 'bg-white border-slate-200 text-slate-600'
                    }">${app.icone('thumbsDown', 'w-3 h-3')} <span>${av.totalDislikes}</span></button>
                  </div>
                </div>
              </div>
            `
            )
            .join('')
        : `<p class="text-xs text-slate-400">Nenhum aviso colaborativo publicado ainda.</p>`;

      const espacosSegHtml = (dados.espacosSeguidos || []).length
        ? `<div class="flex flex-wrap gap-2">${dados.espacosSeguidos
            .map(
              (esp) => `
              <button type="button" data-perfil-acao="abrir-espaco" data-espaco-id="${esp.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 text-xs font-semibold text-slate-700 transition">
                ${app.icone('building', 'w-3.5 h-3.5 text-emerald-600')}
                <span>${app.escaparHtml(esp.nome)}</span>
              </button>
            `
            )
            .join('')}</div>`
        : `<p class="text-xs text-slate-400">Ainda não segue nenhum estabelecimento.</p>`;

      if (corpo) {
        corpo.innerHTML = `
          <div>
            <!-- Banner -->
            <div class="relative h-36 sm:h-44 w-full overflow-hidden bg-slate-900">
              ${bannerHtml}
            </div>

            <!-- Cabeçalho sobreposto com Avatar + Ações -->
            <div class="px-6 pb-6">
              <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3 -mt-10 relative z-10">
                <div class="ring-4 ring-white rounded-full w-fit bg-white">
                  ${app.renderizarAvatarHtml(p, 'w-20 h-20 text-2xl')}
                </div>
                <div class="pt-1 sm:pb-1">${botoesAcaoHtml}</div>
              </div>

              <div class="mt-3 space-y-2.5">
                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <h4 class="text-lg font-extrabold text-slate-900">${app.escaparHtml(p.nome)}</h4>
                    <span class="text-xs font-semibold text-slate-500">@${app.escaparHtml(p.username)}</span>
                    ${
                      p.papel === 'ADMIN'
                        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-indigo-100 text-indigo-800">${app.icone('shield', 'w-3 h-3')} ADMIN</span>`
                        : ''
                    }
                  </div>
                  ${p.email ? `<p class="text-[11px] text-slate-500 mt-0.5">${app.escaparHtml(p.email)}</p>` : ''}
                </div>

                ${presencaHtml}

                <p class="text-xs text-slate-600 leading-relaxed">
                  ${app.escaparHtml(p.bio || 'Sem descrição cadastrada ainda.')}
                </p>

                ${tagsHtml}

                <!-- Contadores Sociais -->
                <div class="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2">
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <strong class="block text-base font-extrabold text-slate-900">${c.totalCurtidas}</strong>
                    <span class="text-[10px] font-semibold uppercase text-slate-500">Curtidas</span>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <strong class="block text-base font-extrabold text-slate-900">${c.totalSeguidores}</strong>
                    <span class="text-[10px] font-semibold uppercase text-slate-500">Seguidores</span>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <strong class="block text-base font-extrabold text-slate-900">${c.totalSeguindo}</strong>
                    <span class="text-[10px] font-semibold uppercase text-slate-500">Seguindo</span>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <strong class="block text-base font-extrabold text-slate-900">${c.totalAmigos}</strong>
                    <span class="text-[10px] font-semibold uppercase text-slate-500">Amigos</span>
                  </div>
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <strong class="block text-base font-extrabold text-emerald-600">${c.horasEstudadas}h</strong>
                    <span class="text-[10px] font-semibold uppercase text-slate-500">Foco</span>
                  </div>
                </div>

                <!-- Selos Automáticos (Etapa 3) -->
                <div class="pt-3 border-t border-slate-100 space-y-2">
                  <h5 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Conquistas &amp; Selos</h5>
                  ${badgesHtml}
                </div>

                <!-- Estabelecimentos Seguidos -->
                <div class="pt-3 border-t border-slate-100 space-y-2">
                  <h5 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Estabelecimentos Seguidos (${c.espacosSeguidos})</h5>
                  ${espacosSegHtml}
                </div>

                <!-- Avisos Publicados -->
                <div class="pt-3 border-t border-slate-100 space-y-2">
                  <h5 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Avisos Colaborativos Publicados (${c.totalAvisos})</h5>
                  <div class="space-y-2">${avisosHtml}</div>
                </div>
              </div>
            </div>
          </div>
        `;
      }
    } catch (erro) {
      if (corpo) {
        corpo.innerHTML = `<div class="p-6 text-xs text-rose-700 bg-rose-50 m-4 rounded-xl">${app.escaparHtml(erro.message)}</div>`;
      }
    }
  }

  // ==========================================================================
  // PERFIL COMPLETO DE ESTABELECIMENTO (MODAL DETALHES EVOLUÍDO)
  // ==========================================================================

  async function abrirPerfilEstabelecimento(espacoId) {
    const app = api();
    estadoSocial.espacoDetalhesAtualId = Number(espacoId);
    const corpoEl = document.getElementById('detalhes-corpo');
    const nomeEl = document.getElementById('detalhes-nome');
    const enderecoEl = document.getElementById('detalhes-endereco');
    const tipoBadgeEl = document.getElementById('detalhes-tipo-badge');

    if (corpoEl) {
      corpoEl.innerHTML = `<div class="py-8 text-center text-xs text-slate-500">Carregando perfil completo do estabelecimento...</div>`;
    }
    app.abrirModal('modal-detalhes');

    try {
      const espaco = await app.requisitarApi(`/api/espacos/${espacoId}`);
      const tipoInfo = app.formatarRotuloTipo(espaco.tipo);
      const capaPadrao = app.imagemCategoriaEspaco(espaco.tipo);
      const bannerSrc = espaco.bannerUrl || capaPadrao.src;
      const bannerStyle = espaco.bannerUrl
        ? app.estiloMidiaEnquadrada(espaco.bannerPosX, espaco.bannerPosY, espaco.bannerZoom)
        : '';
      const social = espaco.social || {
        totalCurtidas: 0,
        totalSeguidores: 0,
        euCurti: false,
        euSigo: false,
        amigosEstudandoAgora: [],
      };
      const ehAdmin = app.ehAdminLogado();
      const podeGerenciar = Boolean(espaco.podeGerenciar) || ehAdmin;
      const ehFavorito = (app.estadoGlobal.favoritosIds || []).includes(Number(espaco.id));
      const ehCurtido = Boolean(app.estadoGlobal.usuario && social.euCurti);
      const ehSeguido = Boolean(app.estadoGlobal.usuario && social.euSigo);

      if (tipoBadgeEl) {
        tipoBadgeEl.innerHTML = `${tipoInfo.iconeHtml} <span>${app.escaparHtml(tipoInfo.texto)}</span>`;
      }
      if (nomeEl) nomeEl.textContent = espaco.nome;
      if (enderecoEl) {
        enderecoEl.textContent = `${espaco.endereco} • Funcionamento: ${espaco.horarioFuncionamento}`;
      }

      const comunicados = espaco.comunicados || [];
      const comunicadosHtml = comunicados.length
        ? comunicados
            .map(
              (c) => `
              <div class="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs space-y-1">
                <div class="flex items-start justify-between gap-2">
                  <strong class="inline-flex items-center gap-1.5 text-indigo-900">
                    ${app.icone('pin', 'w-3.5 h-3.5 text-indigo-600')}
                    <span>${app.escaparHtml(c.titulo)}</span>
                  </strong>
                  ${
                    podeGerenciar
                      ? `<button type="button" data-detalhes-acao="excluir-comunicado" data-comunicado-id="${c.id}" class="text-rose-600 hover:underline text-[11px] font-bold">Excluir</button>`
                      : ''
                  }
                </div>
                <p class="text-slate-700 leading-relaxed">${app.escaparHtml(c.conteudo)}</p>
                <p class="text-[10px] text-slate-500">Publicado em ${app.formatarDataCompleta(c.criadoEm)}</p>
              </div>
            `
            )
            .join('')
        : `<p class="text-xs text-slate-400">Nenhum comunicado oficial publicado.</p>`;

      const formComunicadoAdminHtml = podeGerenciar
        ? `
          <form id="form-novo-comunicado" data-espaco-id="${espaco.id}" class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">Publicar Comunicado Oficial (Notifica Seguidores)</p>
            <input type="text" id="comunicado-titulo" required maxlength="100" placeholder="Título do comunicado (ex.: Novas tomadas instaladas)" class="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-indigo-500" />
            <textarea id="comunicado-conteudo" rows="2" required maxlength="500" placeholder="Mensagem oficial para quem acompanha este local..." class="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 outline-none focus:ring-2 focus:ring-indigo-500"></textarea>
            <div class="flex justify-end">
              <button type="submit" class="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition">Publicar Comunicado</button>
            </div>
          </form>
        `
        : '';

      const avaliacoes = [...(espaco.avaliacoesRecentes || [])];
      if (estadoSocial.ordenacaoAvisosEspaco === 'UTEIS') {
        avaliacoes.sort((a, b) => (b.saldoLikes || 0) - (a.saldoLikes || 0));
      }

      const meuId = app.estadoGlobal.usuario?.id ? Number(app.estadoGlobal.usuario.id) : null;
      const avaliacoesHtml = avaliacoes.length
        ? avaliacoes
            .map((av) => {
              const podeExcluir = ehAdmin || (meuId && av.usuarioId && Number(av.usuarioId) === meuId);
              const contestado = (av.totalDislikes || 0) >= 3 && (av.totalDislikes || 0) > (av.totalLikes || 0);
              const autorEl = av.usuarioId
                ? `<button type="button" data-detalhes-acao="abrir-perfil" data-usuario-id="${av.usuarioId}" class="inline-flex items-center gap-2 font-bold text-slate-800 hover:text-indigo-600 transition">
                     ${app.renderizarAvatarHtml(av.autorPerfil || { nome: av.autor }, 'w-6 h-6 text-[10px]')}
                     <span class="underline decoration-dotted underline-offset-2">${app.escaparHtml(av.autor)}</span>
                   </button>`
                : `<strong class="inline-flex items-center gap-1.5 text-slate-800">${app.icone('messageSquare', 'w-3.5 h-3.5 text-slate-500')} <span>${app.escaparHtml(av.autor)}</span></strong>`;

              return `
                <div class="p-3.5 rounded-xl bg-slate-50 border ${contestado ? 'border-amber-300' : 'border-slate-200'} space-y-2 text-xs">
                  <div class="flex items-center justify-between gap-2">
                    ${autorEl}
                    <div class="flex items-center gap-2">
                      ${contestado ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">Contestado</span>` : ''}
                      <span class="text-[11px] text-slate-400">às ${app.formatarDataHora(av.criadoEm)}</span>
                    </div>
                  </div>
                  <div class="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span class="px-2 py-0.5 rounded bg-white border border-slate-200">Ruído: ${app.escaparHtml(av.nivelBarulhoReportado)}</span>
                    <span class="px-2 py-0.5 rounded bg-white border border-slate-200">Lotação: ${app.escaparHtml(av.percepcaoLotacao)}</span>
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200">${app.icone(av.tomadasDisponiveis ? 'plug' : 'ban', 'w-3 h-3')} <span>${av.tomadasDisponiveis ? 'Tomadas livres' : 'Sem tomadas'}</span></span>
                  </div>
                  ${av.comentario ? `<p class="text-slate-600 italic">"${app.escaparHtml(av.comentario)}"</p>` : ''}
                  <div class="flex items-center justify-between pt-1 border-t border-slate-200/70">
                    <div class="flex items-center gap-1.5">
                      <button type="button" data-detalhes-acao="reagir-aviso" data-avaliacao-id="${av.id}" data-reacao-tipo="LIKE" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                        av.minhaReacao === 'LIKE' ? 'bg-emerald-100 border-emerald-400 text-emerald-800' : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300'
                      }">${app.icone('thumbsUp', 'w-3.5 h-3.5')} <span>Útil (${av.totalLikes || 0})</span></button>
                      <button type="button" data-detalhes-acao="reagir-aviso" data-avaliacao-id="${av.id}" data-reacao-tipo="DISLIKE" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                        av.minhaReacao === 'DISLIKE' ? 'bg-rose-100 border-rose-400 text-rose-800' : 'bg-white border-slate-200 text-slate-600 hover:border-rose-300'
                      }">${app.icone('thumbsDown', 'w-3.5 h-3.5')} <span>(${av.totalDislikes || 0})</span></button>
                    </div>
                    ${
                      podeExcluir
                        ? `<button type="button" data-detalhes-acao="excluir-aviso" data-avaliacao-id="${av.id}" class="text-[11px] font-semibold text-rose-600 hover:underline">Excluir aviso</button>`
                        : ''
                    }
                  </div>
                </div>
              `;
            })
            .join('')
        : `<p class="text-xs text-slate-400">Ainda não há relatos colaborativos para este espaço.</p>`;

      const reservasLista = espaco.reservasAtivas || [];
      const reservasHtml = reservasLista.length
        ? reservasLista
            .map(
              (r) => `
              <li class="flex items-center justify-between gap-2 py-2 px-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <span class="inline-flex items-center gap-1.5">
                  ${app.icone('chair', 'w-3.5 h-3.5 text-slate-500')}
                  <span><strong>${app.escaparHtml(r.identificadorAssento)}</strong>${r.nomeUsuario ? ` — ${app.escaparHtml(r.nomeUsuario)}${r.emailUsuario ? ` (${app.escaparHtml(r.emailUsuario)})` : ''}` : ' — Assento ocupado'}</span>
                </span>
                <span class="inline-flex items-center gap-1.5 font-semibold text-slate-600 shrink-0">${r.status === 'EM_ANDAMENTO' ? `${app.indicadorSemaforo('VERDE', 'w-2 h-2')} Em uso` : `${app.icone('clock', 'w-3 h-3')} Reservado`}</span>
              </li>
            `
            )
            .join('')
        : `<p class="text-xs text-slate-400">Nenhuma bancada reservada neste instante.</p>`;

      if (corpoEl) {
        corpoEl.innerHTML = `
          <div class="relative rounded-2xl overflow-hidden border border-slate-200 h-44 w-full bg-slate-900">
            <img src="${app.escaparHtml(bannerSrc)}" alt="${app.escaparHtml(espaco.nome)}" class="w-full h-full object-cover" ${bannerStyle ? `style="${bannerStyle}"` : ''} />
            <div class="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent"></div>
            <div class="absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <div class="ring-2 ring-white/80 rounded-full bg-slate-900">
                  ${app.renderizarAvatarHtml(espaco, 'w-12 h-12 text-sm')}
                </div>
                <div class="text-white">
                  <p class="text-xs font-extrabold">${app.escaparHtml(espaco.nome)}</p>
                  <p class="text-[11px] text-slate-200">${social.totalCurtidas} curtida(s) • ${social.totalSeguidores} seguidor(es)</p>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" data-detalhes-acao="curtir-espaco" data-espaco-id="${espaco.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm transition ${
                  ehCurtido ? 'btn-capa-curtido' : 'btn-capa-neutro'
                }">${app.icone(ehCurtido ? 'heartFilled' : 'heart', 'w-3.5 h-3.5')} <span>${ehCurtido ? 'Curtido' : 'Curtir'} (${Number(social.totalCurtidas || 0)})</span></button>
                <button type="button" data-detalhes-acao="seguir-espaco" data-espaco-id="${espaco.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm transition ${
                  ehSeguido ? 'btn-capa-seguindo' : 'btn-capa-neutro'
                }">${app.icone(ehSeguido ? 'check' : 'plus', 'w-3.5 h-3.5')} <span>${ehSeguido ? 'Seguindo' : 'Seguir'} (${Number(social.totalSeguidores || 0)})</span></button>
                <button type="button" data-detalhes-acao="favoritar-espaco" data-espaco-id="${espaco.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-sm transition ${
                  ehFavorito ? 'btn-capa-favorito' : 'btn-capa-neutro'
                }">${app.icone(ehFavorito ? 'starFilled' : 'star', 'w-3.5 h-3.5')} <span>${ehFavorito ? 'Favorito' : 'Favoritar'}</span></button>
                ${
                  podeGerenciar
                    ? `<button type="button" data-detalhes-acao="editar-aparencia-espaco" data-espaco-id="${espaco.id}" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition">${app.icone('image', 'w-3.5 h-3.5')} <span>Aparência</span></button>`
                    : ''
                }
              </div>
            </div>
          </div>

          ${
            espaco.statusModeracao && espaco.statusModeracao !== 'ATIVO'
              ? `
                <div class="rounded-xl p-3 border text-xs ${
                  espaco.statusModeracao === 'PENDENTE_VERIFICACAO'
                    ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }">
                  <p class="font-extrabold">${
                    espaco.statusModeracao === 'PENDENTE_VERIFICACAO'
                      ? 'Estabelecimento aguardando verificação administrativa'
                      : espaco.statusModeracao === 'BANIDO'
                        ? 'Estabelecimento banido por quebra de regras'
                        : `Estabelecimento suspenso temporariamente${espaco.suspensoAte ? ` até ${app.formatarDataCompleta(espaco.suspensoAte)}` : ''}`
                  }</p>
                  ${espaco.motivoPunicao ? `<p class="mt-0.5">${app.escaparHtml(espaco.motivoPunicao)}</p>` : ''}
                </div>
              `
              : ''
          }

          <div class="space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-600">
            <p class="leading-relaxed">${app.escaparHtml(espaco.descricao || 'Espaço parceiro monitorado em tempo real.')}</p>
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-200/80 text-[11px]">
              ${
                espaco.emailContato
                  ? `<span class="inline-flex items-center gap-1 font-semibold text-slate-700">${app.icone('messageSquare', 'w-3.5 h-3.5 text-indigo-500')} Contato: <strong>${app.escaparHtml(espaco.emailContato)}</strong></span>`
                  : ''
              }
              ${
                espaco.dono
                  ? `<button type="button" data-detalhes-acao="abrir-perfil" data-usuario-id="${espaco.dono.id}" class="inline-flex items-center gap-1 font-semibold text-amber-800 hover:underline">${app.icone('building', 'w-3.5 h-3.5 text-amber-600')} Responsável: <strong>${app.escaparHtml(espaco.dono.nome)}</strong> (@${app.escaparHtml(espaco.dono.username)})</button>`
                  : ''
              }
            </div>
            ${
              espaco.regrasLocal
                ? `<p class="pt-2 border-t border-slate-200/80 text-[11px]"><strong class="text-slate-800">Regras do local:</strong> ${app.escaparHtml(espaco.regrasLocal)}</p>`
                : ''
            }
            ${
              ehAdmin
                ? `
                  <div class="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-slate-200/80">
                    ${
                      (espaco.statusModeracao || 'ATIVO') === 'ATIVO'
                        ? `
                          <button type="button" data-detalhes-acao="moderar-espaco-suspender" data-espaco-json="${app.escaparHtml(JSON.stringify({ id: espaco.id, nome: espaco.nome, emailContato: espaco.emailContato || espaco.endereco }))}" class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px] transition">Suspender Local</button>
                          <button type="button" data-detalhes-acao="moderar-espaco-banir" data-espaco-json="${app.escaparHtml(JSON.stringify({ id: espaco.id, nome: espaco.nome, emailContato: espaco.emailContato || espaco.endereco }))}" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-[11px] transition">Banir Local</button>
                        `
                        : `<button type="button" data-detalhes-acao="moderar-espaco-reativar" data-espaco-id="${espaco.id}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition">Reativar Local</button>`
                    }
                  </div>
                `
                : ''
            }
          </div>

          <div class="space-y-2">
            <h4 class="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
              ${app.icone('pin', 'w-3.5 h-3.5 text-indigo-600')}
              <span>Comunicados Oficiais (${comunicados.length})</span>
            </h4>
            ${formComunicadoAdminHtml}
            <div class="space-y-2">${comunicadosHtml}</div>
          </div>

          <div>
            <h4 class="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
              ${app.icone('chair', 'w-3.5 h-3.5')}
              <span>Posições Ocupadas Agora (${reservasLista.length}/${espaco.capacidadeTotal})</span>
            </h4>
            <ul class="space-y-1.5">${reservasHtml}</ul>
          </div>

          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h4 class="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                ${app.icone('radio', 'w-3.5 h-3.5')}
                <span>Avisos da Comunidade (${avaliacoes.length})</span>
              </h4>
              <div class="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                <button type="button" data-detalhes-acao="ordenar-avisos" data-ordem="RECENTES" class="px-2.5 py-1 rounded-md transition ${estadoSocial.ordenacaoAvisosEspaco === 'RECENTES' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}">Mais recentes</button>
                <button type="button" data-detalhes-acao="ordenar-avisos" data-ordem="UTEIS" class="px-2.5 py-1 rounded-md transition ${estadoSocial.ordenacaoAvisosEspaco === 'UTEIS' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'}">Mais úteis</button>
              </div>
            </div>
            <div class="space-y-2">${avaliacoesHtml}</div>
          </div>
        `;
      }
    } catch (erro) {
      if (corpoEl) {
        corpoEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">${app.escaparHtml(erro.message)}</div>`;
      }
    }
  }

  // ==========================================================================
  // COMUNIDADE & FEED DA REDE (ETAPAS 2 & 3)
  // ==========================================================================

  function atualizarEstiloAbasComunidade(aba) {
    estadoSocial.abaComunidadeAtual = aba;
    document.querySelectorAll('[data-aba-comunidade]').forEach((btn) => {
      const ativa = btn.getAttribute('data-aba-comunidade') === aba;
      btn.className = ativa
        ? 'px-4 py-2.5 text-xs font-extrabold border-b-2 border-emerald-600 text-emerald-700 transition'
        : 'px-4 py-2.5 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition';
    });
  }

  async function renderizarAbaComunidade(aba = 'feed', termoBusca = '') {
    const app = api();
    atualizarEstiloAbasComunidade(aba);
    const corpo = document.getElementById('corpo-comunidade');
    if (!corpo) return;

    corpo.innerHTML = `<div class="py-10 text-center text-xs text-slate-500">Carregando...</div>`;

    try {
      if (aba === 'feed') {
        if (!app.estadoGlobal.token) {
          corpo.innerHTML = `
            <div class="py-10 text-center space-y-3 bg-slate-50 rounded-2xl border border-dashed border-slate-200 p-6">
              <p class="text-sm font-bold text-slate-800">Entre para ver o Feed da sua rede</p>
              <p class="text-xs text-slate-500 max-w-md mx-auto">Acompanhe comunicados dos estabelecimentos que você segue, relatos de amigos e quem está estudando agora.</p>
              <button type="button" data-com-acao="abrir-login" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition">Entrar / Criar Conta</button>
            </div>
          `;
          return;
        }

        const feed = await app.requisitarApi('/api/feed');
        const amigosAgora = feed.amigosEstudandoAgora || [];
        const faixaAmigos = amigosAgora.length
          ? `
            <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
              <p class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">Amigos Estudando Agora (${amigosAgora.length})</p>
              <div class="flex flex-wrap gap-2">
                ${amigosAgora
                  .map(
                    (a) => `
                  <button type="button" data-com-acao="abrir-perfil" data-usuario-id="${a.usuario.id}" class="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-xs hover:border-emerald-400 transition">
                    ${app.renderizarAvatarHtml(a.usuario, 'w-6 h-6 text-[10px]')}
                    <span class="font-bold text-slate-800">${app.escaparHtml(a.usuario.nome)}</span>
                    <span class="text-[11px] text-emerald-700">em ${app.escaparHtml(a.espaco.nome)}</span>
                  </button>
                `
                  )
                  .join('')}
              </div>
            </div>
          `
          : '';

        const itensHtml = (feed.itens || []).length
          ? feed.itens
              .map((item) => {
                if (item.tipoItem === 'COMUNICADO') {
                  const c = item.comunicado;
                  return `
                    <div class="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5 text-xs">
                      <div class="flex items-center justify-between gap-2">
                        <button type="button" data-com-acao="abrir-espaco" data-espaco-id="${c.espacoId}" class="inline-flex items-center gap-1.5 font-extrabold text-indigo-800 hover:underline">
                          ${app.icone('pin', 'w-3.5 h-3.5')}
                          <span>${app.escaparHtml(c.espaco?.nome || 'Estabelecimento')} • Comunicado Oficial</span>
                        </button>
                        <span class="text-[11px] text-slate-500">${app.formatarDataCompleta(c.criadoEm)}</span>
                      </div>
                      <p class="font-bold text-slate-900">${app.escaparHtml(c.titulo)}</p>
                      <p class="text-slate-700">${app.escaparHtml(c.conteudo)}</p>
                    </div>
                  `;
                }
                const av = item.aviso;
                return `
                  <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        ${
                          av.usuarioId
                            ? `<button type="button" data-com-acao="abrir-perfil" data-usuario-id="${av.usuarioId}" class="inline-flex items-center gap-2 font-bold text-slate-800 hover:text-indigo-600">
                                 ${app.renderizarAvatarHtml(av.autorPerfil || { nome: av.autor }, 'w-7 h-7 text-[10px]')}
                                 <span>${app.escaparHtml(av.autor)}</span>
                               </button>`
                            : `<strong class="text-slate-800">${app.escaparHtml(av.autor)}</strong>`
                        }
                        <span class="text-slate-400">em</span>
                        <button type="button" data-com-acao="abrir-espaco" data-espaco-id="${av.espacoId}" class="font-bold text-emerald-700 hover:underline">${app.escaparHtml(av.espaco?.nome || '')}</button>
                      </div>
                      <span class="text-[11px] text-slate-400">${app.formatarDataHora(av.criadoEm)}</span>
                    </div>
                    <p class="text-slate-600 italic">"${app.escaparHtml(av.comentario || `Reportou ${av.nivelBarulhoReportado.toLowerCase()} e lotação ${av.percepcaoLotacao.toLowerCase()}.`)}"</p>
                    <div class="flex items-center gap-1.5 pt-1">
                      <button type="button" data-com-acao="reagir-aviso" data-avaliacao-id="${av.id}" data-reacao-tipo="LIKE" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                        av.minhaReacao === 'LIKE' ? 'bg-emerald-100 border-emerald-400 text-emerald-800' : 'bg-white border-slate-200 text-slate-600'
                      }">${app.icone('thumbsUp', 'w-3 h-3')} <span>${av.totalLikes}</span></button>
                      <button type="button" data-com-acao="reagir-aviso" data-avaliacao-id="${av.id}" data-reacao-tipo="DISLIKE" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                        av.minhaReacao === 'DISLIKE' ? 'bg-rose-100 border-rose-400 text-rose-800' : 'bg-white border-slate-200 text-slate-600'
                      }">${app.icone('thumbsDown', 'w-3 h-3')} <span>${av.totalDislikes}</span></button>
                    </div>
                  </div>
                `;
              })
              .join('')
          : `<p class="text-xs text-slate-400 text-center py-6">Siga estabelecimentos ou adicione amigos para ver atualizações aqui.</p>`;

        corpo.innerHTML = `${faixaAmigos}<div class="space-y-3">${itensHtml}</div>`;
        return;
      }

      if (aba === 'explorar') {
        const qs = termoBusca ? `?busca=${encodeURIComponent(termoBusca)}` : '';
        const perfis = await app.requisitarApi(`/api/perfis${qs}`);
        corpo.innerHTML = `
          <div class="flex gap-2">
            <input type="text" id="busca-perfis-comunidade" value="${app.escaparHtml(termoBusca)}" placeholder="Buscar pessoa por nome, @username ou tag..." class="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-300 outline-none focus:ring-2 focus:ring-emerald-500" />
            <button type="button" id="btn-buscar-perfis" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition">Buscar</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            ${
              perfis.length
                ? perfis
                    .map(
                      (u) => `
                    <div class="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3 text-xs">
                      <div class="flex items-start gap-3">
                        ${app.renderizarAvatarHtml(u, 'w-11 h-11 text-sm')}
                        <div class="min-w-0 flex-1">
                          <button type="button" data-com-acao="abrir-perfil" data-usuario-id="${u.id}" class="font-extrabold text-slate-900 hover:text-indigo-600 truncate block text-left">${app.escaparHtml(u.nome)}</button>
                          <p class="text-[11px] text-slate-500">@${app.escaparHtml(u.username)}</p>
                          <p class="text-[11px] text-slate-600 line-clamp-2 mt-1">${app.escaparHtml(u.bio || 'Membro da comunidade SpotStudy.')}</p>
                        </div>
                      </div>
                      <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                        <span class="text-[11px] text-slate-500">${Number(u.totalSeguidores || 0)} seg. • ${Number(u.totalCurtidas || 0)} curtida(s)</span>
                        <button type="button" data-com-acao="abrir-perfil" data-usuario-id="${u.id}" class="px-3 py-1 rounded-lg bg-white border border-slate-300 hover:border-emerald-400 font-bold text-[11px] text-slate-700 transition">Ver Perfil</button>
                      </div>
                    </div>
                  `
                    )
                    .join('')
                : `<p class="col-span-full text-center text-xs text-slate-400 py-6">Nenhum perfil encontrado.</p>`
            }
          </div>
        `;
        return;
      }

      if (aba === 'amigos') {
        if (!app.estadoGlobal.token) {
          corpo.innerHTML = `
            <div class="py-10 text-center space-y-3 bg-slate-50 rounded-2xl border border-dashed border-slate-200 p-6">
              <p class="text-sm font-bold text-slate-800">Entre para gerenciar seus amigos</p>
              <button type="button" data-com-acao="abrir-login" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition">Entrar / Criar Conta</button>
            </div>
          `;
          return;
        }

        const dados = await app.requisitarApi('/api/amizades');
        const recebidasHtml = dados.pendentesRecebidas.length
          ? dados.pendentesRecebidas
              .map(
                (p) => `
              <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button type="button" data-com-acao="abrir-perfil" data-usuario-id="${p.usuario.id}" class="inline-flex items-center gap-2 font-bold text-slate-900">
                  ${app.renderizarAvatarHtml(p.usuario, 'w-8 h-8 text-xs')}
                  <span>${app.escaparHtml(p.usuario.nome)} <span class="text-slate-500 font-normal">(@${app.escaparHtml(p.usuario.username)})</span></span>
                </button>
                <div class="flex items-center gap-1.5">
                  <button type="button" data-com-acao="responder-amizade" data-amizade-id="${p.amizadeId}" data-decisao="ACEITAR" class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px]">Aceitar</button>
                  <button type="button" data-com-acao="responder-amizade" data-amizade-id="${p.amizadeId}" data-decisao="RECUSAR" class="px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-rose-50 hover:text-rose-700 font-bold text-[11px]">Recusar</button>
                </div>
              </div>
            `
              )
              .join('')
          : `<p class="text-xs text-slate-400">Nenhuma solicitação recebida pendente.</p>`;

        const amigosHtml = dados.amigos.length
          ? dados.amigos
              .map(
                (a) => `
              <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button type="button" data-com-acao="abrir-perfil" data-usuario-id="${a.usuario.id}" class="inline-flex items-center gap-2 font-bold text-slate-900 hover:text-indigo-600">
                  ${app.renderizarAvatarHtml(a.usuario, 'w-8 h-8 text-xs')}
                  <span>${app.escaparHtml(a.usuario.nome)} <span class="text-slate-500 font-normal">(@${app.escaparHtml(a.usuario.username)})</span></span>
                </button>
                <button type="button" data-com-acao="remover-amizade" data-amizade-id="${a.amizadeId}" class="text-[11px] font-semibold text-rose-600 hover:underline">Desfazer</button>
              </div>
            `
              )
              .join('')
          : `<p class="text-xs text-slate-400">Você ainda não adicionou amigos. Explore a comunidade para se conectar!</p>`;

        const enviadasHtml = dados.pendentesEnviadas.length
          ? dados.pendentesEnviadas
              .map(
                (e) => `
              <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                <span>${app.escaparHtml(e.usuario.nome)} (@${app.escaparHtml(e.usuario.username)})</span>
                <button type="button" data-com-acao="remover-amizade" data-amizade-id="${e.amizadeId}" class="text-[11px] font-semibold text-slate-500 hover:text-rose-600">Cancelar</button>
              </div>
            `
              )
              .join('')
          : `<p class="text-xs text-slate-400">Nenhum pedido enviado aguardando resposta.</p>`;

        corpo.innerHTML = `
          <div class="space-y-2">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-amber-700">Pedidos Recebidos (${dados.pendentesRecebidas.length})</h4>
            <div class="space-y-2">${recebidasHtml}</div>
          </div>
          <div class="space-y-2 pt-3 border-t border-slate-100">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-emerald-700">Meus Amigos (${dados.amigos.length})</h4>
            <div class="space-y-2">${amigosHtml}</div>
          </div>
          <div class="space-y-2 pt-3 border-t border-slate-100">
            <h4 class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Pedidos Enviados (${dados.pendentesEnviadas.length})</h4>
            <div class="space-y-2">${enviadasHtml}</div>
          </div>
        `;
      }
    } catch (erro) {
      corpo.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">${app.escaparHtml(erro.message)}</div>`;
    }
  }

  async function abrirModalComunidade(aba = 'feed') {
    const app = api();
    app.abrirModal('modal-comunidade');
    await renderizarAbaComunidade(aba);
  }

  // ==========================================================================
  // CENTRAL DE NOTIFICAÇÕES (ETAPA 3)
  // ==========================================================================

  async function atualizarBadgeNotificacoes() {
    const app = api();
    const badge = document.getElementById('badge-notificacoes-nao-lidas');
    if (!badge || !app.estadoGlobal.token) {
      badge?.classList.add('hidden');
      return;
    }
    try {
      const dados = await app.requisitarApi('/api/notificacoes');
      const total = Number(dados.naoLidas || 0);
      badge.textContent = total > 99 ? '99+' : String(total);
      badge.classList.toggle('hidden', total === 0);
    } catch (_erro) {
      // ignora silenciosamente se offline
    }
  }

  async function abrirModalNotificacoes() {
    if (!exigirLoginComAviso('ver suas notificações')) return;
    const app = api();
    const listaEl = document.getElementById('lista-notificacoes');
    if (listaEl) {
      listaEl.innerHTML = `<div class="py-8 text-center text-xs text-slate-500">Carregando notificações...</div>`;
    }
    app.abrirModal('modal-notificacoes');

    try {
      const dados = await app.requisitarApi('/api/notificacoes');
      const notifs = dados.notificacoes || [];

      if (listaEl) {
        listaEl.innerHTML = notifs.length
          ? notifs
              .map(
                (n) => `
                <button
                  type="button"
                  data-notif-id="${n.id}"
                  data-notif-ref-tipo="${app.escaparHtml(n.referenciaTipo || '')}"
                  data-notif-ref-id="${n.referenciaId || ''}"
                  class="w-full text-left p-3.5 rounded-xl border transition space-y-1 text-xs ${
                    n.lida
                      ? 'bg-slate-50 border-slate-200 text-slate-600'
                      : 'bg-indigo-50/70 border-indigo-200 text-slate-900'
                  }"
                >
                  <div class="flex items-center justify-between gap-2">
                    <strong class="inline-flex items-center gap-1.5">
                      ${!n.lida ? `<span class="w-2 h-2 rounded-full bg-indigo-500 shrink-0"></span>` : ''}
                      <span>${app.escaparHtml(n.titulo)}</span>
                    </strong>
                    <span class="text-[10px] text-slate-400 shrink-0">${app.formatarDataCompleta(n.criadoEm)}</span>
                  </div>
                  <p class="leading-relaxed">${app.escaparHtml(n.mensagem)}</p>
                </button>
              `
              )
              .join('')
          : `<div class="py-10 text-center text-xs text-slate-400">Nenhuma notificação por enquanto.</div>`;
      }
      await atualizarBadgeNotificacoes();
    } catch (erro) {
      if (listaEl) {
        listaEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">${app.escaparHtml(erro.message)}</div>`;
      }
    }
  }

  // ==========================================================================
  // MODERAÇÃO ADMINISTRATIVA (CONTAS, ESTABELECIMENTOS & VERIFICAÇÕES - RN09/RN13)
  // ==========================================================================

  async function atualizarBadgeVerificacoesAdmin() {
    const app = api();
    const badgeMenu = document.getElementById('badge-menu-verificacoes');
    const badgeTab = document.getElementById('badge-admin-verif-tab');
    if (!app.ehAdminLogado()) {
      badgeMenu?.classList.add('hidden');
      badgeTab?.classList.add('hidden');
      return;
    }
    try {
      const res = await app.requisitarApi('/api/admin/verificacoes');
      const pendentes = Number(res?.resumo?.pendentes || 0);
      [badgeMenu, badgeTab].forEach((el) => {
        if (!el) return;
        if (pendentes > 0) {
          el.textContent = pendentes > 99 ? '99+' : String(pendentes);
          el.classList.remove('hidden');
        } else {
          el.classList.add('hidden');
        }
      });
    } catch (_erro) {
      // Silencioso
    }
  }

  function renderizarHistoricoModeracaoHtml(registros = []) {
    const app = api();
    return registros.length
      ? `<p class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Histórico (${registros.length})</p>` +
        registros
          .map(
            (r) => `
          <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] space-y-0.5">
            <div class="flex justify-between font-bold">
              <span>${app.escaparHtml(r.acao)}</span>
              <span class="text-slate-400 font-normal">${app.formatarDataCompleta(r.criadoEm)}</span>
            </div>
            <p class="text-slate-600">${app.escaparHtml(r.motivo)}</p>
          </div>
        `
          )
          .join('')
      : `<p class="text-[11px] text-slate-400">Nenhum registro disciplinar anterior.</p>`;
  }

  async function abrirModalModeracaoUsuario(usuario, acaoTipo) {
    const app = api();
    document.getElementById('mod-alvo-entidade').value = 'USUARIO';
    document.getElementById('mod-usuario-id').value = String(usuario.id);
    document.getElementById('mod-acao-tipo').value = acaoTipo;
    document.getElementById('mod-motivo').value = '';

    const ehBan = acaoTipo === 'BANIR';
    document.getElementById('titulo-modal-moderacao').textContent = ehBan
      ? `Banir Conta Permanentemente — ${usuario.nome}`
      : `Suspender Conta Temporariamente — ${usuario.nome}`;
    document.getElementById('subtitulo-modal-moderacao').textContent = `${usuario.email} (@${usuario.username})`;
    document.getElementById('mod-campo-duracao')?.classList.toggle('hidden', ehBan);

    const btn = document.getElementById('btn-submit-moderacao');
    if (btn) {
      btn.textContent = ehBan ? 'Confirmar Banimento' : 'Aplicar Suspensão';
    }

    const histEl = document.getElementById('mod-historico-lista');
    if (histEl) {
      histEl.innerHTML = `<p class="text-[11px] text-slate-400">Carregando histórico de moderação...</p>`;
    }

    app.abrirModal('modal-moderacao-usuario');

    try {
      const dados = await app.requisitarApi(`/api/admin/usuarios/${usuario.id}/moderacao`);
      if (histEl) histEl.innerHTML = renderizarHistoricoModeracaoHtml(dados.registros || []);
    } catch (_erro) {
      if (histEl) histEl.innerHTML = '';
    }
  }

  async function abrirModalModeracaoEspaco(espaco, acaoTipo) {
    const app = api();
    document.getElementById('mod-alvo-entidade').value = 'ESPACO';
    document.getElementById('mod-usuario-id').value = String(espaco.id);
    document.getElementById('mod-acao-tipo').value = acaoTipo;
    document.getElementById('mod-motivo').value = '';

    const ehBan = acaoTipo === 'BANIR';
    document.getElementById('titulo-modal-moderacao').textContent = ehBan
      ? `Banir Estabelecimento — ${espaco.nome}`
      : `Suspender Estabelecimento — ${espaco.nome}`;
    document.getElementById('subtitulo-modal-moderacao').textContent =
      espaco.emailContato || espaco.endereco || `Estabelecimento #${espaco.id}`;
    document.getElementById('mod-campo-duracao')?.classList.toggle('hidden', ehBan);

    const btn = document.getElementById('btn-submit-moderacao');
    if (btn) {
      btn.textContent = ehBan ? 'Banir Estabelecimento' : 'Suspender Estabelecimento';
    }

    const histEl = document.getElementById('mod-historico-lista');
    if (histEl) {
      histEl.innerHTML = `<p class="text-[11px] text-slate-400">Carregando histórico disciplinar do local...</p>`;
    }

    app.abrirModal('modal-moderacao-usuario');

    try {
      const dados = await app.requisitarApi(`/api/admin/espacos/${espaco.id}/moderacao`);
      if (histEl) histEl.innerHTML = renderizarHistoricoModeracaoHtml(dados.registros || []);
    } catch (_erro) {
      if (histEl) histEl.innerHTML = '';
    }
  }

  function abrirModalRejeitarVerificacao(dono) {
    const app = api();
    document.getElementById('mod-alvo-entidade').value = 'REJEITAR_VERIFICACAO';
    document.getElementById('mod-usuario-id').value = String(dono.id);
    document.getElementById('mod-acao-tipo').value = 'REJEITAR';
    document.getElementById('mod-motivo').value = '';
    document.getElementById('titulo-modal-moderacao').textContent = `Recusar Verificação — ${dono.nome}`;
    document.getElementById('subtitulo-modal-moderacao').textContent = `${dono.email} • Contato: ${dono.emailContato || dono.email}`;
    document.getElementById('mod-campo-duracao')?.classList.add('hidden');
    const btn = document.getElementById('btn-submit-moderacao');
    if (btn) btn.textContent = 'Confirmar Recusa';
    const histEl = document.getElementById('mod-historico-lista');
    if (histEl) histEl.innerHTML = '';
    app.abrirModal('modal-moderacao-usuario');
  }

  function atualizarEstiloAbasAdmin(aba) {
    estadoSocial.abaAdminAtual = aba;
    document.querySelectorAll('[data-aba-admin]').forEach((btn) => {
      const ativa = btn.getAttribute('data-aba-admin') === aba;
      btn.className = ativa
        ? 'px-3.5 py-2.5 text-xs font-extrabold border-b-2 border-indigo-600 text-indigo-700 inline-flex items-center gap-1.5 transition'
        : 'px-3.5 py-2.5 text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-slate-800 inline-flex items-center gap-1.5 transition';
    });
  }

  async function renderizarAbaAdmin(aba = 'verificacoes') {
    const app = api();
    atualizarEstiloAbasAdmin(aba);
    const listaEl = document.getElementById('lista-usuarios-admin');
    const subtituloEl = document.getElementById('subtitulo-modal-usuarios');
    if (listaEl) {
      listaEl.innerHTML = `<div class="py-8 text-center text-xs text-slate-500">Carregando painel administrativo...</div>`;
    }

    try {
      if (aba === 'verificacoes') {
        const res = await app.requisitarApi('/api/admin/verificacoes');
        const verifs = res.verificacoes || [];
        const resumo = res.resumo || { pendentes: 0, aprovados: 0, rejeitados: 0 };
        if (subtituloEl) {
          subtituloEl.textContent = `${resumo.pendentes} pendente(s) • ${resumo.aprovados} aprovado(s) • ${resumo.rejeitados} recusado(s)`;
        }
        await atualizarBadgeVerificacoesAdmin();

        if (!listaEl) return;
        listaEl.innerHTML = verifs.length
          ? verifs
              .map((d) => {
                const badgeVerif =
                  d.statusVerificacao === 'APROVADO'
                    ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800">Verificado</span>`
                    : d.statusVerificacao === 'REJEITADO'
                      ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800">Recusado</span>`
                      : `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900">Aguardando Verificação</span>`;

                const lojasHtml = (d.espacosProprios || []).length
                  ? `<div class="pt-2 border-t border-slate-200/80 space-y-1">
                      <p class="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Estabelecimentos vinculados (${d.espacosProprios.length}):</p>
                      ${d.espacosProprios
                        .map(
                          (e) => `
                        <div class="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px]">
                          <div>
                            <strong class="text-slate-800">${app.escaparHtml(e.nome)}</strong>
                            <span class="text-slate-500"> • ${app.escaparHtml(e.endereco)} (${e.capacidadeTotal} assentos)</span>
                          </div>
                          <span class="px-2 py-0.5 rounded font-bold text-[10px] ${
                            e.statusModeracao === 'ATIVO'
                              ? 'bg-emerald-100 text-emerald-800'
                              : e.statusModeracao === 'PENDENTE_VERIFICACAO'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-rose-100 text-rose-800'
                          }">${app.escaparHtml(e.statusModeracao)}</span>
                        </div>
                      `
                        )
                        .join('')}
                    </div>`
                  : '';

                return `
                  <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div class="space-y-0.5">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <strong class="text-slate-900">${app.escaparHtml(d.nome)}</strong>
                          <span class="text-[11px] text-slate-500">@${app.escaparHtml(d.username)}</span>
                          ${badgeVerif}
                        </div>
                        <p class="text-[11px] text-slate-600">Login: <strong>${app.escaparHtml(d.email)}</strong> • Contato loja: <strong>${app.escaparHtml(d.emailContato || d.email)}</strong></p>
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                        ${
                          d.statusVerificacao !== 'APROVADO'
                            ? `<button type="button" data-admin-acao="aprovar-verificacao" data-usuario-id="${d.id}" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition">Aprovar &amp; Verificar</button>`
                            : ''
                        }
                        ${
                          d.statusVerificacao === 'PENDENTE'
                            ? `<button type="button" data-admin-acao="rejeitar-verificacao" data-user-json="${app.escaparHtml(JSON.stringify({ id: d.id, nome: d.nome, email: d.email, emailContato: d.emailContato }))}" class="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-[11px] transition">Recusar</button>`
                            : ''
                        }
                      </div>
                    </div>
                    ${
                      d.motivoRejeicao
                        ? `<p class="text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-200"><strong>Motivo da recusa:</strong> ${app.escaparHtml(d.motivoRejeicao)}</p>`
                        : ''
                    }
                    ${lojasHtml}
                  </div>
                `;
              })
              .join('')
          : `<div class="py-10 text-center text-xs text-slate-400">Nenhuma conta de estabelecimento cadastrada até o momento.</div>`;
      } else if (aba === 'espacos') {
        const res = await app.requisitarApi('/api/admin/espacos');
        const espacos = res.espacos || [];
        estadoSocial.adminEspacosCache = espacos;
        const resumo = res.resumo || {};
        if (subtituloEl) {
          subtituloEl.textContent = `${resumo.total || 0} estabelecimento(s) • ${resumo.ativos || 0} ativo(s) • ${resumo.suspensos || 0} suspenso(s) • ${resumo.banidos || 0} banido(s)`;
        }

        if (!listaEl) return;
        listaEl.innerHTML = espacos.length
          ? espacos
              .map((e) => {
                const badgeMod =
                  e.statusModeracao === 'ATIVO'
                    ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800">Ativo</span>`
                    : e.statusModeracao === 'PENDENTE_VERIFICACAO'
                      ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-800">Pendente Verificação</span>`
                      : e.statusModeracao === 'SUSPENSO'
                        ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900">Suspenso até ${app.formatarDataCompleta(e.suspensoAte)}</span>`
                        : `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800">Banido</span>`;

                const jsonEsp = app.escaparHtml(
                  JSON.stringify({ id: e.id, nome: e.nome, emailContato: e.emailContato, endereco: e.endereco })
                );

                return `
                  <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div class="space-y-0.5">
                        <div class="flex flex-wrap items-center gap-1.5">
                          <strong class="text-slate-900">${app.escaparHtml(e.nome)}</strong>
                          <span class="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">${app.escaparHtml(e.tipo)}</span>
                          ${badgeMod}
                        </div>
                        <p class="text-[11px] text-slate-600">${app.escaparHtml(e.endereco)}${e.emailContato ? ` • ${app.escaparHtml(e.emailContato)}` : ''}</p>
                        <p class="text-[11px] text-slate-500">
                          ${e.dono ? `Dono: <strong>${app.escaparHtml(e.dono.nome)}</strong> (${app.escaparHtml(e.dono.email)})` : 'Cadastrado pela Administração'}
                          • ${e.reservasAtivasAgora} reserva(s) ativa(s)
                        </p>
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                        ${
                          e.statusModeracao === 'ATIVO'
                            ? `
                              <button type="button" data-admin-acao="suspender-espaco" data-espaco-json="${jsonEsp}" class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px] transition">Suspender</button>
                              <button type="button" data-admin-acao="banir-espaco" data-espaco-json="${jsonEsp}" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-[11px] transition">Banir</button>
                            `
                            : `<button type="button" data-admin-acao="reativar-espaco" data-espaco-id="${e.id}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition">${e.statusModeracao === 'PENDENTE_VERIFICACAO' ? 'Ativar Local' : 'Reativar Local'}</button>`
                        }
                        <button type="button" data-admin-acao="excluir-espaco-admin" data-espaco-id="${e.id}" class="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-slate-300 font-bold text-[11px] transition">Excluir</button>
                      </div>
                    </div>
                    ${
                      e.motivoPunicao
                        ? `<p class="text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-200"><strong>Motivo atual:</strong> ${app.escaparHtml(e.motivoPunicao)}</p>`
                        : ''
                    }
                  </div>
                `;
              })
              .join('')
          : `<div class="py-10 text-center text-xs text-slate-400">Nenhum estabelecimento cadastrado.</div>`;
      } else {
        const usuarios = await app.requisitarApi('/api/auth/usuarios');
        if (subtituloEl) {
          subtituloEl.textContent = `${usuarios.length} conta(s) — e-mails completos sem censura e controles de moderação`;
        }

        const meuId = Number(app.estadoGlobal.usuario?.id);
        if (listaEl) {
          listaEl.innerHTML = usuarios
            .map((u) => {
              const ehProprio = Number(u.id) === meuId;
              const badgePapel =
                u.papel === 'ADMIN'
                  ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-indigo-50 text-indigo-800 border border-indigo-200">${app.icone('shield', 'w-3 h-3')} ADMIN</span>`
                  : u.papel === 'DONO'
                    ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-50 text-amber-900 border border-amber-300">${app.icone('building', 'w-3 h-3')} DONO (${app.escaparHtml(u.statusVerificacao || 'PENDENTE')})</span>`
                    : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">${app.icone('graduation', 'w-3 h-3')} USUÁRIO</span>`;

              let badgeStatus = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800">Ativa</span>`;
              if (u.statusConta === 'SUSPENSA') {
                badgeStatus = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900">Suspensa até ${app.formatarDataCompleta(u.suspensoAte)}</span>`;
              } else if (u.statusConta === 'BANIDA') {
                badgeStatus = `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800">Banida</span>`;
              }

              const botoesMod = ehProprio
                ? `<span class="text-[11px] font-semibold text-slate-400">Sua conta</span>`
                : u.statusConta === 'ATIVA'
                  ? `
                    <button type="button" data-admin-acao="suspender" data-user-json="${app.escaparHtml(JSON.stringify({ id: u.id, nome: u.nome, email: u.email, username: u.username }))}" class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px] transition">Suspender</button>
                    <button type="button" data-admin-acao="banir" data-user-json="${app.escaparHtml(JSON.stringify({ id: u.id, nome: u.nome, email: u.email, username: u.username }))}" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-[11px] transition">Banir</button>
                  `
                  : `
                    <button type="button" data-admin-acao="reativar" data-usuario-id="${u.id}" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition">Reativar Conta</button>
                  `;

              return `
                <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                      ${app.renderizarAvatarHtml(u, 'w-9 h-9 text-xs')}
                      <div>
                        <div class="flex flex-wrap items-center gap-1.5">
                          <button type="button" data-admin-acao="ver-perfil" data-usuario-id="${u.id}" class="font-extrabold text-slate-900 hover:text-indigo-600">${app.escaparHtml(u.nome)}</button>
                          <span class="text-[11px] text-slate-500">@${app.escaparHtml(u.username)}</span>
                          ${badgePapel}
                          ${badgeStatus}
                        </div>
                        <p class="text-slate-600 font-medium">${app.escaparHtml(u.email)}${u.emailContato && u.emailContato !== u.email ? ` • Contato: ${app.escaparHtml(u.emailContato)}` : ''}</p>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                      <span class="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-700">${Number(u.totalReservas || 0)} res.</span>
                      ${botoesMod}
                    </div>
                  </div>
                  ${
                    u.motivoPunicao
                      ? `<p class="text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-200"><strong>Motivo atual:</strong> ${app.escaparHtml(u.motivoPunicao)}</p>`
                      : ''
                  }
                </div>
              `;
            })
            .join('');
        }
      }
    } catch (erro) {
      if (listaEl) {
        listaEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">${app.escaparHtml(erro.message)}</div>`;
      }
    }
  }

  async function abrirModalUsuariosComModeracao(abaInicial = 'verificacoes') {
    const app = api();
    if (!app.ehAdminLogado()) {
      app.exibirToast('Acesso restrito a administradores.', 'erro');
      return;
    }
    app.abrirModal('modal-usuarios');
    await renderizarAbaAdmin(abaInicial || 'verificacoes');
  }

  // ==========================================================================
  // PAINEL "MEUS ESTABELECIMENTOS" PARA DONOS DE LOJA (RN13)
  // ==========================================================================

  async function abrirModalMeusEspacos() {
    const app = api();
    if (!app.ehDonoLogado()) {
      app.exibirToast('Painel exclusivo para contas de estabelecimento.', 'info');
      return;
    }

    const corpoEl = document.getElementById('corpo-meus-espacos');
    if (corpoEl) {
      corpoEl.innerHTML = `<div class="py-8 text-center text-xs text-slate-500">Carregando seus estabelecimentos...</div>`;
    }
    app.abrirModal('modal-meus-espacos');

    try {
      const [meRes, meusEspacos] = await Promise.all([
        app.requisitarApi('/api/auth/me'),
        app.requisitarApi('/api/espacos?apenasMeus=true'),
      ]);
      if (meRes?.usuario) {
        app.estadoGlobal.usuario = meRes.usuario;
        localStorage.setItem('spotstudy_auth_usuario_v1', JSON.stringify(meRes.usuario));
        app.atualizarInterfaceAutenticacao();
      }

      const u = app.estadoGlobal.usuario;
      const verif = u?.statusVerificacao || 'PENDENTE';
      const aprovado = verif === 'APROVADO';
      estadoSocial.meusEspacosCache = Array.isArray(meusEspacos) ? meusEspacos : [];

      const cartaoStatusVerif = aprovado
        ? `
          <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
            <div class="space-y-0.5">
              <p class="font-extrabold text-emerald-900">Estabelecimento Verificado pela Administração</p>
              <p class="text-[11px] text-emerald-800">Sua conta está aprovada para cadastrar, editar e excluir seus locais e publicar comunicados oficiais.</p>
            </div>
            <button type="button" data-meus-acao="novo-espaco" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition shrink-0">
              ${app.icone('plus', 'w-3.5 h-3.5')}
              <span>Novo Estabelecimento</span>
            </button>
          </div>
        `
        : verif === 'REJEITADO'
          ? `
            <div class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1">
              <p class="font-extrabold text-rose-800">Verificação Recusada pela Administração</p>
              <p class="text-[11px] text-rose-700">${app.escaparHtml(u?.motivoRejeicao || 'Entre em contato com a administração para adequar o cadastro às regras.')}</p>
            </div>
          `
          : `
            <div class="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 space-y-1">
              <p class="font-extrabold text-indigo-900">Aguardando Verificação do Administrador</p>
              <p class="text-[11px] text-indigo-800">Assim que um administrador aprovar sua conta, seus locais pendentes serão publicados automaticamente no catálogo e os controles de edição/exclusão serão liberados.</p>
            </div>
          `;

      const listaHtml = estadoSocial.meusEspacosCache.length
        ? estadoSocial.meusEspacosCache
            .map((e) => {
              const statusMod = e.statusModeracao || 'ATIVO';
              const badgeMod =
                statusMod === 'ATIVO'
                  ? `<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">Ativo no catálogo</span>`
                  : statusMod === 'PENDENTE_VERIFICACAO'
                    ? `<span class="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold text-[10px]">Aguardando aprovação Admin</span>`
                    : statusMod === 'SUSPENSO'
                      ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">Suspenso até ${app.formatarDataCompleta(e.suspensoAte)}</span>`
                      : `<span class="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">Banido</span>`;

              return `
                <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div class="flex flex-wrap items-center gap-1.5">
                        <strong class="text-sm text-slate-900">${app.escaparHtml(e.nome)}</strong>
                        ${badgeMod}
                      </div>
                      <p class="text-[11px] text-slate-500 mt-0.5">${app.escaparHtml(e.endereco)} • ${e.capacidadeTotal} assentos • ${app.escaparHtml(e.horarioFuncionamento)}</p>
                      ${e.emailContato ? `<p class="text-[11px] text-slate-500">Contato: ${app.escaparHtml(e.emailContato)}</p>` : ''}
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button type="button" data-meus-acao="ver-detalhes" data-espaco-id="${e.id}" class="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold text-[11px] hover:border-indigo-400 transition">Perfil</button>
                      ${
                        e.podeGerenciar
                          ? `<button type="button" data-meus-acao="editar" data-espaco-id="${e.id}" class="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold text-[11px] transition">Editar</button>`
                          : ''
                      }
                      ${
                        e.podeExcluir
                          ? `<button type="button" data-meus-acao="excluir" data-espaco-id="${e.id}" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-[11px] transition">Excluir</button>`
                          : ''
                      }
                    </div>
                  </div>
                  ${
                    e.motivoPunicao
                      ? `<p class="text-[11px] text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg border border-rose-200"><strong>Motivo da moderação:</strong> ${app.escaparHtml(e.motivoPunicao)}</p>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')
        : `<div class="py-8 text-center text-slate-400">Nenhum estabelecimento vinculado à sua conta ainda.</div>`;

      if (corpoEl) {
        corpoEl.innerHTML = `${cartaoStatusVerif}<div class="space-y-2.5">${listaHtml}</div>`;
      }
    } catch (erro) {
      if (corpoEl) {
        corpoEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-50 text-rose-700 text-xs">${app.escaparHtml(erro.message)}</div>`;
      }
    }
  }

  // ==========================================================================
  // EVENT LISTENERS DO MÓDULO SOCIAL
  // ==========================================================================

  document.addEventListener('DOMContentLoaded', () => {
    configurarArrasteEnquadramento('preview-banner-stage', 'banner');
    configurarArrasteEnquadramento('preview-avatar-stage', 'avatar');

    // Botões da Navbar
    document.getElementById('btn-abrir-comunidade')?.addEventListener('click', () => {
      abrirModalComunidade(api().estadoGlobal.token ? 'feed' : 'explorar');
    });

    document.getElementById('btn-abrir-notificacoes')?.addEventListener('click', () => {
      abrirModalNotificacoes();
    });

    document.getElementById('btn-abrir-meu-perfil')?.addEventListener('click', () => {
      const u = api().estadoGlobal.usuario;
      if (u?.id) abrirPerfilUsuario(u.id);
    });

    // Abas da Comunidade
    document.querySelectorAll('[data-aba-comunidade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderizarAbaComunidade(btn.getAttribute('data-aba-comunidade'));
      });
    });

    // Cliques internos no Modal de Comunidade
    document.getElementById('corpo-comunidade')?.addEventListener('click', async (evento) => {
      const app = api();
      const btnBusca = evento.target.closest('#btn-buscar-perfis');
      if (btnBusca) {
        const termo = document.getElementById('busca-perfis-comunidade')?.value.trim() || '';
        await renderizarAbaComunidade('explorar', termo);
        return;
      }

      const btn = evento.target.closest('[data-com-acao]');
      if (!btn) return;
      const acao = btn.dataset.comAcao;

      if (acao === 'abrir-login') {
        app.fecharModal('modal-comunidade');
        app.alternarAbaAuth('login');
        app.abrirModal('modal-auth');
      } else if (acao === 'abrir-perfil') {
        await abrirPerfilUsuario(btn.dataset.usuarioId);
      } else if (acao === 'abrir-espaco') {
        app.fecharModal('modal-comunidade');
        await abrirPerfilEstabelecimento(btn.dataset.espacoId);
      } else if (acao === 'reagir-aviso') {
        await reagirAvaliacao(btn.dataset.avaliacaoId, btn.dataset.reacaoTipo);
      } else if (acao === 'responder-amizade') {
        try {
          const res = await app.requisitarApi(`/api/amizades/${btn.dataset.amizadeId}/responder`, {
            method: 'PATCH',
            body: JSON.stringify({ acao: btn.dataset.decisao }),
          });
          app.exibirToast(res.mensagem, 'sucesso');
          await renderizarAbaComunidade('amigos');
          await atualizarBadgeNotificacoes();
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      } else if (acao === 'remover-amizade') {
        try {
          const res = await app.requisitarApi(`/api/amizades/${btn.dataset.amizadeId}`, {
            method: 'DELETE',
          });
          app.exibirToast(res.mensagem, 'info');
          await renderizarAbaComunidade('amigos');
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      }
    });

    // Cliques internos no Modal de Perfil de Pessoa
    document.getElementById('corpo-perfil-usuario')?.addEventListener('click', async (evento) => {
      const app = api();
      const btn = evento.target.closest('[data-perfil-acao]');
      if (!btn) return;
      const acao = btn.dataset.perfilAcao;

      if (acao === 'editar-meu-perfil') {
        await abrirEditorPerfilUsuario();
      } else if (acao === 'abrir-espaco') {
        app.fecharModal('modal-perfil-usuario');
        await abrirPerfilEstabelecimento(btn.dataset.espacoId);
      } else if (acao === 'reagir-aviso') {
        await reagirAvaliacao(btn.dataset.avaliacaoId, btn.dataset.reacaoTipo);
      } else if (acao === 'curtir-perfil') {
        if (!exigirLoginComAviso('curtir perfis')) return;
        try {
          const res = await app.requisitarApi(`/api/perfis/${btn.dataset.usuarioId}/curtir`, { method: 'POST' });
          app.exibirToast(res.mensagem, 'sucesso');
          await abrirPerfilUsuario(btn.dataset.usuarioId);
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      } else if (acao === 'seguir-perfil') {
        if (!exigirLoginComAviso('seguir perfis')) return;
        try {
          const res = await app.requisitarApi(`/api/perfis/${btn.dataset.usuarioId}/seguir`, { method: 'POST' });
          app.exibirToast(res.mensagem, 'sucesso');
          await abrirPerfilUsuario(btn.dataset.usuarioId);
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      } else if (acao === 'solicitar-amizade') {
        if (!exigirLoginComAviso('adicionar amigos')) return;
        try {
          const res = await app.requisitarApi('/api/amizades/solicitar', {
            method: 'POST',
            body: JSON.stringify({ destinatarioId: Number(btn.dataset.usuarioId) }),
          });
          app.exibirToast(res.mensagem, 'sucesso');
          await abrirPerfilUsuario(btn.dataset.usuarioId);
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      } else if (acao === 'aceitar-amizade') {
        try {
          const res = await app.requisitarApi(`/api/amizades/${btn.dataset.amizadeId}/responder`, {
            method: 'PATCH',
            body: JSON.stringify({ acao: 'ACEITAR' }),
          });
          app.exibirToast(res.mensagem, 'sucesso');
          if (estadoSocial.perfilAbertoId) await abrirPerfilUsuario(estadoSocial.perfilAbertoId);
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      } else if (acao === 'remover-amizade') {
        try {
          const res = await app.requisitarApi(`/api/amizades/${btn.dataset.amizadeId}`, { method: 'DELETE' });
          app.exibirToast(res.mensagem, 'info');
          if (estadoSocial.perfilAbertoId) await abrirPerfilUsuario(estadoSocial.perfilAbertoId);
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      }
    });

    // Cliques e comunicados internos no Modal de Perfil do Estabelecimento
    const detalhesCorpo = document.getElementById('detalhes-corpo');
    detalhesCorpo?.addEventListener('click', async (evento) => {
      const app = api();
      const btn = evento.target.closest('[data-detalhes-acao]');
      if (!btn) return;
      const acao = btn.dataset.detalhesAcao;

      if (acao === 'curtir-espaco') await alternarCurtidaEspaco(btn.dataset.espacoId);
      else if (acao === 'seguir-espaco') await alternarSeguirEspaco(btn.dataset.espacoId);
      else if (acao === 'favoritar-espaco') {
        app.alternarFavoritoEspaco(btn.dataset.espacoId);
        await abrirPerfilEstabelecimento(btn.dataset.espacoId);
      }
      else if (acao === 'editar-aparencia-espaco') await abrirEditorAparenciaEspaco(btn.dataset.espacoId);
      else if (acao === 'abrir-perfil') await abrirPerfilUsuario(btn.dataset.usuarioId);
      else if (acao === 'reagir-aviso') await reagirAvaliacao(btn.dataset.avaliacaoId, btn.dataset.reacaoTipo);
      else if (acao === 'excluir-aviso') await excluirAvaliacaoConfirmada(btn.dataset.avaliacaoId);
      else if (acao === 'ordenar-avisos') {
        estadoSocial.ordenacaoAvisosEspaco = btn.dataset.ordem || 'RECENTES';
        if (estadoSocial.espacoDetalhesAtualId) {
          await abrirPerfilEstabelecimento(estadoSocial.espacoDetalhesAtualId);
        }
      } else if (acao === 'excluir-comunicado') {
        try {
          const res = await app.requisitarApi(`/api/comunicados/${btn.dataset.comunicadoId}`, { method: 'DELETE' });
          app.exibirToast(res.mensagem, 'info');
          if (estadoSocial.espacoDetalhesAtualId) {
            await abrirPerfilEstabelecimento(estadoSocial.espacoDetalhesAtualId);
          }
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      } else if (acao === 'moderar-espaco-suspender' || acao === 'moderar-espaco-banir') {
        try {
          const esp = JSON.parse(btn.dataset.espacoJson || '{}');
          await abrirModalModeracaoEspaco(esp, acao === 'moderar-espaco-banir' ? 'BANIR' : 'SUSPENDER');
        } catch (_erro) {
          app.exibirToast('Erro ao abrir moderação do estabelecimento.', 'erro');
        }
      } else if (acao === 'moderar-espaco-reativar') {
        try {
          const res = await app.requisitarApi(`/api/admin/espacos/${btn.dataset.espacoId}/reativar`, {
            method: 'POST',
            body: JSON.stringify({ motivo: 'Estabelecimento reativado pela administração.' }),
          });
          app.exibirToast(res.mensagem, 'sucesso');
          await app.sincronizarTudo(true);
          if (estadoSocial.espacoDetalhesAtualId) {
            await abrirPerfilEstabelecimento(estadoSocial.espacoDetalhesAtualId);
          }
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      }
    });

    detalhesCorpo?.addEventListener('submit', async (evento) => {
      const form = evento.target.closest('#form-novo-comunicado');
      if (!form) return;
      evento.preventDefault();
      const app = api();
      const espacoId = form.dataset.espacoId;
      const titulo = document.getElementById('comunicado-titulo')?.value.trim();
      const conteudo = document.getElementById('comunicado-conteudo')?.value.trim();
      const btn = form.querySelector('button[type="submit"]');

      try {
        app.definirBotaoCarregando(btn, true, 'Publicando...');
        const res = await app.requisitarApi(`/api/espacos/${espacoId}/comunicados`, {
          method: 'POST',
          body: JSON.stringify({ titulo, conteudo, fixado: true }),
        });
        app.exibirToast(res.mensagem, 'sucesso');
        await abrirPerfilEstabelecimento(espacoId);
      } catch (erro) {
        app.exibirToast(erro.message, 'erro');
        app.definirBotaoCarregando(btn, false);
      }
    });

    // Notificações (clicar para marcar como lida e navegar)
    document.getElementById('lista-notificacoes')?.addEventListener('click', async (evento) => {
      const btn = evento.target.closest('[data-notif-id]');
      if (!btn) return;
      const app = api();
      try {
        await app.requisitarApi(`/api/notificacoes/${btn.dataset.notifId}/lida`, { method: 'PATCH' });
        await atualizarBadgeNotificacoes();
        const refTipo = btn.dataset.notifRefTipo;
        const refId = btn.dataset.notifRefId;
        app.fecharModal('modal-notificacoes');
        if (refTipo === 'USUARIO' && refId) {
          await abrirPerfilUsuario(refId);
        } else if (refTipo === 'ESPACO' && refId) {
          await abrirPerfilEstabelecimento(refId);
        }
      } catch (erro) {
        app.exibirToast(erro.message, 'erro');
      }
    });

    document.getElementById('btn-marcar-todas-lidas')?.addEventListener('click', async () => {
      const app = api();
      try {
        const res = await app.requisitarApi('/api/notificacoes/ler-todas', { method: 'PATCH' });
        app.exibirToast(res.mensagem, 'sucesso');
        await abrirModalNotificacoes();
      } catch (erro) {
        app.exibirToast(erro.message, 'erro');
      }
    });

    // Controles do Editor de Perfil & Enquadramento de Mídia
    ['banner', 'avatar'].forEach((prefixo) => {
      ['x', 'y', 'zoom'].forEach((eixo) => {
        const campo = eixo === 'x' ? 'PosX' : eixo === 'y' ? 'PosY' : 'Zoom';
        document.getElementById(`editor-${prefixo}-${eixo}`)?.addEventListener('input', (e) => {
          estadoSocial.editor[`${prefixo}${campo}`] = Number(e.target.value);
          atualizarPreviewEditorMidia();
        });
      });

      document.getElementById(`btn-centralizar-${prefixo}`)?.addEventListener('click', () => {
        estadoSocial.editor[`${prefixo}PosX`] = 50;
        estadoSocial.editor[`${prefixo}PosY`] = 50;
        estadoSocial.editor[`${prefixo}Zoom`] = 100;
        atualizarPreviewEditorMidia();
      });

      document.getElementById(`btn-reset-${prefixo}`)?.addEventListener('click', () => {
        estadoSocial.editor[`${prefixo}Url`] = null;
        estadoSocial.editor[`${prefixo}PosX`] = 50;
        estadoSocial.editor[`${prefixo}PosY`] = 50;
        estadoSocial.editor[`${prefixo}Zoom`] = 100;
        atualizarPreviewEditorMidia();
      });
    });

    document.getElementById('input-arquivo-avatar')?.addEventListener('change', async (e) => {
      const app = api();
      const arquivo = e.target.files?.[0];
      e.target.value = '';
      if (!arquivo) return;
      try {
        app.exibirToast('Validando e enviando foto de perfil...', 'info');
        const url = await processarUploadMidia(arquivo, 'AVATAR');
        estadoSocial.editor.avatarUrl = url;
        estadoSocial.editor.avatarPosX = 50;
        estadoSocial.editor.avatarPosY = 50;
        estadoSocial.editor.avatarZoom = 100;
        atualizarPreviewEditorMidia();
        app.exibirToast('Foto carregada! Arraste ou use os sliders para ajustar o enquadramento.', 'sucesso');
      } catch (erro) {
        app.exibirToast(erro.message, 'erro');
      }
    });

    document.getElementById('input-arquivo-banner')?.addEventListener('change', async (e) => {
      const app = api();
      const arquivo = e.target.files?.[0];
      e.target.value = '';
      if (!arquivo) return;
      try {
        app.exibirToast('Validando e enviando banner...', 'info');
        const url = await processarUploadMidia(arquivo, 'BANNER');
        estadoSocial.editor.bannerUrl = url;
        estadoSocial.editor.bannerPosX = 50;
        estadoSocial.editor.bannerPosY = 50;
        estadoSocial.editor.bannerZoom = 100;
        atualizarPreviewEditorMidia();
        app.exibirToast('Banner carregado! Arraste ou use os sliders para enquadrar.', 'sucesso');
      } catch (erro) {
        app.exibirToast(erro.message, 'erro');
      }
    });

    document.getElementById('editor-perfil-bio')?.addEventListener('input', (e) => {
      const cont = document.getElementById('contador-bio-perfil');
      if (cont) cont.textContent = `${e.target.value.length}/240`;
    });

    document.getElementById('form-editar-perfil')?.addEventListener('submit', async (evento) => {
      evento.preventDefault();
      const app = api();
      const btn = document.getElementById('btn-salvar-editor-perfil');
      const ed = estadoSocial.editor;

      try {
        app.definirBotaoCarregando(btn, true, 'Salvando...');
        if (ed.alvoTipo === 'ESPACO') {
          await app.requisitarApi(`/api/espacos/${ed.alvoId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              regrasLocal: document.getElementById('editor-espaco-regras').value.trim(),
              avatarUrl: ed.avatarUrl,
              avatarPosX: ed.avatarPosX,
              avatarPosY: ed.avatarPosY,
              avatarZoom: ed.avatarZoom,
              bannerUrl: ed.bannerUrl,
              bannerPosX: ed.bannerPosX,
              bannerPosY: ed.bannerPosY,
              bannerZoom: ed.bannerZoom,
            }),
          });
          app.fecharModal('modal-editar-perfil');
          app.exibirToast('Aparência do estabelecimento salva com sucesso!', 'sucesso');
          await app.sincronizarTudo(true);
          await abrirPerfilEstabelecimento(ed.alvoId);
        } else {
          const res = await app.requisitarApi('/api/perfis/meu', {
            method: 'PATCH',
            body: JSON.stringify({
              nome: document.getElementById('editor-perfil-nome').value.trim(),
              username: document.getElementById('editor-perfil-username').value.trim(),
              bio: document.getElementById('editor-perfil-bio').value.trim(),
              tagsEstudo: document.getElementById('editor-perfil-tags').value.trim(),
              visibilidadePresenca: document.getElementById('editor-perfil-presenca').value,
              avatarUrl: ed.avatarUrl,
              avatarPosX: ed.avatarPosX,
              avatarPosY: ed.avatarPosY,
              avatarZoom: ed.avatarZoom,
              bannerUrl: ed.bannerUrl,
              bannerPosX: ed.bannerPosX,
              bannerPosY: ed.bannerPosY,
              bannerZoom: ed.bannerZoom,
            }),
          });

          if (res.perfil) {
            app.estadoGlobal.usuario = { ...app.estadoGlobal.usuario, ...res.perfil };
            localStorage.setItem('spotstudy_auth_usuario_v1', JSON.stringify(app.estadoGlobal.usuario));
            app.atualizarInterfaceAutenticacao();
          }

          app.fecharModal('modal-editar-perfil');
          app.exibirToast(res.mensagem || 'Perfil atualizado com sucesso!', 'sucesso');
          await abrirPerfilUsuario(ed.alvoId);
        }
      } catch (erro) {
        app.exibirToast(erro.message, 'erro');
      } finally {
        app.definirBotaoCarregando(btn, false);
      }
    });

    // Abas da Central Administrativa (Verificações, Estabelecimentos e Usuários)
    document.querySelectorAll('[data-aba-admin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renderizarAbaAdmin(btn.getAttribute('data-aba-admin'));
      });
    });

    // Painel Meus Estabelecimentos (DONO)
    document.getElementById('corpo-meus-espacos')?.addEventListener('click', async (evento) => {
      const app = api();
      const btn = evento.target.closest('[data-meus-acao]');
      if (!btn) return;
      const acao = btn.dataset.meusAcao;
      const espacoId = Number(btn.dataset.espacoId);
      const espaco = estadoSocial.meusEspacosCache.find((e) => Number(e.id) === espacoId);

      if (acao === 'novo-espaco') {
        app.fecharModal('modal-meus-espacos');
        app.abrirModalCadastroEspaco();
      } else if (acao === 'ver-detalhes' && espacoId) {
        await abrirPerfilEstabelecimento(espacoId);
      } else if (acao === 'editar' && espaco) {
        app.fecharModal('modal-meus-espacos');
        app.abrirModalEdicaoEspaco(espaco.id, espaco);
      } else if (acao === 'excluir' && espaco) {
        const removido = await app.excluirEspacoConfirmado(espaco.id, btn, espaco);
        if (removido) await abrirModalMeusEspacos();
      }
    });

    // Painel Admin de Verificações, Estabelecimentos & Usuários
    document.getElementById('lista-usuarios-admin')?.addEventListener('click', async (evento) => {
      const app = api();
      const btn = evento.target.closest('[data-admin-acao]');
      if (!btn) return;
      const acao = btn.dataset.adminAcao;

      if (acao === 'ver-perfil') {
        await abrirPerfilUsuario(btn.dataset.usuarioId);
      } else if (acao === 'suspender' || acao === 'banir') {
        try {
          const usuario = JSON.parse(btn.dataset.userJson || '{}');
          await abrirModalModeracaoUsuario(usuario, acao === 'banir' ? 'BANIR' : 'SUSPENDER');
        } catch (_erro) {
          app.exibirToast('Erro ao abrir formulário de moderação.', 'erro');
        }
      } else if (acao === 'reativar') {
        try {
          const res = await app.requisitarApi(`/api/admin/usuarios/${btn.dataset.usuarioId}/reativar`, {
            method: 'POST',
            body: JSON.stringify({ motivo: 'Conta reativada pela administração.' }),
          });
          app.exibirToast(res.mensagem, 'sucesso');
          await renderizarAbaAdmin('usuarios');
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      } else if (acao === 'aprovar-verificacao') {
        try {
          app.definirBotaoCarregando(btn, true, 'Aprovando...');
          const res = await app.requisitarApi(`/api/admin/verificacoes/${btn.dataset.usuarioId}/aprovar`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          app.exibirToast(res.mensagem, 'sucesso');
          await app.sincronizarTudo(true);
          await renderizarAbaAdmin('verificacoes');
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
          app.definirBotaoCarregando(btn, false);
        }
      } else if (acao === 'rejeitar-verificacao') {
        try {
          const dono = JSON.parse(btn.dataset.userJson || '{}');
          abrirModalRejeitarVerificacao(dono);
        } catch (_erro) {
          app.exibirToast('Erro ao abrir recusa de verificação.', 'erro');
        }
      } else if (acao === 'suspender-espaco' || acao === 'banir-espaco') {
        try {
          const esp = JSON.parse(btn.dataset.espacoJson || '{}');
          await abrirModalModeracaoEspaco(esp, acao === 'banir-espaco' ? 'BANIR' : 'SUSPENDER');
        } catch (_erro) {
          app.exibirToast('Erro ao abrir moderação do estabelecimento.', 'erro');
        }
      } else if (acao === 'reativar-espaco') {
        try {
          const res = await app.requisitarApi(`/api/admin/espacos/${btn.dataset.espacoId}/reativar`, {
            method: 'POST',
            body: JSON.stringify({ motivo: 'Estabelecimento reativado pela administração.' }),
          });
          app.exibirToast(res.mensagem, 'sucesso');
          await app.sincronizarTudo(true);
          await renderizarAbaAdmin('espacos');
        } catch (erro) {
          app.exibirToast(erro.message, 'erro');
        }
      } else if (acao === 'excluir-espaco-admin') {
        const esp = estadoSocial.adminEspacosCache.find((e) => Number(e.id) === Number(btn.dataset.espacoId));
        if (esp) {
          const removido = await app.excluirEspacoConfirmado(esp.id, btn, esp);
          if (removido) await renderizarAbaAdmin('espacos');
        }
      }
    });

    document.getElementById('form-moderacao-usuario')?.addEventListener('submit', async (evento) => {
      evento.preventDefault();
      const app = api();
      const btn = document.getElementById('btn-submit-moderacao');
      const entidade = document.getElementById('mod-alvo-entidade')?.value || 'USUARIO';
      const alvoId = document.getElementById('mod-usuario-id').value;
      const tipo = document.getElementById('mod-acao-tipo').value;
      const motivo = document.getElementById('mod-motivo').value.trim();
      const duracaoHoras = Number(document.getElementById('mod-duracao-horas').value || 24);

      try {
        app.definirBotaoCarregando(btn, true, 'Aplicando...');
        let endpoint = '';
        let body = { motivo };
        if (entidade === 'ESPACO') {
          endpoint =
            tipo === 'BANIR'
              ? `/api/admin/espacos/${alvoId}/banir`
              : `/api/admin/espacos/${alvoId}/suspender`;
          if (tipo !== 'BANIR') body = { motivo, duracaoHoras };
        } else if (entidade === 'REJEITAR_VERIFICACAO') {
          endpoint = `/api/admin/verificacoes/${alvoId}/rejeitar`;
        } else {
          endpoint =
            tipo === 'BANIR'
              ? `/api/admin/usuarios/${alvoId}/banir`
              : `/api/admin/usuarios/${alvoId}/suspender`;
          if (tipo !== 'BANIR') body = { motivo, duracaoHoras };
        }

        const res = await app.requisitarApi(endpoint, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        app.fecharModal('modal-moderacao-usuario');
        app.exibirToast(res.mensagem, 'sucesso');
        await app.sincronizarTudo(true);

        if (!document.getElementById('modal-usuarios')?.classList.contains('hidden')) {
          const proximaAba =
            entidade === 'ESPACO'
              ? 'espacos'
              : entidade === 'REJEITAR_VERIFICACAO'
                ? 'verificacoes'
                : 'usuarios';
          await renderizarAbaAdmin(proximaAba);
        }
        if (
          entidade === 'ESPACO' &&
          !document.getElementById('modal-detalhes')?.classList.contains('hidden') &&
          estadoSocial.espacoDetalhesAtualId
        ) {
          await abrirPerfilEstabelecimento(estadoSocial.espacoDetalhesAtualId);
        }
      } catch (erro) {
        app.exibirToast(erro.message, 'erro');
      } finally {
        app.definirBotaoCarregando(btn, false);
      }
    });
  });

  globalObj.SpotSocial = {
    abrirPerfilUsuario,
    abrirPerfilEstabelecimento,
    abrirEditorPerfilUsuario,
    abrirEditorAparenciaEspaco,
    abrirModalComunidade,
    abrirModalNotificacoes,
    atualizarBadgeNotificacoes,
    atualizarBadgeVerificacoesAdmin,
    abrirModalUsuariosComModeracao,
    abrirModalMeusEspacos,
    alternarCurtidaEspaco,
    alternarSeguirEspaco,
    reagirAvaliacao,
  };
})(window);
