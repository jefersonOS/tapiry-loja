/* Loja Tapiry: vitrine, sacola e pedido pelo WhatsApp.
   Os dados vêm de dados.js (window.TAPIRY_DADOS), gerado pelo sistema de estoque. */
(function () {
  'use strict';

  var D = window.TAPIRY_DADOS;
  var $ = function (id) { return document.getElementById(id); };
  if (!D || !Array.isArray(D.modelos)) { $('falha').hidden = false; return; }

  var moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var CORES = {
    'Branca': '#F7F7F2', 'Preta': '#1C1C1C', 'Verde': '#2E8B4A', 'Verde-escuro': '#1F4D36',
    'Verde-escuro com verde-cana': '#1F4D36', 'Amarelo-claro': '#F6E58D', 'Amarelo-queimado': '#D99A1E',
    'Amarela': '#F2C811', 'Creme/Bege': '#E6D8BC', 'Azul-escuro/Marinho': '#1E2B4F', 'Marrom': '#5B3A26',
    'Rosa': '#F2A0BE', 'Rosa-escuro': '#C2477A', 'Cinza': '#9A9E9C'
  };
  var ORDEM = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG'];
  var MODELAGENS = ['Camiseta', 'Baby Look', 'Cropped', 'Infantil'];
  var CHAVE = 'tapiry-sacola';

  var estado = { colecao: '', modelagem: '', tamanho: '', busca: '' };
  var sacola = {};
  var porSku = {};
  D.modelos.forEach(function (m) {
    m.variacoes.forEach(function (v) { porSku[v.sku] = { modelo: m, variacao: v }; });
  });

  /* ------------------------------------------------------------ utilidades */
  function el(tag, atributos, filhos) {
    var e = document.createElement(tag);
    Object.keys(atributos || {}).forEach(function (k) {
      if (k === 'texto') e.textContent = atributos[k];
      else if (k === 'classe') e.className = atributos[k];
      else e.setAttribute(k, atributos[k]);
    });
    (filhos || []).forEach(function (f) { if (f) e.appendChild(f); });
    return e;
  }
  function semAcento(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function posicao(tamanho) {
    var i = ORDEM.indexOf(tamanho);
    return i >= 0 ? i : 100 + (parseInt(tamanho, 10) || 0);
  }
  function rotuloTamanho(t) { return ORDEM.indexOf(t) >= 0 ? t : String(t).toLowerCase(); }
  function nomeDaPeca(m, v) {
    var prefixo = v.modelagem === 'Camiseta' ? 'Camiseta ' : v.modelagem + ' ';
    return prefixo + m.estampa;
  }
  var tempoRecado;
  function recado(texto) {
    var r = $('recado');
    r.textContent = texto;
    r.hidden = false;
    clearTimeout(tempoRecado);
    tempoRecado = setTimeout(function () { r.hidden = true; }, 2400);
  }

  /* ---------------------------------------------------------------- sacola */
  function lerSacola() {
    try {
      var salvo = JSON.parse(localStorage.getItem(CHAVE) || '{}');
      Object.keys(salvo).forEach(function (sku) {
        var item = porSku[sku];
        var qtd = Math.min(parseInt(salvo[sku], 10) || 0, item ? item.variacao.estoque : 0);
        if (qtd > 0) sacola[sku] = qtd;
      });
    } catch (erro) { /* sem armazenamento: a sacola vale só enquanto a página está aberta */ }
  }
  function guardarSacola() {
    try { localStorage.setItem(CHAVE, JSON.stringify(sacola)); } catch (erro) { /* idem */ }
  }
  function totais() {
    var pecas = 0, valor = 0;
    Object.keys(sacola).forEach(function (sku) {
      pecas += sacola[sku];
      valor += sacola[sku] * porSku[sku].variacao.preco;
    });
    return { pecas: pecas, valor: Math.round(valor * 100) / 100 };
  }
  function mudar(sku, delta) {
    var item = porSku[sku];
    if (!item) return;
    var nova = (sacola[sku] || 0) + delta;
    if (nova > item.variacao.estoque) {
      recado(item.variacao.estoque === 1 ? 'Só temos 1 unidade dessa peça.' : 'Só temos ' + item.variacao.estoque + ' unidades dessa peça.');
      return;
    }
    if (nova <= 0) delete sacola[sku]; else sacola[sku] = nova;
    guardarSacola();
    if (delta > 0) recado(nomeDaPeca(item.modelo, item.variacao) + ' ' + rotuloTamanho(item.variacao.tamanho) + ' na sacola.');
    desenharVitrine();
    desenharSacola();
  }

  /* --------------------------------------------------------------- filtros */
  function pilulas(idGrupo, chave, opcoes) {
    var grupo = $(idGrupo);
    opcoes.forEach(function (par) {
      var b = el('button', { classe: 'filtro', type: 'button', texto: par[1], 'aria-pressed': par[0] === '' ? 'true' : 'false' });
      b.addEventListener('click', function () {
        estado[chave] = par[0];
        Array.prototype.forEach.call(grupo.querySelectorAll('button'), function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
        desenharVitrine();
      });
      grupo.appendChild(b);
    });
  }
  function montarFiltros() {
    var colecoes = [], modelagens = {}, tamanhos = {};
    D.modelos.forEach(function (m) {
      if (colecoes.indexOf(m.colecao) < 0) colecoes.push(m.colecao);
      m.variacoes.forEach(function (v) { modelagens[v.modelagem] = true; tamanhos[v.tamanho] = true; });
    });
    pilulas('filtro-colecao', 'colecao', [['', 'Todas']].concat(colecoes.map(function (c) { return [c, c]; })));
    pilulas('filtro-modelagem', 'modelagem', [['', 'Todas']].concat(
      MODELAGENS.filter(function (m) { return modelagens[m]; }).map(function (m) { return [m, m]; })));
    var seletor = $('filtro-tamanho');
    Object.keys(tamanhos).sort(function (a, b) { return posicao(a) - posicao(b); }).forEach(function (t) {
      seletor.appendChild(el('option', { value: t, texto: rotuloTamanho(t) }));
    });
    seletor.addEventListener('change', function () { estado.tamanho = seletor.value; desenharVitrine(); });
    $('busca').addEventListener('input', function () { estado.busca = semAcento($('busca').value.trim()); desenharVitrine(); });
  }
  function serve(v) {
    return (!estado.modelagem || v.modelagem === estado.modelagem) && (!estado.tamanho || v.tamanho === estado.tamanho);
  }
  function bate(m) {
    if (estado.colecao && m.colecao !== estado.colecao) return false;
    if (estado.busca && semAcento(m.estampa + ' ' + m.cor + ' ' + m.n).indexOf(estado.busca) < 0) return false;
    return m.variacoes.some(serve);
  }

  /* --------------------------------------------------------------- vitrine */
  function cartao(m) {
    var precos = m.variacoes.map(function (v) { return v.preco; });
    var menor = Math.min.apply(null, precos), varia = Math.max.apply(null, precos) !== menor;
    var palco = el('div', { classe: 'palco' }, [
      m.foto ? el('img', { src: m.foto, alt: 'Camiseta ' + m.estampa + ', ' + m.cor, loading: 'lazy', width: '640', height: '640' }) : null,
      el('span', { classe: 'numero', texto: 'Nº ' + String(m.n).padStart(2, '0') }),
      m.variacoes.some(function (v) { return v.modelagem === 'Cropped'; }) ? el('span', { classe: 'selo', texto: 'Cropped' }) : null
    ]);
    var bolinha = el('span', { classe: 'bolinha' });
    bolinha.style.background = CORES[m.cor] || '#B9BDB6';
    var preco = el('div', { classe: 'preco' });
    if (varia) preco.appendChild(el('small', { texto: 'a partir de ' }));
    preco.appendChild(document.createTextNode(moeda.format(menor)));

    var tamanhos = el('div', { classe: 'tamanhos' });
    MODELAGENS.forEach(function (nome) {
      var lista = m.variacoes.filter(function (v) { return v.modelagem === nome; })
        .sort(function (a, b) { return posicao(a.tamanho) - posicao(b.tamanho); });
      if (!lista.length) return;
      var titulo = el('em', { texto: nome === 'Camiseta' ? 'Adulto' : nome });
      if (varia) titulo.appendChild(el('b', { texto: moeda.format(lista[0].preco) }));
      var grupo = el('div', { classe: 'tamanhos-grupo' }, [titulo]);
      lista.forEach(function (v) {
        var qtd = sacola[v.sku] || 0;
        var botao = el('button', {
          classe: 'tam' + (qtd ? ' na-sacola' : ''), type: 'button', texto: rotuloTamanho(v.tamanho),
          'aria-label': 'Adicionar ' + nomeDaPeca(m, v) + ', tamanho ' + rotuloTamanho(v.tamanho) + (qtd ? ' (' + qtd + ' na sacola)' : '')
        });
        if (qtd) botao.appendChild(el('i', { texto: String(qtd) }));
        botao.addEventListener('click', function () { mudar(v.sku, 1); });
        grupo.appendChild(botao);
      });
      tamanhos.appendChild(grupo);
    });

    return el('article', { classe: 'cartao', id: 'modelo-' + m.n }, [
      palco,
      el('div', { classe: 'info' }, [
        el('h3', { texto: m.estampa }),
        el('div', { classe: 'cor' }, [bolinha, el('span', { texto: m.cor })]),
        preco,
        tamanhos
      ])
    ]);
  }
  function desenharVitrine() {
    var lista = D.modelos.filter(bate);
    var vitrine = $('vitrine');
    var rolagem = window.scrollY;
    vitrine.replaceChildren();
    var colecoes = [];
    lista.forEach(function (m) { if (colecoes.indexOf(m.colecao) < 0) colecoes.push(m.colecao); });
    colecoes.forEach(function (c) {
      var daColecao = lista.filter(function (m) { return m.colecao === c; });
      var titulo = el('h2', { classe: 'secao-titulo', texto: c });
      titulo.appendChild(el('span', { texto: daColecao.length + (daColecao.length === 1 ? ' modelo' : ' modelos') }));
      vitrine.appendChild(el('section', {}, [titulo, el('div', { classe: 'grade' }, daColecao.map(cartao))]));
    });
    $('sem-resultado').hidden = lista.length > 0;
    $('contagem').textContent = lista.length + (lista.length === 1 ? ' modelo' : ' modelos') + ' · toque no tamanho para pôr na sacola';
    window.scrollTo(0, rolagem);
  }

  /* -------------------------------------------------------- sacola na tela */
  function mensagem() {
    var t = totais();
    var linhas = ['Olá! Quero fazer um pedido na Tapiry:', ''];
    Object.keys(sacola).forEach(function (sku) {
      var item = porSku[sku], v = item.variacao;
      linhas.push(sacola[sku] + 'x ' + nomeDaPeca(item.modelo, v) + ', ' + item.modelo.cor + ', tam. ' + rotuloTamanho(v.tamanho) +
        ' (' + sku + ') - ' + moeda.format(sacola[sku] * v.preco));
    });
    linhas.push('', 'Total das peças: ' + moeda.format(t.valor));
    var nome = $('nome').value.trim();
    if (nome) linhas.push('Nome: ' + nome);
    var entrega = document.querySelector('input[name="entrega"]:checked');
    if (entrega) linhas.push('Recebimento: ' + entrega.value);
    var obs = $('obs').value.trim();
    if (obs) linhas.push('Obs.: ' + obs);
    return linhas.join('\n');
  }
  function atualizarEnvio() {
    var t = totais(), enviar = $('enviar'), aviso = $('aviso-envio');
    var numero = D.loja && D.loja.whatsapp;
    var falta = '';
    if (!numero) falta = 'O WhatsApp da loja ainda não foi configurado.';
    else if (!t.pecas) falta = 'Adicione ao menos uma peça.';
    else if (!$('nome').value.trim()) falta = 'Escreva seu nome para enviar o pedido.';
    aviso.className = 'aviso' + (!numero ? ' erro' : '');
    if (falta) {
      enviar.removeAttribute('href');
      enviar.setAttribute('aria-disabled', 'true');
      aviso.textContent = falta;
    } else {
      enviar.href = 'https://wa.me/' + numero + '?text=' + encodeURIComponent(mensagem());
      enviar.setAttribute('aria-disabled', 'false');
      aviso.textContent = 'O WhatsApp abre com o pedido escrito. É só enviar.';
    }
  }
  function desenharSacola() {
    var t = totais(), itens = $('itens');
    itens.replaceChildren();
    Object.keys(sacola).forEach(function (sku) {
      var item = porSku[sku], m = item.modelo, v = item.variacao, qtd = sacola[sku];
      var menos = el('button', { type: 'button', texto: '−', 'aria-label': 'Tirar uma unidade' });
      var mais = el('button', { type: 'button', texto: '+', 'aria-label': 'Adicionar uma unidade' });
      if (qtd >= v.estoque) mais.disabled = true;
      menos.addEventListener('click', function () { mudar(sku, -1); });
      mais.addEventListener('click', function () { mudar(sku, 1); });
      itens.appendChild(el('li', { classe: 'item' }, [
        m.foto ? el('img', { src: m.foto, alt: '', width: '56', height: '56' }) : el('span', {}),
        el('div', {}, [
          el('div', { classe: 'item-nome', texto: nomeDaPeca(m, v) }),
          el('div', { classe: 'item-detalhe', texto: m.cor + ' · tam. ' + rotuloTamanho(v.tamanho) + ' · ' + moeda.format(v.preco) })
        ]),
        el('div', { classe: 'item-lado' }, [
          el('span', { classe: 'item-preco', texto: moeda.format(qtd * v.preco) }),
          el('span', { classe: 'passo' }, [menos, el('span', { texto: String(qtd) }), mais])
        ])
      ]));
    });
    $('sacola-vazia').hidden = t.pecas > 0;
    $('sacola-total').textContent = moeda.format(t.valor);
    $('sacola-qtd').textContent = String(t.pecas);
    $('sacola-total-botao').textContent = moeda.format(t.valor);
    $('abre-sacola').hidden = t.pecas === 0 || !$('sacola').hidden;
    atualizarEnvio();
  }
  function abrirSacola(aberta) {
    $('sacola').hidden = !aberta;
    $('fundo').hidden = !aberta;
    $('abre-sacola').setAttribute('aria-expanded', aberta ? 'true' : 'false');
    document.body.style.overflow = aberta ? 'hidden' : '';
    desenharSacola();
    if (aberta) $('fecha-sacola').focus(); else if (!$('abre-sacola').hidden) $('abre-sacola').focus();
  }

  /* ---------------------------------------------------------------- rodapé */
  function rodape() {
    var loja = D.loja || {};
    $('rodape-entrega').textContent = loja.aviso_entrega || '';
    var empresa = [loja.razao_social, loja.cnpj ? 'CNPJ ' + loja.cnpj : '', loja.endereco || loja.cidade].filter(Boolean).join(' · ');
    $('rodape-empresa').textContent = empresa ? 'Tapiry é marca de ' + empresa + '.' : '';
    if (D.gerado_em) {
      var d = String(D.gerado_em);
      $('rodape-data').textContent = 'Estoque atualizado em ' + d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) + ' às ' + d.slice(11, 16) + '.';
    }
  }

  /* ---------------------------------------------------------------- início */
  lerSacola();
  montarFiltros();
  rodape();
  desenharVitrine();
  desenharSacola();
  $('abre-sacola').addEventListener('click', function () { abrirSacola(true); });
  $('fecha-sacola').addEventListener('click', function () { abrirSacola(false); });
  $('fundo').addEventListener('click', function () { abrirSacola(false); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('sacola').hidden) abrirSacola(false); });
  $('pedido').addEventListener('submit', function (ev) { ev.preventDefault(); });
  ['nome', 'obs'].forEach(function (id) { $(id).addEventListener('input', atualizarEnvio); });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="entrega"]'), function (r) { r.addEventListener('change', atualizarEnvio); });
})();
