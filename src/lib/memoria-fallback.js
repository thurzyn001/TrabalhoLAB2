/**
 * ============================================================================
 * MOTOR DE CONTINGÊNCIA EM MEMÓRIA (COMPATÍVEL COM PRISMA CLIENT)
 * ============================================================================
 * Mantido em estrita paridade com prisma/schema.prisma e prisma/seed.js
 * (conforme regra de governança do AGENTS.md), suportando Usuários/Admins,
 * Espaços (CRUD completo), Reservas (com expiração automática) e Crowdsourcing.
 */

const { gerarHashSenha } = require('./seguranca');

function adicionarHoras(dataBase, horas) {
  return new Date(dataBase.getTime() + horas * 60 * 60 * 1000);
}

function criarEstadoInicialSeed() {
  const agora = new Date();
  const hashAdmin = gerarHashSenha('Admin@123');
  const hashAluno = gerarHashSenha('Aluno@123');

  const usuarios = [
    {
      id: 1,
      nome: 'Administrador Principal',
      email: 'admin@spotstudy.local',
      senhaHash: hashAdmin,
      papel: 'ADMIN',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 2,
      nome: 'Gestor de Espaços',
      email: 'gestor@spotstudy.local',
      senhaHash: hashAdmin,
      papel: 'ADMIN',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 3,
      nome: 'Estudante Demo 01',
      email: 'estudante01@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 4,
      nome: 'Estudante Demo 02',
      email: 'estudante02@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 5,
      nome: 'Profissional Remoto 01',
      email: 'remoto01@spotstudy.local',
      senhaHash: hashAluno,
      papel: 'USUARIO',
      criadoEm: agora,
      atualizadoEm: agora,
    },
  ];

  const espacos = [
    {
      id: 1,
      nome: 'Biblioteca Central Acadêmica',
      tipo: 'BIBLIOTECA',
      endereco: 'Av. das Universidades, 100 - Setor Acadêmico',
      descricao:
        'Amplo espaço acadêmico com cabines individuais e bancadas coletivas eletrificadas, ideal para estudo focado e pesquisa.',
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '08:00 às 22:00',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 2,
      nome: 'Café & Código Estação',
      tipo: 'CAFETERIA',
      endereco: 'Rua dos Ipês, 210 - Setor Central',
      descricao:
        'Cafeteria parceira com cafés especiais, internet fibra 600Mbps e bancada ergonômica nos fundos para estudantes e profissionais.',
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'MODERADO',
      consumoMinimo: true,
      valorConsumoMinimo: 18.0,
      horarioFuncionamento: '09:00 às 20:00',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 3,
      nome: 'Hub Criativo Coworking',
      tipo: 'COWORKING',
      endereco: 'Av. da Inovação, 68 - Polo Tecnológico',
      descricao:
        'Espaço de inovação e coworking com cadeiras ergonômicas, monitores extras e internet redundante de altíssima velocidade.',
      capacidadeTotal: 10,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '08:00 às 21:00',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 4,
      nome: 'Bistrô & Leitura do Parque',
      tipo: 'CAFETERIA',
      endereco: 'Alameda Central, 45 - Setor Sul',
      descricao:
        'Ambiente descontraído ótimo para trabalhos em grupo e discussões de projetos acadêmicos.',
      capacidadeTotal: 8,
      temTomadas: false,
      wifiRapido: false,
      nivelSilencioPadrao: 'MOVIMENTADO',
      consumoMinimo: true,
      valorConsumoMinimo: 12.0,
      horarioFuncionamento: '10:00 às 19:30',
      criadoEm: agora,
      atualizadoEm: agora,
    },
    {
      id: 5,
      nome: 'Sala de Estudos & Pesquisa - Bloco B',
      tipo: 'BIBLIOTECA',
      endereco: 'Setor Acadêmico Norte - Bloco B, 2º Andar',
      descricao:
        'Sala climatizada exclusiva para programação, leitura técnica e preparação de artigos científicos.',
      capacidadeTotal: 12,
      temTomadas: true,
      wifiRapido: true,
      nivelSilencioPadrao: 'SILENCIOSO',
      consumoMinimo: false,
      valorConsumoMinimo: null,
      horarioFuncionamento: '07:30 às 22:30',
      criadoEm: agora,
      atualizadoEm: agora,
    },
  ];

  let reservaIdSeq = 1;
  const reservas = [
    // Espaço 1 (3/10 = 30% -> VERDE)
    {
      id: reservaIdSeq++,
      espacoId: 1,
      usuarioId: 3,
      nomeUsuario: 'Estudante Demo 01',
      emailUsuario: 'estudante01@spotstudy.local',
      identificadorAssento: 'Bancada A - Assento 01',
      duracaoHoras: 3,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 3),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    {
      id: reservaIdSeq++,
      espacoId: 1,
      usuarioId: 4,
      nomeUsuario: 'Estudante Demo 02',
      emailUsuario: 'estudante02@spotstudy.local',
      identificadorAssento: 'Bancada A - Assento 02',
      duracaoHoras: 2,
      status: 'ATIVA',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 2),
      dataHoraCheckIn: null,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    {
      id: reservaIdSeq++,
      espacoId: 1,
      usuarioId: null,
      nomeUsuario: 'Estudante Demo 03',
      emailUsuario: 'estudante03@spotstudy.local',
      identificadorAssento: 'Cabine Individual 04',
      duracaoHoras: 4,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 4),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    // Espaço 2 (7/10 = 70% -> AMARELO)
    ...[
      [5, 'Profissional Remoto 01', 'remoto01@spotstudy.local', 'Bancada Fundos - Posição 01', 4, 'EM_ANDAMENTO'],
      [null, 'Usuário Estudo 02', 'usuario02@spotstudy.local', 'Bancada Fundos - Posição 02', 3, 'EM_ANDAMENTO'],
      [null, 'Usuário Estudo 03', 'usuario03@spotstudy.local', 'Bancada Fundos - Posição 03', 2, 'ATIVA'],
      [null, 'Profissional Remoto 02', 'remoto02@spotstudy.local', 'Mesa Compartilhada B - Assento 01', 3, 'EM_ANDAMENTO'],
      [null, 'Usuário Estudo 05', 'usuario05@spotstudy.local', 'Mesa Compartilhada B - Assento 02', 2, 'ATIVA'],
      [null, 'Usuário Estudo 06', 'usuario06@spotstudy.local', 'Balcão Janela - Assento 01', 4, 'EM_ANDAMENTO'],
      [null, 'Usuário Estudo 07', 'usuario07@spotstudy.local', 'Balcão Janela - Assento 02', 2, 'ATIVA'],
    ].map(([usuarioId, nomeUsuario, emailUsuario, identificadorAssento, duracaoHoras, status]) => ({
      id: reservaIdSeq++,
      espacoId: 2,
      usuarioId,
      nomeUsuario,
      emailUsuario,
      identificadorAssento,
      duracaoHoras,
      status,
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, duracaoHoras),
      dataHoraCheckIn: status === 'EM_ANDAMENTO' ? agora : null,
      dataHoraCheckOut: null,
      criadoEm: agora,
    })),
    // Espaço 3 (9/10 = 90% -> VERMELHO)
    ...Array.from({ length: 9 }, (_, index) => {
      const duracao = (index % 3) + 2;
      const emAndamento = index < 7;
      return {
        id: reservaIdSeq++,
        espacoId: 3,
        usuarioId: null,
        nomeUsuario: `Membro Cowork #${index + 1}`,
        emailUsuario: `membro${index + 1}@spotstudy.local`,
        identificadorAssento: `Estação HotDesk 0${index + 1}`,
        duracaoHoras: duracao,
        status: emAndamento ? 'EM_ANDAMENTO' : 'ATIVA',
        dataHoraInicio: agora,
        dataHoraFimPrevista: adicionarHoras(agora, duracao),
        dataHoraCheckIn: emAndamento ? agora : null,
        dataHoraCheckOut: null,
        criadoEm: agora,
      };
    }),
    // Espaço 4 (2/8 = 25% -> VERDE)
    {
      id: reservaIdSeq++,
      espacoId: 4,
      usuarioId: null,
      nomeUsuario: 'Estudante Grupo 01',
      emailUsuario: 'grupo01@spotstudy.local',
      identificadorAssento: 'Mesa Externa 01 - Assento A',
      duracaoHoras: 2,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 2),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    {
      id: reservaIdSeq++,
      espacoId: 4,
      usuarioId: null,
      nomeUsuario: 'Estudante Grupo 02',
      emailUsuario: 'grupo02@spotstudy.local',
      identificadorAssento: 'Mesa Externa 01 - Assento B',
      duracaoHoras: 2,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 2),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    // Espaço 5 (2/12 = 17% -> VERDE)
    {
      id: reservaIdSeq++,
      espacoId: 5,
      usuarioId: null,
      nomeUsuario: 'Pesquisador Demo 01',
      emailUsuario: 'pesquisa01@spotstudy.local',
      identificadorAssento: 'Bancada Norte - Posição 05',
      duracaoHoras: 4,
      status: 'EM_ANDAMENTO',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 4),
      dataHoraCheckIn: agora,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
    {
      id: reservaIdSeq++,
      espacoId: 5,
      usuarioId: null,
      nomeUsuario: 'Pesquisador Demo 02',
      emailUsuario: 'pesquisa02@spotstudy.local',
      identificadorAssento: 'Bancada Sul - Posição 02',
      duracaoHoras: 3,
      status: 'ATIVA',
      dataHoraInicio: agora,
      dataHoraFimPrevista: adicionarHoras(agora, 3),
      dataHoraCheckIn: null,
      dataHoraCheckOut: null,
      criadoEm: agora,
    },
  ];

  const avaliacoes = [
    {
      id: 1,
      espacoId: 1,
      usuarioId: 3,
      autor: 'Estudante Demo 01',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: true,
      comentario: 'Ambiente super silencioso hoje, várias tomadas livres na Bancada A.',
      criadoEm: agora,
    },
    {
      id: 2,
      espacoId: 2,
      usuarioId: 5,
      autor: 'Profissional Remoto 01',
      nivelBarulhoReportado: 'MODERADO',
      percepcaoLotacao: 'MODERADO',
      tomadasDisponiveis: true,
      comentario: 'Música ambiente agradável, bancada dos fundos começando a encher.',
      criadoEm: agora,
    },
    {
      id: 3,
      espacoId: 3,
      usuarioId: null,
      autor: 'Membro Cowork #1',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'LOTADO',
      tomadasDisponiveis: false,
      comentario: 'Dia de evento acadêmico de programação, resta apenas 1 estação livre no momento!',
      criadoEm: agora,
    },
    {
      id: 4,
      espacoId: 4,
      usuarioId: null,
      autor: 'Estudante Grupo 01',
      nivelBarulhoReportado: 'MOVIMENTADO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: false,
      comentario: 'Muitas mesas livres para reunir a equipe, mas venham com bateria carregada.',
      criadoEm: agora,
    },
    {
      id: 5,
      espacoId: 5,
      usuarioId: null,
      autor: 'Pesquisador Demo 01',
      nivelBarulhoReportado: 'SILENCIOSO',
      percepcaoLotacao: 'VAZIO',
      tomadasDisponiveis: true,
      comentario: 'Wi-Fi batendo mais de 300Mbps e silêncio absoluto.',
      criadoEm: agora,
    },
  ];

  return {
    usuarios,
    espacos,
    reservas,
    avaliacoes,
    nextUsuarioId: 6,
    nextEspacoId: 6,
    nextReservaId: reservaIdSeq,
    nextAvaliacaoId: 6,
  };
}

