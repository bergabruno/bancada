// Navegação da bancada: casinha (trilha), lab anterior e próximo lab.
// Carregado depois do motor.js em labs/<id>/index.html; usa window.TRILHA (../../trilha.js).
// Não altera o motor: só acrescenta botões ao topo e um cartão na tela Progresso.
(function () {
  var T = window.TRILHA, tema = window.TEMA;
  if (!T || !tema) return;
  var HOME = '../../';
  var labs = [];
  T.forEach(function (m) { m[2].forEach(function (l) { if (l[1]) labs.push({ nome: l[0], id: l[1], mod: m[0] }); }); });
  var m = location.pathname.match(/\/labs\/([^\/]+)\/?/);
  var id = m ? decodeURIComponent(m[1]) : tema.id;
  var i = labs.findIndex(function (l) { return l.id === id; });
  if (i < 0) i = labs.findIndex(function (l) { return l.id === tema.id; });
  var prev = i > 0 ? labs[i - 1] : null, next = i >= 0 && i < labs.length - 1 ? labs[i + 1] : null;
  var url = function (l) { return '../' + encodeURIComponent(l.id) + '/'; };

  function a(cls, href, txt, label) {
    var e = document.createElement('a');
    e.className = 'bnav ' + cls; e.href = href; e.textContent = txt;
    e.setAttribute('aria-label', label); e.title = label;
    return e;
  }
  function header() {
    var bar = document.querySelector('#top .bar');
    if (!bar || bar.querySelector('.bnav')) return;
    bar.insertBefore(a('home', HOME, '⌂', 'Voltar para a trilha'), bar.firstChild);
    var theme = document.getElementById('themeBtn');
    var box = document.createElement('span'); box.className = 'bnav-pn';
    box.appendChild(prev ? a('prev', url(prev), '‹', 'Lab anterior: ' + prev.nome) : a('prev off', HOME, '‹', 'Início da trilha'));
    box.appendChild(next ? a('next', url(next), '›', 'Próximo lab: ' + next.nome) : a('next off', HOME, '›', 'Fim da trilha: voltar'));
    bar.insertBefore(box, theme || null);
  }
  function card() {
    var view = document.getElementById('view');
    if (!view || (location.hash || '').slice(1) !== 'progresso' || view.querySelector('.bnav-card')) return;
    var c = document.createElement('div'); c.className = 'bnav-card';
    var pos = document.createElement('p'); pos.className = 'bnav-pos';
    pos.textContent = i >= 0 ? 'Lab ' + (i + 1) + ' de ' + labs.length + ' prontos na trilha' : 'Trilha de labs';
    c.appendChild(pos);
    if (next) { var n = a('go', url(next), 'Próximo lab: ' + next.nome + ' →', 'Próximo lab: ' + next.nome); c.appendChild(n); }
    c.appendChild(a('back', HOME, '⌂ Voltar para a trilha', 'Voltar para a trilha'));
    view.appendChild(c);
  }
  function tick() { header(); card(); }
  tick();
  new MutationObserver(tick).observe(document.getElementById('app') || document.body, { childList: true, subtree: true });
  addEventListener('hashchange', function () { setTimeout(tick, 0); });
})();
