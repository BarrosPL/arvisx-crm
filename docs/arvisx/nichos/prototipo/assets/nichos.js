/* Protótipo do instalador de modelos por segmento. JS clássico, sem build.
   Endereços: #/primeiros-passos · #/vix/implantacao · #/modelos (Configurar › Empresa › Modelos prontos) · #/modelos/<id> · #/modelos/<id>/instalar · #/modelos/<id>/instalado
   Parâmetros: ?tema=claro|escuro  &modal=conflito|desfazer|desfazer-tudo|editar|atualizar  &modo=leva|comigo|pramim */
(function () {
  var q = new URLSearchParams(location.search);
  var tema = q.get('tema') === 'escuro' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', tema);

  var I = function (n, c) { return window.icon(n, c || ''); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var marca = function (s) { return esc(s).replace(/\[(PREENCHER[^\]]*|[^\]]*\/[^\]]*)\]/g, '<span class="preencher">[$1]</span>'); };
  var P = function (id) { return window.PACOTES.filter(function (p) { return p.id === id; })[0]; };
  var link = function (h) { var s = new URLSearchParams(location.search); s.delete('modal'); var t = s.toString(); return (t ? '?' + t : '') + '#' + h; };
  var comModo = function (h, m) { var s = new URLSearchParams(location.search); s.delete('modal'); s.set('modo', m); return '?' + s.toString() + '#' + h; };
  var comModal = function (h, m) { var s = new URLSearchParams(location.search); s.set('modal', m); return '?' + s.toString() + '#' + h; };

  /* As peças de um modelo, na ordem em que o motor instala. */
  function pecas(p) {
    var etapas = p.funis.reduce(function (n, f) { return n + f.etapas.length; }, 0);
    return [
      { k: 'funis', nome: 'Funis e etapas', ico: 'funil', qtd: p.funis.length + ' funis · ' + etapas + ' etapas', tela: 'Funis' },
      { k: 'campos', nome: 'Campos do negócio', ico: 'list', qtd: p.campos.length + ' campos', tela: 'Funis › Campos' },
      { k: 'tags', nome: 'Tags', ico: 'tag', qtd: p.tags.length + ' tags', tela: 'Tags' },
      { k: 'respostas', nome: 'Respostas rápidas', ico: 'bolt', qtd: p.respostas.length + ' respostas', tela: 'Respostas rápidas' },
      { k: 'agendamentos', nome: 'Tipos de agendamento', ico: 'agenda', qtd: p.agendamentos.length + ' tipos', tela: 'Tipos de agendamento' },
      { k: 'produtos', nome: 'Produtos e serviços (sem preço)', ico: 'box', qtd: p.produtos.length ? p.produtos.length + ' itens' : 'vazio · o Vix pergunta', tela: 'Produtos' },
      { k: 'proposta', nome: 'Modelo de proposta', ico: 'propostas', qtd: '1 modelo', tela: 'Modelos de proposta' },
      { k: 'metas', nome: 'Metas', ico: 'target', qtd: p.metas.length + ' indicadores', tela: 'Meta de vendas' },
      { k: 'followups', nome: 'Follow-ups', ico: 'refresh', qtd: p.followups.length + ' réguas · desligadas', tela: 'Follow-ups' },
      { k: 'automacoes', nome: 'Automações', ico: 'zap', qtd: p.automacoes.length + ' regras · desligadas', tela: 'Automações' },
      { k: 'modelosWa', nome: 'Modelos do WhatsApp oficial', ico: 'mail', qtd: p.modelosWa.length + ' rascunhos', tela: 'Conexões › Modelos' },
      { k: 'equipe', nome: 'Equipe de IA pronta', ico: 'agentes', qtd: '4 agentes · em ensaio', tela: 'Equipe pronta' }
    ];
  }

  function corpoDaPeca(p, k) {
    switch (k) {
      case 'funis': return p.funis.map(function (f) { return '<div><b>' + esc(f.nome) + '</b><div class="etapas" style="margin-top:6px">' + f.etapas.map(function (e) { return '<span class="tag">' + esc(e) + '</span>'; }).join(I('right', 'icon--sm')) + '</div></div>'; }).join('');
      case 'campos': return p.campos.map(function (c) { return '<div class="linha-kv"><b>' + esc(c.rotulo) + '</b><span>' + esc(c.tipo) + (c.opcoes ? ': ' + esc(c.opcoes) : '') + (c.pede ? ' · <span class="preencher">vazio: o Vix pergunta ' + esc(c.pede) + '</span>' : '') + (c.alerta ? ' · <span class="tag tag--warning">gera alerta</span>' : '') + (c.obs ? ' · ' + esc(c.obs) : '') + '</span></div>'; }).join('');
      case 'tags': return '<div class="etapas">' + p.tags.map(function (t) { return '<span class="tag tag--gold">' + esc(t) + '</span>'; }).join('') + '</div>';
      case 'respostas': return p.respostas.map(function (r) { return '<div class="linha-kv"><span class="quick">' + esc(r.atalho) + '</span><span>' + marca(r.texto) + '</span></div>'; }).join('');
      case 'agendamentos': return p.agendamentos.map(function (a) { return '<div class="linha-kv"><b>' + esc(a.nome) + '</b><span><span class="preencher">duração e horário: você define</span>' + (a.obs ? ' · ' + esc(a.obs) : '') + '</span></div>'; }).join('');
      case 'produtos': return '<p style="margin:0"><span class="preencher">Vem vazio.</span> O Vix pergunta quais serviços vocês oferecem e cria cada um sem preço. O preço você completa quando quiser; sem preço, a IA diz que a equipe confirma o valor.</p>';
      case 'proposta': return '<b>' + esc(p.proposta.nome) + '</b><ol style="margin:0;padding-left:18px">' + p.proposta.secoes.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
      case 'metas': return '<ul style="margin:0;padding-left:18px">' + p.metas.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>';
      case 'followups': return p.followups.map(function (f) { return '<div class="linha-kv"><b>' + esc(f.nome) + '</b><span>' + esc(f.passos) + '</span></div>'; }).join('') + '<p class="mudo">Chegam desligados. Você liga cada régua quando a Equipe sair do ensaio.</p>';
      case 'automacoes': return p.automacoes.map(function (a) { return '<div class="linha-kv"><b>' + esc(a.quando) + '</b><span>' + esc(a.faz) + '</span></div>'; }).join('') + '<p class="mudo">Chegam desligadas. Nenhuma dispara antes de você ligar.</p>';
      case 'modelosWa': return p.modelosWa.map(function (m) { return '<div class="linha-kv"><b class="mono">' + esc(m.nome) + '<br><span class="tag" style="margin-top:4px">' + esc(m.categoria) + '</span></b><span>' + esc(m.corpo) + '</span></div>'; }).join('') + '<p class="mudo">Ficam como rascunho. Só vão para aprovação da Meta quando você conectar o número oficial e clicar em Enviar para aprovação.</p>';
      case 'equipe': return '<div class="linha-kv"><b>Perguntas de qualificação</b><span>' + p.equipe.perguntas.map(esc).join('<br>') + '</span></div><div class="linha-kv"><b>Quando chamar uma pessoa</b><span>' + p.equipe.humano.map(esc).join('<br>') + '</span></div><div class="linha-kv"><b>Regras do segmento</b><span>' + p.equipe.regras.map(esc).join('<br>') + '</span></div><p class="mudo">Os 4 agentes (Atendimento, Agendamento, Propostas, Recuperação) nascem em ensaio: só os telefones de teste falam com eles.</p>';
    }
    return '';
  }

  function nav(atual) {
    var logo = tema === 'dark' ? 'arvisx-crm-escuro.png' : 'arvisx-crm.png';
    var item = function (ic, t, atual, h) { return '<a class="nav__item" href="' + (h ? link(h) : '#') + '"' + (atual ? ' aria-current="page"' : '') + '>' + I(ic) + '<span>' + t + '</span></a>'; };
    return '<nav class="nav" aria-label="Menu">' +
      '<div class="nav__brand"><img src="assets/marca/' + logo + '" alt="ArvisX CRM"></div>' +
      '<button class="nav__org" type="button"><span class="avatar avatar--sm" style="--_c:#2E3A4F">PA</span><span><span class="nav__org-name">Ponte Atlântica Imigração</span><br><span class="nav__org-sub">Plano Growth</span></span></button>' +
      '<div class="nav__group">Atendimento</div>' + item('inbox', 'Conversas') + item('agenda', 'Agenda') +
      '<div class="nav__group">Vendas e CRM</div>' + item('funil', 'Funis') + item('contatos', 'Contatos') + item('propostas', 'Propostas') + item('check', 'Tarefas') +
      '<div class="nav__group">Configurar</div>' + item('building', 'Empresa', atual === 'empresa', '/modelos') + item('agentes', 'Agentes de IA') + item('bolt', 'Respostas rápidas') + item('tag', 'Tags') +
      '<a class="nav__vix" href="' + link('/vix/implantacao') + '"><span class="orbe"></span><span><b>Perguntar ao Vix</b><small>Seu assistente</small></span></a>' +
      '<div class="nav__spacer"></div>' +
      '<div class="nav__me"><span class="avatar avatar--sm" style="--_c:#4B5B7A">MC</span><span><b style="font-size:13px">Marta Costa</b><br><span class="nav__org-sub">Administradora</span></span></div></nav>';
  }

  function CR() { return '<span>Configurar</span>' + I('right', 'icon--sm') + '<span>Empresa</span>' + I('right', 'icon--sm') + '<a href="' + link('/modelos') + '">Modelos prontos</a>'; }
  function cartaoModelo(p) {
    var pc = pecas(p);
    return '<a class="card pk card--interactive" href="' + link('/modelos/' + p.id) + '">' +
      '<div class="pk__top"><span class="pk__ico">' + I(p.icone) + '</span><span><span class="pk__nome">' + esc(p.nome) + '</span><br><span class="pk__quem">' + esc(p.comoSeApresenta) + '</span></span></div>' +
      '<p class="pk__resumo">' + esc(p.resumo) + '</p>' +
      '<div class="pk__nums"><span class="tag">' + pc[0].qtd + '</span><span class="tag">' + pc[1].qtd + '</span><span class="tag">' + p.respostas.length + ' respostas rápidas</span><span class="tag tag--gold">4 agentes de IA</span></div>' +
      '<div class="pk__foot"><span>Versão ' + p.versao + '</span><span class="tag tag--warning">Em validação</span></div></a>';
  }

  /* ---------- (a) Configurar › Empresa › Modelos prontos ---------- */
  function telaLista() {
    var imig = P('imigracao');
    var outros = window.PACOTES.filter(function (p) { return p.id !== 'imigracao'; }).map(cartaoModelo).join('');
    var breve = window.OUTROS_RAMOS.map(function (o) { return '<div class="breve__item"><span>' + esc(o[0]) + '</span><span class="tag">' + o[1] + '</span></div>'; }).join('');
    return '<main class="main" id="conteudo"><div class="crumbs"><span>Configurar</span>' + I('right', 'icon--sm') + '<span>Empresa</span></div>' +
      '<div class="page-head"><div><h1>Empresa</h1><p>Dados, marca e os modelos prontos da Ponte Atlântica Imigração.</p></div></div>' +
      '<div class="tabs" role="tablist" style="margin-bottom:var(--s-6)"><a class="tabs__tab" href="#">Dados da empresa</a><a class="tabs__tab" href="#">Marca</a><a class="tabs__tab" aria-selected="true" href="' + link('/modelos') + '">Modelos prontos</a></div>' +
      '<div class="page-head" style="margin-bottom:var(--s-4)"><div><h2 style="font-size:var(--t-2xl)">Modelos prontos</h2><p>Comece com tudo configurado para o seu tipo de negócio.</p></div></div>' +
      '<section class="card" style="margin-bottom:var(--s-4)"><div class="card__body" style="display:flex;gap:var(--s-4);align-items:center;flex-wrap:wrap">' +
      '<span class="pk__ico">' + I(imig.icone) + '</span><div style="flex:1;min-width:240px"><div class="pk__nome">' + esc(imig.nome) + ' <span class="tag tag--success" style="margin-left:6px">Instalado</span></div><div class="mudo">Versão 1 · instalado por Marta Costa com o Vix em 22/12/2026 · 41 itens</div></div>' +
      '<a class="btn" href="' + link('/modelos/imigracao/instalado') + '">' + I('list', 'icon--sm') + '<span>Ver o que foi instalado</span></a>' +
      '<a class="btn" href="' + comModal('/modelos/imigracao/instalado', 'desfazer-tudo') + '">' + I('history', 'icon--sm') + '<span>Desfazer</span></a></div>' +
      '<div class="notice notice--gold" style="margin:0 var(--s-5) var(--s-5)">' + I('refresh') + '<div class="notice__body"><div class="notice__title">Versão 2 disponível</div>3 mudanças. Nada muda sem o seu clique, e o que você editou fica como está.</div><a class="btn btn--sm" href="' + comModal('/modelos', 'atualizar') + '">Ver o que muda</a></div></section>' +
      '<div class="notice" style="margin-bottom:var(--s-6)">' + I('info') + '<div class="notice__body">Incluído em todos os planos (Start, Growth e Scale). Instalar um modelo não muda o seu plano nem a sua cobrança.</div></div>' +
      '<h2 class="sec-title">Instalar outro modelo <small>dá para ter mais de um; o que já existe não é tocado</small></h2>' +
      '<div class="pk-grid">' + outros + '</div>' +
      '<h2 class="sec-title">Próximos segmentos <small>ainda sem modelo pronto; o Vix monta pelo que você contar</small></h2><div class="breve">' + breve + '</div></main>';
  }

  /* ---------- Entrada 1: Primeiros passos, passo "Qual é o seu negócio?" ---------- */
  function telaPrimeirosPassos() {
    var logo = tema === 'dark' ? 'arvisx-crm-escuro.png' : 'arvisx-crm.png';
    var passos = ['Qual é o seu negócio?', 'Seu negócio', 'O telefone dele', 'Sua loja', 'Treinar', 'Onde ele organiza', 'Ver ele atender', 'Quem trabalha com ele'];
    var st = passos.map(function (t, i) { return '<li class="ob-step' + (i === 0 ? ' is-cur' : '') + '"><span>' + (i + 1) + '</span>' + t + '</li>'; }).join('');
    var opc = window.PACOTES.map(function (p, i) {
      return '<label class="ob-op' + (i === 0 ? ' is-sel' : '') + '"><input type="radio" name="seg"' + (i === 0 ? ' checked' : '') + '><span class="pk__ico">' + I(p.icone) + '</span><span><b>' + esc(p.nome) + '</b><small>' + esc(p.comoSeApresenta) + '</small></span></label>';
    }).join('') + '<label class="ob-op"><input type="radio" name="seg"><span class="pk__ico">' + I('more') + '</span><span><b>Outro tipo de negócio</b><small>Sem modelo pronto: o Vix monta pelo que você contar</small></span></label>';
    var p = P('imigracao'), pc = pecas(p);
    var vem = pc.map(function (x) { return '<li>' + I('check', 'icon--sm') + '<span><b>' + x.nome + '</b> · ' + x.qtd + '</span></li>'; }).join('');
    return '<div class="pub"><header class="pub__top"><img src="assets/marca/' + logo + '" alt="ArvisX CRM"><span style="flex:1"></span><a class="btn btn--ghost btn--sm" href="#">' + I('left', 'icon--sm') + '<span>Ir para outra organização</span></a></header>' +
      '<main class="pub__main" id="conteudo"><div class="pub__box"><p class="mudo"><b>Ponte Atlântica Imigração</b></p>' +
      '<nav aria-label="Etapas da configuração"><ol class="ob-steps">' + st + '</ol></nav>' +
      '<div><h1 class="pub__title">Qual é o seu negócio?</h1><p class="mudo" style="margin-top:6px;font-size:var(--t-lg)">Comece com tudo configurado para o seu tipo de negócio. Você vê o que vem antes de instalar e pode desfazer depois.</p></div>' +
      '<section class="card card--pad"><div class="ob-grid">' + opc + '</div></section>' +
      '<section class="card"><div class="card__head"><h2 class="card__title">O que vem no modelo ' + esc(p.nome) + '</h2><a class="btn btn--sm btn--ghost" href="' + link('/modelos/imigracao') + '">Ver tudo</a></div><div class="card__body"><ul class="ob-vem">' + vem + '</ul>' +
      '<p class="mudo" style="margin-top:var(--s-3)">Tudo nasce desligado: os agentes em ensaio, follow-ups e automações parados. Nada fala com o seu cliente até você publicar.</p></div></section>' +
      '<div class="row-between"><span></span><span style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="#">Pular, monto do zero</a><a class="btn btn--primary" href="' + link('/modelos/imigracao/instalar') + '">' + I('sparkle', 'icon--sm') + '<span>Instalar com o Vix</span></a></span></div>' +
      '</div></main></div>';
  }

  /* ---------- Entrada 2: Vix › Implantação ---------- */
  function telaVixImplantacao() {
    var passos = [
      ['layers', 'Usar um modelo pronto', 'Funis, campos, respostas e a Equipe de IA para o seu tipo de negócio', '6 min', 'agora'],
      ['agentes', 'Criar o primeiro agente', 'Feito junto com o modelo pronto', '5 min', 'junto'],
      ['funil', 'Montar o funil', 'Feito junto com o modelo pronto', '2 min', 'junto'],
      ['conexoes', 'Conectar o WhatsApp ou outro canal', 'O número em que os clientes vão falar com você', '3 min', ''],
      ['send', 'Publicar o agente', 'O agente começa a responder os seus clientes', '1 min', '']
    ];
    var lista = passos.map(function (x) { return '<div class="passo' + (x[4] === 'agora' ? ' passo--agora-fixo' : '') + '"><span class="passo__st">' + I(x[0], 'icon--sm') + '</span><div class="passo__main"><div class="passo__nome">' + x[1] + '</div><div class="passo__sub">' + x[2] + '</div></div><div class="passo__fim">' + (x[4] === 'agora' ? '<span class="tag tag--gold">Agora</span>' : x[4] === 'junto' ? '<span class="tag">Vem no modelo</span>' : x[3]) + '</div></div>'; }).join('');
    var segs = window.PACOTES.map(function (p, i) { return '<button class="vchip" type="button" aria-pressed="' + (i === 0) + '">' + (i === 0 ? I('check', 'icon--sm') : '') + esc(p.nome) + '</button>'; }).join('') + '<button class="vchip" type="button" aria-pressed="false">Outro</button>';
    return '<main class="main" id="conteudo"><div class="page-head"><div><h1>Vix</h1><p>Assistente: conversas, implantação e resumo do dia.</p></div></div>' +
      '<div class="tabs" style="margin-bottom:var(--s-5)"><a class="tabs__tab" href="#">Conversas anteriores</a><a class="tabs__tab" aria-selected="true" href="#">Implantação</a><a class="tabs__tab" href="#">Resumo do dia</a></div>' +
      '<section class="card"><div class="card__head"><h2 class="card__title">Implantação · 0 de 3</h2><span class="mudo">Com um modelo pronto, os 2 passos seguintes vêm junto</span></div>' + lista + '</section></main>' +
      '<aside class="vix" aria-label="Vix"><div class="vix__head"><span class="orbe"></span><span style="flex:1"><b>Vix</b><small>Seu assistente no ArvisX</small></span><button class="btn btn--ghost btn--icon btn--sm" type="button" aria-label="Fechar">' + I('x', 'icon--sm') + '</button></div>' +
      '<div class="vix__corpo"><div class="vmissao"><div class="vmissao__head"><span class="orbe"></span><span style="flex:1"><b>Usar um modelo pronto</b><small>Comece com tudo configurado para o seu tipo de negócio</small></span><span class="tag tag--gold">Agora</span></div>' +
      '<div class="vmissao__modos"><a class="btn btn--sm" href="' + link('/modelos') + '">' + I('arrow', 'icon--sm') + '<span>Me leva até lá</span></a><a class="btn btn--sm is-on" href="' + link('/modelos/imigracao/instalar') + '">' + I('note', 'icon--sm') + '<span>Faz comigo</span></a><a class="btn btn--sm" href="' + link('/modelos/imigracao/instalar') + '&modo=pramim">' + I('sparkle', 'icon--sm') + '<span>Faz pra mim</span></a></div>' +
      '<div class="vfala" style="max-width:100%">Qual destes é o seu negócio? Te mostro o que vem antes de instalar.<div class="vchips" style="margin-top:8px">' + segs + '</div></div>' +
      '<ul class="nunca" style="margin-top:4px"><li><b>Me leva até lá:</b> abro Configurar › Empresa › Modelos prontos e acendo o botão.</li><li><b>Faz comigo:</b> pergunto o que é da sua empresa e você confirma cada parte.</li><li><b>Faz pra mim:</b> uso o seu cadastro e mostro tudo num cartão só.</li></ul></div></div>' +
      '<div class="vix__entrada"><input class="input" placeholder="Pergunte ou peça algo…" aria-label="Mensagem para o Vix"><button class="btn btn--primary btn--icon" type="button" aria-label="Enviar">' + I('send', 'icon--sm') + '</button></div></aside>';
  }

  /* ---------- (a) Detalhe ---------- */
  function telaDetalhe(p) {
    var lista = pecas(p).map(function (pc, i) {
      return '<details class="peca"' + (i < 2 ? ' open' : '') + '><summary>' + I(pc.ico) + '<span class="peca__nome">' + pc.nome + '</span><span class="peca__qtd">' + pc.qtd + '</span>' + I('down', 'chev icon--sm') + '</summary><div class="peca__corpo">' + corpoDaPeca(p, pc.k) + '</div></details>';
    }).join('');
    var portal = p.semPortal ? '<div class="notice">' + I('info') + '<div class="notice__body"><div class="notice__title">Não inclui portal do cliente nem envio de documentos</div>O acompanhamento do processo fica no funil Execução. Documentos continuam pelo canal seguro que a sua equipe já usa.</div></div>' : '';
    var pt = p.publico ? '<div class="notice">' + I('globe') + '<div class="notice__body"><div class="notice__title">Feito para Portugal</div>' + esc(p.publico) + '</div></div>' : '';
    var jaExiste = p.jaExiste ? '<div class="notice">' + I('refresh') + '<div class="notice__body">' + esc(p.jaExiste) + '</div></div>' : '';
    return '<main class="main" id="conteudo"><div class="crumbs">' + CR() + I('right', 'icon--sm') + '<span>' + esc(p.nome) + '</span></div>' +
      '<div class="page-head"><div><h1>' + esc(p.nome) + '</h1><p>' + esc(p.resumo) + '</p></div></div>' +
      '<div class="det"><div style="display:grid;gap:var(--s-4)">' +
      '<div class="notice notice--warning">' + I('alert') + '<div class="notice__body"><div class="notice__title">Versão ' + p.versao + ' em validação</div>Ainda não foi testada numa empresa real do segmento. Falta: ' + esc(p.revisao).toLowerCase() + '.</div></div>' + portal + pt + jaExiste +
      '<section class="card"><div class="card__head"><h2 class="card__title">O que vem no modelo</h2><span class="mudo">Toque para ver o conteúdo</span></div>' + lista + '</section></div>' +
      '<aside class="det__lado"><section class="card card--pad" style="display:grid;gap:var(--s-3)"><h2 class="card__title">Como instalar</h2>' +
      '<button class="modo" type="button"><b>' + I('arrow', 'icon--sm') + 'Me leva até lá</b><span>Você mesmo instala por esta tela. O Vix acende o próximo botão.</span></button>' +
      '<button class="modo is-sel" type="button"><b>' + I('note', 'icon--sm') + 'Faz comigo</b><span>O Vix pergunta o que é da sua empresa e você confirma cada parte.</span></button>' +
      '<button class="modo" type="button"><b>' + I('sparkle', 'icon--sm') + 'Faz pra mim</b><span>O Vix usa o seu cadastro, mostra tudo num cartão e você confirma uma vez.</span></button>' +
      '<a class="btn btn--primary btn--block btn--lg" href="' + link('/modelos/' + p.id + '/instalar') + '">Instalar com o Vix</a>' +
      '<p class="mudo">Leva cerca de 6 minutos. Nada do que você já tem é apagado ou renomeado.</p></section>' +
      '<section class="card card--pad" style="display:grid;gap:8px"><h3 style="font-size:var(--t-md)">O que o Vix nunca faz</h3><ul class="nunca"><li>Mandar mensagem, agendar ou enviar proposta para o seu cliente</li><li>Publicar os agentes ou ligar follow-ups e automações</li><li>Enviar modelos para a Meta sem o seu clique</li><li>Apagar ou renomear o que você já tem</li></ul></section></aside></div></main>';
  }

  /* ---------- (b) Instalação assistida ---------- */
  var ESTADO_COMIGO = { funis: 'feito', campos: 'feito', tags: 'conflito', respostas: 'feito', agendamentos: 'feito', produtos: 'espera' };
  function telaInstalar(p) {
    var pc = pecas(p);
    var modo = q.get('modo') || 'comigo';
    var ESTADO = modo === 'pramim' ? {} : ESTADO_COMIGO;
    var feitos = pc.filter(function (x) { return ESTADO[x.k] === 'feito'; }).length;
    var linhas = pc.map(function (x) {
      var st = ESTADO[x.k] || 'falta';
      var ic = st === 'feito' ? I('check', 'icon--sm') : st === 'conflito' ? I('alert', 'icon--sm') : st === 'espera' ? I('clock', 'icon--sm') : '';
      var sub = st === 'conflito' ? '1 tag com o mesmo nome já existe: "familia". Esperando a sua escolha.' : st === 'agora' ? 'Criando o modelo "' + esc(p.proposta.nome) + '"…' : st === 'espera' ? 'Esperando a sua resposta no Vix: quais serviços vocês oferecem.' : modo === 'pramim' ? x.qtd + ' · espera o seu clique em Instalar' : x.qtd;
      var fim = st === 'feito' ? 'Pronto' : st === 'conflito' ? '<a class="btn btn--sm" href="' + comModal('/modelos/' + p.id + '/instalar', 'conflito') + '">Resolver</a>' : st === 'agora' ? 'Agora' : st === 'espera' ? 'Sua vez' : 'Na fila';
      return '<div class="passo passo--' + st + '"><span class="passo__st">' + ic + '</span><div class="passo__main"><div class="passo__nome">' + x.nome + '</div><div class="passo__sub">' + sub + '</div></div><div class="passo__fim">' + fim + '</div></div>';
    }).join('');
    var mb = function (k, ic, t) { return '<button class="btn btn--sm' + (modo === k ? ' is-on' : '') + '" type="button">' + I(ic, 'icon--sm') + '<span>' + t + '</span></button>'; };
    var vixCorpo = modo === 'pramim' ? vixPraMim(p) : modo === 'leva' ? vixLeva(p) : vixComigo(p);
    return '<main class="main" id="conteudo"><div class="crumbs">' + CR() + I('right', 'icon--sm') + '<a href="' + link('/modelos/' + p.id) + '">' + esc(p.nome) + '</a>' + I('right', 'icon--sm') + '<span>Instalação</span></div>' +
      '<div class="page-head"><div><h1>Instalando: ' + esc(p.nome) + '</h1><p>Cada parte é instalada sozinha. Se uma parar, as outras continuam, e dá para retomar de onde parou.</p></div>' +
      '<div class="page-head__acoes"><button class="btn" type="button">' + I('pause', 'icon--sm') + '<span>Pausar</span></button></div></div>' +
      '<section class="card" style="margin-bottom:var(--s-5)"><div class="card__body prog-head"><b class="num" style="font:650 var(--t-2xl)/1 var(--f-display)">' + feitos + ' de ' + pc.length + '</b><div class="meter"><span style="width:' + Math.round(feitos / pc.length * 100) + '%"></span></div><span class="mudo">' + (feitos ? 'cerca de 3 min para terminar' : 'nada foi gravado ainda') + '</span></div></section>' +
      '<section class="card"><div class="card__head"><h2 class="card__title">Partes do modelo</h2><span class="mudo">Ordem da instalação</span></div>' + linhas + '</section>' +
      '<div class="notice" style="margin-top:var(--s-5)">' + I('shield') + '<div class="notice__body"><div class="notice__title">Tudo nasce desligado</div>Os agentes ficam em ensaio, follow-ups e automações desligados, modelos do WhatsApp como rascunho. Você liga cada coisa quando quiser.</div></div></main>' +
      '<aside class="vix" aria-label="Vix"><div class="vix__head"><span class="orbe"></span><span style="flex:1"><b>Vix</b><small>Instalando o modelo com você</small></span><button class="btn btn--ghost btn--icon btn--sm" type="button" aria-label="Fechar">' + I('x', 'icon--sm') + '</button></div>' +
      '<div class="vix__modos">' + mb('leva', 'arrow', 'Me leva') + mb('comigo', 'note', 'Faz comigo') + mb('pramim', 'sparkle', 'Faz pra mim') + '</div>' +
      '<div class="vix__corpo">' + vixCorpo + '</div>' +
      '<div class="vix__entrada"><input class="input" placeholder="Responda ou pergunte algo…" aria-label="Mensagem para o Vix"><button class="btn btn--primary btn--icon" type="button" aria-label="Enviar">' + I('send', 'icon--sm') + '</button></div></aside>';
  }
  function onde(t) { return '<div class="vonde">' + I('arrow') + '<span>Entra em: ' + esc(t) + '</span></div>'; }
  function vixComigo(p) {
    var g = window.PERGUNTAS_GERAIS;
    return '<div class="vfala">Vou montar o modelo de ' + esc(p.nome) + ' com você. São 6 perguntas rápidas; o que você não souber agora fica para depois.<div class="vonde">' + I('info') + '<span>Eu só configuro dentro do CRM. Não falo com os seus clientes.</span></div></div>' +
      '<div class="vfala">' + esc(g[0].pergunta) + onde(g[0].entra) + '</div><div class="vresp">Ponte Atlântica Imigração</div>' +
      '<div class="vfala">' + esc(g[1].pergunta) + onde(g[1].entra) + '</div><div class="vresp">Lisboa, e online para quem está no Brasil</div>' +
      '<div class="vfala">' + esc(g[2].pergunta) + onde(g[2].entra) + '</div><div class="vresp">Segunda a sexta, 9h às 18h</div>' +
      '<div class="vcartao"><div class="vcartao__head">' + I('tag', 'icon--sm') + 'Tags: 1 nome já existe</div><div class="vcartao__body"><span>Você já tem a tag <b>familia</b>, usada em 12 negócios. O modelo também usa "familia".</span><span>Proponho <b>usar a sua</b>: nada muda nos 12 negócios e a regra do modelo passa a olhar para ela.</span></div><div class="vcartao__foot"><button class="btn btn--sm" type="button">Outras opções</button><button class="btn btn--sm btn--primary" type="button">Usar a minha</button></div></div>' +
      '<div class="vfala">' + esc(p.perguntasVix[0].pergunta) + onde(p.perguntasVix[0].entra) + '</div><div class="vresp">Visto D7, autorização de residência, renovação, reagrupamento familiar, nacionalidade e pedido de NIF</div>' +
      '<div class="vcartao"><div class="vcartao__head">' + I('box', 'icon--sm') + 'Produtos: 6 serviços sem preço</div><div class="vcartao__body">Crio os 6 que você escreveu, sem preço, e eles viram as opções do campo "Tipo de pedido". O modelo não traz nenhum serviço pronto.</div><div class="vcartao__foot"><button class="btn btn--sm" type="button">Corrigir</button><button class="btn btn--sm btn--primary" type="button">Criar 6 serviços</button></div></div>';
  }
  function vixPraMim(p) {
    return '<div class="vfala">Peguei o que você contou no cadastro: <b>Ponte Atlântica Imigração</b>, Lisboa, segunda a sexta das 9h às 18h. Montei tudo num cartão só.</div>' +
      '<div class="vcartao"><div class="vcartao__head">' + I('sparkle', 'icon--sm') + 'Instalar ' + esc(p.nome) + ' (versão ' + p.versao + ')</div><div class="vcartao__body">' +
      pecas(p).map(function (x) { return '<span>' + I('check', 'icon--sm') + ' ' + x.nome + ': ' + x.qtd + '</span>'; }).join('').replace(/<svg/g, '<svg style="display:inline;vertical-align:-3px;color:var(--c-gold-ink)"') +
      '<span style="margin-top:6px;padding:8px;border-radius:8px;background:var(--c-warning-soft);color:var(--c-ink)"><b>Preciso da sua escolha:</b> você já tem a tag "familia" (12 negócios). Sugiro usar a sua. <a href="' + comModal('/modelos/' + p.id + '/instalar', 'conflito') + '">Escolher</a></span>' +
      '<span><b>Não toco em:</b> o funil "Vendas" que você já tem (31 negócios), as suas 9 respostas rápidas e as tags que já existem.</span>' +
      '<span><b>Fica para você:</b> os serviços que vocês oferecem, preços, duração de cada atendimento, os nomes da equipe e ligar o número oficial. O modelo não traz nada disso pronto.</span></div>' +
      '<div class="vcartao__foot"><button class="btn btn--sm" type="button">Ajustar antes</button><button class="btn btn--sm btn--primary" type="button">Instalar</button></div></div>' +
      '<div class="vonde">' + I('info') + '<span>Nada é gravado antes do seu clique em Instalar. Nome repetido eu sempre pergunto.</span></div>';
  }
  function vixLeva(p) {
    return '<div class="vfala">Você instala por esta tela e eu vou acendendo o próximo botão.</div>' +
      '<div class="vcartao"><div class="vcartao__head">' + I('arrow', 'icon--sm') + 'Passo 3 de 12 · Tags</div><div class="vcartao__body"><span>1. Abra "Resolver" na linha das Tags</span><span><b>2. Escolha o que fazer com a tag "familia"</b></span><span>3. Clique em Continuar</span></div><div class="vcartao__foot"><button class="btn btn--sm" type="button">Travei aqui</button></div></div>';
  }

  /* ---------- (c) Revisão: o que foi instalado ---------- */
  function telaInstalado(p) {
    var R = [
      ['Funis e etapas', [['Funil "Processos · Vendas"', '7 etapas', 'Criado'], ['Funil "Processos · Execução"', '5 etapas', 'Criado']]],
      ['Campos do negócio', [['10 campos nos dois funis', 'Prazo crítico gera alerta', 'Criado']]],
      ['Tags', [['7 tags', 'urgente-prazo, nomade-digital, renovacao…', 'Criado'], ['familia', 'já existia, usada em 12 negócios', 'Já era sua']]],
      ['Respostas rápidas', [['/servicos, /prazos, /taxas', '/servicos com [PREENCHER]', 'Criado'], ['/docs', 'você já tinha um /docs', 'Criado como /docs-imigracao']]],
      ['Tipos de agendamento', [['Consulta de avaliação online', 'duração: você disse 45 min ao Vix', 'Criado'], ['Consulta presencial', 'duração: você disse 60 min ao Vix', 'Criado'], ['Reunião de entrega de documentos', 'você mudou a duração para 20 min', 'Editado por você'], ['Chamada de acompanhamento', 'sem duração ainda', 'Criado']]],
      ['Produtos e serviços', [['6 serviços sem preço', 'os que você informou ao Vix', 'Criado']]],
      ['Outras partes', [['Modelo "Proposta de serviço de imigração"', '', 'Criado'], ['4 metas', '', 'Criado'], ['4 réguas de follow-up', 'desligadas', 'Criado'], ['4 automações', 'desligadas', 'Criado'], ['4 modelos do WhatsApp', 'rascunho, não enviados à Meta', 'Criado'], ['Equipe de IA pronta', '4 agentes em ensaio', 'Criado']]]
    ];
    var badge = function (s) { var c = s === 'Criado' ? 'tag--success' : s === 'Já era sua' ? '' : s === 'Editado por você' ? 'tag--info' : 'tag--warning'; return '<span class="tag ' + c + '">' + s + '</span>'; };
    var acao = function (s) { return s === 'Já era sua' ? '<span class="mudo">Não sai</span>' : s === 'Editado por você' ? '<a class="btn btn--sm" href="' + comModal('/modelos/' + p.id + '/instalado', 'desfazer') + '">Desfazer</a>' : '<button class="btn btn--sm btn--ghost" type="button">Desfazer</button>'; };
    var corpo = R.map(function (g) { return '<tr class="grupo"><td colspan="4">' + g[0] + '</td></tr>' + g[1].map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="mudo">' + esc(r[1]) + '</td><td>' + badge(r[2]) + '</td><td>' + acao(r[2]) + '</td></tr>'; }).join(''); }).join('');
    return '<main class="main" id="conteudo"><div class="crumbs">' + CR() + I('right', 'icon--sm') + '<a href="' + link('/modelos/' + p.id) + '">' + esc(p.nome) + '</a>' + I('right', 'icon--sm') + '<span>O que foi instalado</span></div>' +
      '<div class="page-head"><div><h1>O que foi instalado</h1><p>' + esc(p.nome) + ', versão ' + p.versao + ', instalado por Marta Costa com o Vix em 22/12/2026 às 15:42.</p></div>' +
      '<div class="page-head__acoes"><a class="btn" href="' + comModal('/modelos/' + p.id + '/instalado', 'desfazer-tudo') + '">' + I('history', 'icon--sm') + '<span>Desfazer o modelo</span></a><a class="btn btn--primary" href="#">' + I('play', 'icon--sm') + '<span>Ver a IA atender</span></a></div></div>' +
      '<div class="resumo-n"><div class="card"><b class="num">41</b><span>itens criados</span></div><div class="card"><b class="num">1</b><span>já era sua, foi reaproveitada</span></div><div class="card"><b class="num">1</b><span>criada com outro nome</span></div><div class="card"><b class="num">1</b><span>editada por você depois</span></div></div>' +
      '<div class="notice notice--gold" style="margin-bottom:var(--s-5)">' + I('sparkle') + '<div class="notice__body"><div class="notice__title">Falta o que é só seu</div>Preços dos 6 serviços, a duração da Chamada de acompanhamento e 3 respostas com <span class="preencher">[PREENCHER]</span>. Enquanto não preencher, a IA diz que a equipe confirma. <a href="#">Completar agora</a></div></div>' +
      '<div class="table-wrap"><table class="tb"><thead><tr><th>Item</th><th>Detalhe</th><th>Situação</th><th></th></tr></thead><tbody>' + corpo + '</tbody></table></div></main>';
  }

  /* ---------- Modais pequenos ---------- */
  function modal() {
    var m = q.get('modal'); if (!m) return '';
    var w = function (titulo, desc, corpo, pe) { return '<div class="overlay overlay--fixo" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="modal"><div class="modal__head"><div style="flex:1"><h2 class="modal__title" id="mt">' + titulo + '</h2><p class="modal__desc">' + desc + '</p></div><button class="btn btn--ghost btn--icon btn--sm" aria-label="Fechar">' + I('x', 'icon--sm') + '</button></div><div class="modal__body">' + corpo + '</div><div class="modal__foot">' + pe + '</div></div></div>'; };
    var op = function (sel, t, s) { return '<label class="opcao' + (sel ? ' is-sel' : '') + '"><input type="radio" name="o"' + (sel ? ' checked' : '') + '><span><b>' + t + '</b><small>' + s + '</small></span></label>'; };
    if (m === 'conflito') return w('A tag "familia" já existe', 'Você usa essa tag em 12 negócios. O que fazemos com a do modelo?', op(true, 'Usar a minha', 'Nada muda nos seus negócios. A regra do modelo passa a usar a sua tag.') + op(false, 'Criar com outro nome', 'Cria "familia-imigracao". A sua continua igual.') + op(false, 'Não instalar esta tag', 'As regras do modelo que usam a tag ficam sem ela.'), '<button class="btn">Cancelar</button><button class="btn btn--primary">Continuar</button>');
    if (m === 'desfazer') return w('Desfazer "Reunião de entrega de documentos"?', 'Você mudou este tipo de agendamento depois da instalação (duração de 30 para 20 min).', '<div class="notice notice--warning">' + I('alert') + '<div class="notice__body">Ele tem 2 agendamentos marcados. Ao desfazer, o tipo é <b>arquivado</b>: os 2 agendamentos continuam na agenda, só não dá para marcar novos.</div></div>', '<button class="btn">Manter</button><button class="btn btn--danger">Arquivar o tipo</button>');
    if (m === 'desfazer-tudo') return w('Desfazer o modelo Imigração e vistos?', 'Tiramos o que o modelo criou. Os dados da sua empresa ficam.', '<div style="display:grid;gap:8px"><b>Sai</b><span class="mudo">Respostas rápidas, tags sem uso, modelos do WhatsApp em rascunho, follow-ups e automações (já desligados), metas e produtos sem venda.</span><b>Fica arquivado, sem apagar</b><span class="mudo">Funis e etapas com negócios dentro (31), campos com valores preenchidos, tipos de agendamento com horários marcados e os 4 agentes (você reativa quando quiser).</span><b>Nunca sai</b><span class="mudo">Contatos, conversas, negócios, agendamentos e tudo que já era seu antes do modelo, inclusive a tag "familia".</span><div class="notice" style="margin-top:6px">' + I('lock') + '<div class="notice__body">Só o dono da conta desfaz o modelo inteiro. Marta Costa é a dona desta conta. O Vix não faz isso por você.</div></div><label style="display:grid;gap:6px;margin-top:4px"><span>Digite <b>DESFAZER</b> para confirmar</span><input class="input" placeholder="DESFAZER"></label></div>', '<button class="btn">Cancelar</button><button class="btn btn--danger">Desfazer o modelo</button>');
    if (m === 'atualizar') return w('Atualizar Imigração e vistos para a versão 2?', 'Só muda o que você ainda não editou. Nada acontece sem o seu clique.', '<div style="display:grid;gap:10px"><div class="linha-kv"><span class="tag tag--success">Novo</span><span>Resposta rápida <span class="quick">/renovacao</span></span></div><div class="linha-kv"><span class="tag tag--info">Atualiza</span><span>Modelo do WhatsApp <span class="mono">renovacao_proxima</span>: texto mais curto (você não tinha mexido)</span></div><div class="linha-kv"><span class="tag">Fica como está</span><span>Reunião de entrega de documentos: você mudou para 20 min. <a href="#">Ver a diferença</a></span></div></div>', '<button class="btn">Agora não</button><button class="btn btn--primary">Atualizar</button>');
    if (m === 'editar') return w('Ajustar antes de instalar', 'Respostas rápidas · /taxas', '<div class="field"><label class="field__label" for="a">Atalho</label><input class="input" id="a" value="/taxas"></div><div class="field"><label class="field__label" for="t">Texto</label><textarea class="textarea" id="t">Os honorários do nosso serviço e as taxas do Estado são valores diferentes. Te envio a proposta com tudo separado.</textarea><span class="field__hint">O que você mudar aqui conta como seu: atualizações do modelo não mexem mais neste texto.</span></div>', '<button class="btn">Cancelar</button><button class="btn btn--primary">Salvar</button>');
    return '';
  }

  function render() {
    var h = (location.hash || '#/modelos').replace(/^#/, '').split('/').filter(Boolean);
    var root = document.getElementById('root');
    if (h[0] === 'primeiros-passos') { root.innerHTML = telaPrimeirosPassos() + modal(); return; }
    if (h[0] === 'vix') { root.innerHTML = '<div class="shell shell--vix">' + nav('') + telaVixImplantacao() + '</div>' + modal(); return; }
    var p = h[1] ? P(h[1]) : null;
    var vix = p && h[2] === 'instalar';
    var tela = !p ? telaLista() : h[2] === 'instalar' ? telaInstalar(p) : h[2] === 'instalado' ? telaInstalado(p) : telaDetalhe(p);
    root.innerHTML = '<div class="shell' + (vix ? ' shell--vix' : '') + '">' + nav('empresa') + tela + '</div>' + modal();
    var desce = function () { var vc = document.querySelector('.vix__corpo'); if (vc) vc.scrollTop = vc.scrollHeight; };
    desce(); setTimeout(desce, 300); window.addEventListener('load', desce); if (document.fonts) document.fonts.ready.then(desce);
  }
  window.addEventListener('hashchange', render);
  document.addEventListener('DOMContentLoaded', render);
  document.addEventListener('click', function (e) {
    var c = e.target.closest('.vchip'); if (c) { c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); }
    var m = e.target.closest('.modo'); if (m) { [].forEach.call(document.querySelectorAll('.modo'), function (x) { x.classList.remove('is-sel'); }); m.classList.add('is-sel'); }
  });
})();