function criarBancoEmMemoria() {
  let store = criarEstadoInicialSeed();

  function hidratarEspaco(espaco, include) {
    if (!espaco) return null;
    const copia = { ...espaco };

    if (include?.reservas) {
      let listaReservas = store.reservas.filter((r) => r.espacoId === espaco.id);
      if (include.reservas.where?.status?.in) {
        const permitidos = include.reservas.where.status.in;
        listaReservas = listaReservas.filter((r) => permitidos.includes(r.status));
      }
      listaReservas.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
      copia.reservas = listaReservas.map((r) => ({ ...r }));
    }

    if (include?.avaliacoes) {
      let listaAvaliacoes = store.avaliacoes.filter((av) => av.espacoId === espaco.id);
      listaAvaliacoes.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
      if (include.avaliacoes.take) {
        listaAvaliacoes = listaAvaliacoes.slice(0, include.avaliacoes.take);
      }
      copia.avaliacoes = listaAvaliacoes.map((av) => ({ ...av }));
    }

    return copia;
  }

  function hidratarReserva(reserva, include) {
    if (!reserva) return null;
    const copia = { ...reserva };
    if (include?.espaco) {
      const espaco = store.espacos.find((e) => e.id === reserva.espacoId);
      copia.espaco = espaco
        ? {
            id: espaco.id,
            nome: espaco.nome,
            tipo: espaco.tipo,
            endereco: espaco.endereco,
            horarioFuncionamento: espaco.horarioFuncionamento,
          }
        : null;
    }
    return copia;
  }

  function filtrarReservaWhere(r, where = {}) {
    if (where.espacoId !== undefined && r.espacoId !== Number(where.espacoId)) return false;
    if (where.usuarioId !== undefined && r.usuarioId !== Number(where.usuarioId)) return false;
    if (where.status) {
      if (typeof where.status === 'string' && r.status !== where.status) return false;
      if (Array.isArray(where.status.in) && !where.status.in.includes(r.status)) return false;
    }
    if (where.emailUsuario?.contains) {
      const termo = String(where.emailUsuario.contains).toLowerCase();
      if (!String(r.emailUsuario || '').toLowerCase().includes(termo)) return false;
    }
    if (where.dataHoraFimPrevista?.lte) {
      const limite = new Date(where.dataHoraFimPrevista.lte);
      if (new Date(r.dataHoraFimPrevista) > limite) return false;
    }
    return true;
  }

  let filaTransacao = Promise.resolve();

  const apiMemoria = {
    async $queryRaw() {
      return [{ '?column?': 1 }];
    },
    async $disconnect() {
      return undefined;
    },
    async $transaction(fnOuOperacoes) {
      const executarIsolado = async () => {
        const snapshot = structuredClone(store);
        const txAninhado = {
          ...apiMemoria,
          async $transaction(fnInterna) {
            if (typeof fnInterna === 'function') {
              return fnInterna(txAninhado);
            }
            return Promise.all(fnInterna);
          },
        };
        try {
          if (typeof fnOuOperacoes === 'function') {
            return await fnOuOperacoes(txAninhado);
          }
          return await Promise.all(fnOuOperacoes);
        } catch (erro) {
          store = snapshot;
          throw erro;
        }
      };

      const proxima = filaTransacao.then(executarIsolado, executarIsolado);
      filaTransacao = proxima.catch(() => {});
      return proxima;
    },

    usuario: {
      async findUnique({ where, select } = {}) {
        let encontrado = null;
        if (where?.id !== undefined) {
          encontrado = store.usuarios.find((u) => u.id === Number(where.id)) || null;
        } else if (where?.email !== undefined) {
          const emailAlvo = String(where.email).trim().toLowerCase();
          encontrado =
            store.usuarios.find((u) => u.email.toLowerCase() === emailAlvo) || null;
        }
        if (!encontrado) return null;
        if (select) {
          const projetado = {};
          Object.keys(select).forEach((chave) => {
            if (select[chave]) projetado[chave] = encontrado[chave];
          });
          return projetado;
        }
        return { ...encontrado };
      },

      async findMany({ orderBy } = {}) {
        const lista = store.usuarios.map((u) => ({
          ...u,
          _count: {
            reservas: store.reservas.filter((r) => r.usuarioId === u.id).length,
          },
        }));
        if (orderBy?.criadoEm === 'desc') {
          lista.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
        } else {
          lista.sort((a, b) => a.id - b.id);
        }
        return lista;
      },

      async create({ data } = {}) {
        const emailNormalizado = String(data.email).trim().toLowerCase();
        const duplicado = store.usuarios.some(
          (u) => u.email.toLowerCase() === emailNormalizado
        );
        if (duplicado) {
          const err = new Error('Unique constraint failed on the fields: (`email`)');
          err.code = 'P2002';
          throw err;
        }
        const agora = new Date();
        const novo = {
          id: store.nextUsuarioId++,
          nome: data.nome,
          email: emailNormalizado,
          senhaHash: data.senhaHash,
          papel: data.papel || 'USUARIO',
          criadoEm: agora,
          atualizadoEm: agora,
        };
        store.usuarios.push(novo);
        return { ...novo };
      },

      async delete({ where } = {}) {
        const idNum = Number(where?.id);
        const idx = store.usuarios.findIndex((u) => u.id === idNum);
        if (idx === -1) throw new Error('Usuário não encontrado.');
        const [removido] = store.usuarios.splice(idx, 1);
        store.reservas = store.reservas.map((r) =>
          r.usuarioId === idNum ? { ...r, usuarioId: null } : r
        );
        store.avaliacoes = store.avaliacoes.map((av) =>
          av.usuarioId === idNum ? { ...av, usuarioId: null } : av
        );
        return { ...removido };
      },

      async deleteMany() {
        const count = store.usuarios.length;
        store.usuarios = [];
        store.nextUsuarioId = 1;
        return { count };
      },
    },

    espaco: {
      async findMany({ where = {}, include } = {}) {
        let lista = store.espacos.filter((esp) => {
          if (where.temTomadas !== undefined && esp.temTomadas !== where.temTomadas) return false;
          if (where.wifiRapido !== undefined && esp.wifiRapido !== where.wifiRapido) return false;
          if (where.consumoMinimo !== undefined && esp.consumoMinimo !== where.consumoMinimo) return false;
          if (where.tipo && esp.tipo !== where.tipo) return false;

          if (Array.isArray(where.OR) && where.OR.length > 0) {
            const bateAlgum = where.OR.some((cond) => {
              const campo = Object.keys(cond)[0];
              const termo = String(cond[campo]?.contains || '').toLowerCase();
              const valorAtual = String(esp[campo] || '').toLowerCase();
              return valorAtual.includes(termo);
            });
            if (!bateAlgum) return false;
          }
          return true;
        });

        lista.sort((a, b) => a.id - b.id);
        return lista.map((esp) => hidratarEspaco(esp, include));
      },

      async findUnique({ where, include } = {}) {
        const espaco = store.espacos.find((e) => e.id === Number(where?.id));
        return hidratarEspaco(espaco, include);
      },

      async create({ data, include } = {}) {
        const agora = new Date();
        const novo = {
          id: store.nextEspacoId++,
          nome: data.nome,
          tipo: data.tipo,
          endereco: data.endereco,
          descricao: data.descricao ?? null,
          capacidadeTotal: data.capacidadeTotal,
          temTomadas: Boolean(data.temTomadas),
          wifiRapido: Boolean(data.wifiRapido),
          nivelSilencioPadrao: data.nivelSilencioPadrao || 'SILENCIOSO',
          consumoMinimo: Boolean(data.consumoMinimo),
          valorConsumoMinimo: data.valorConsumoMinimo ?? null,
          horarioFuncionamento: data.horarioFuncionamento,
          criadoEm: agora,
          atualizadoEm: agora,
        };
        store.espacos.push(novo);

        if (Array.isArray(data.reservas?.create)) {
          data.reservas.create.forEach((r) => {
            store.reservas.push({
              id: store.nextReservaId++,
              espacoId: novo.id,
              usuarioId: r.usuarioId ?? null,
              nomeUsuario: r.nomeUsuario,
              emailUsuario: r.emailUsuario,
              identificadorAssento: r.identificadorAssento,
              duracaoHoras: r.duracaoHoras,
              status: r.status || 'ATIVA',
              dataHoraInicio: r.dataHoraInicio || agora,
              dataHoraFimPrevista: r.dataHoraFimPrevista,
              dataHoraCheckIn: r.dataHoraCheckIn || null,
              dataHoraCheckOut: r.dataHoraCheckOut || null,
              criadoEm: agora,
            });
          });
        }

        if (Array.isArray(data.avaliacoes?.create)) {
          data.avaliacoes.create.forEach((av) => {
            store.avaliacoes.push({
              id: store.nextAvaliacaoId++,
              espacoId: novo.id,
              usuarioId: av.usuarioId ?? null,
              autor: av.autor || 'Estudante Anônimo',
              nivelBarulhoReportado: av.nivelBarulhoReportado,
              percepcaoLotacao: av.percepcaoLotacao,
              tomadasDisponiveis: Boolean(av.tomadasDisponiveis),
              comentario: av.comentario ?? null,
              criadoEm: agora,
            });
          });
        }

        return hidratarEspaco(novo, include);
      },

      async update({ where, data, include } = {}) {
        const idx = store.espacos.findIndex((e) => e.id === Number(where?.id));
        if (idx === -1) throw new Error('Espaço não encontrado.');
        store.espacos[idx] = {
          ...store.espacos[idx],
          ...data,
          atualizadoEm: new Date(),
        };
        return hidratarEspaco(store.espacos[idx], include);
      },

      async delete({ where } = {}) {
        const idNum = Number(where?.id);
        const idx = store.espacos.findIndex((e) => e.id === idNum);
        if (idx === -1) throw new Error('Espaço não encontrado.');
        const [removido] = store.espacos.splice(idx, 1);
        store.reservas = store.reservas.filter((r) => r.espacoId !== idNum);
        store.avaliacoes = store.avaliacoes.filter((av) => av.espacoId !== idNum);
        return { ...removido };
      },

      async deleteMany() {
        const count = store.espacos.length;
        store.espacos = [];
        store.nextEspacoId = 1;
        return { count };
      },
    },

    reserva: {
      async findMany({ where = {}, include, take = 50 } = {}) {
        const lista = store.reservas.filter((r) => filtrarReservaWhere(r, where));
        lista.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
        return lista.slice(0, take).map((r) => hidratarReserva(r, include));
      },

      async findUnique({ where, include } = {}) {
        const reserva = store.reservas.find((r) => r.id === Number(where?.id));
        return hidratarReserva(reserva, include);
      },

      async create({ data, include } = {}) {
        const statusNovo = data.status || 'ATIVA';
        if (statusNovo === 'ATIVA' || statusNovo === 'EM_ANDAMENTO') {
          const assentoNormalizado = String(data.identificadorAssento || '')
            .trim()
            .toLowerCase();
          const conflito = store.reservas.some(
            (r) =>
              r.espacoId === data.espacoId &&
              (r.status === 'ATIVA' || r.status === 'EM_ANDAMENTO') &&
              String(r.identificadorAssento || '')
                .trim()
                .toLowerCase() === assentoNormalizado
          );
          if (conflito) {
            const err = new Error(
              'Unique constraint failed on the constraint: `idx_reservas_assento_ativo_unico`'
            );
            err.code = 'P2002';
            throw err;
          }
        }

        const nova = {
          id: store.nextReservaId++,
          espacoId: data.espacoId,
          usuarioId: data.usuarioId ?? null,
          nomeUsuario: data.nomeUsuario,
          emailUsuario: data.emailUsuario,
          identificadorAssento: data.identificadorAssento,
          duracaoHoras: data.duracaoHoras,
          status: statusNovo,
          dataHoraInicio: data.dataHoraInicio || new Date(),
          dataHoraFimPrevista: data.dataHoraFimPrevista,
          dataHoraCheckIn: data.dataHoraCheckIn || null,
          dataHoraCheckOut: data.dataHoraCheckOut || null,
          criadoEm: new Date(),
        };
        store.reservas.push(nova);
        return hidratarReserva(nova, include);
      },

      async update({ where, data, include } = {}) {
        const idx = store.reservas.findIndex((r) => r.id === Number(where?.id));
        if (idx === -1) throw new Error('Reserva não encontrada.');
        store.reservas[idx] = {
          ...store.reservas[idx],
          ...data,
        };
        return hidratarReserva(store.reservas[idx], include);
      },

      async updateMany({ where = {}, data = {} } = {}) {
        let count = 0;
        store.reservas = store.reservas.map((r) => {
          if (filtrarReservaWhere(r, where)) {
            count += 1;
            return { ...r, ...data };
          }
          return r;
        });
        return { count };
      },

      async delete({ where } = {}) {
        const idNum = Number(where?.id);
        const idx = store.reservas.findIndex((r) => r.id === idNum);
        if (idx === -1) throw new Error('Reserva não encontrada.');
        const [removida] = store.reservas.splice(idx, 1);
        return { ...removida };
      },

      async deleteMany() {
        const count = store.reservas.length;
        store.reservas = [];
        store.nextReservaId = 1;
        return { count };
      },
    },

    avaliacaoCrowdsourcing: {
      async findMany({ where = {}, take = 30 } = {}) {
        const lista = store.avaliacoes.filter((av) => {
          if (where.espacoId !== undefined && av.espacoId !== Number(where.espacoId)) return false;
          return true;
        });
        lista.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
        return lista.slice(0, take).map((av) => ({ ...av }));
      },

      async create({ data } = {}) {
        const nova = {
          id: store.nextAvaliacaoId++,
          espacoId: data.espacoId,
          usuarioId: data.usuarioId ?? null,
          autor: data.autor || 'Estudante Anônimo',
          nivelBarulhoReportado: data.nivelBarulhoReportado,
          percepcaoLotacao: data.percepcaoLotacao,
          tomadasDisponiveis: Boolean(data.tomadasDisponiveis),
          comentario: data.comentario ?? null,
          criadoEm: new Date(),
        };
        store.avaliacoes.push(nova);
        return { ...nova };
      },

      async delete({ where } = {}) {
        const idNum = Number(where?.id);
        const idx = store.avaliacoes.findIndex((av) => av.id === idNum);
        if (idx === -1) throw new Error('Avaliação não encontrada.');
        const [removida] = store.avaliacoes.splice(idx, 1);
        return { ...removida };
      },

      async deleteMany() {
        const count = store.avaliacoes.length;
        store.avaliacoes = [];
        store.nextAvaliacaoId = 1;
        return { count };
      },
    },
  };

  return apiMemoria;
}

module.exports = { criarBancoEmMemoria };
