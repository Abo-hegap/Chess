(function () {
  var ID = 'mini-chess';
  var old = document.getElementById(ID);
  if (old) { old.remove(); return; }

  var CHESS = 'https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js';
  var SF = 'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js';
  var VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  var G = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  var RATE = {
    brilliant: ['!!', '#1baca6', 'رائعة'],
    best: ['★', '#81b64c', 'الأفضل'],
    excellent: ['!', '#96bc4b', 'ممتازة'],
    good: ['✓', '#a3a3a3', 'جيدة'],
    inaccuracy: ['?!', '#f7c631', 'غير دقيقة'],
    mistake: ['?', '#e58f2a', 'خطأ'],
    blunder: ['??', '#ca3431', 'خطأ فادح']
  };

  function load(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    });
  }

  (window.Chess ? Promise.resolve() : load(CHESS)).then(run).catch(function () {
    alert('تعذر التحميل. ممكن الموقع بيمنع السكربتات الخارجية.');
  });

  function run() {
    var game = new Chess();
    var sel = null, flipped = false, last = null, badge = null, msg = '';
    var cache = {}, queue = Promise.resolve();

    // ---------- المحرك ----------
    var worker = new Worker(URL.createObjectURL(
      new Blob(['importScripts("' + SF + '")'], { type: 'application/javascript' })));
    var cur = null;
    worker.onmessage = function (e) {
      var l = String(e.data), m;
      if (!cur) return;
      if ((m = l.match(/score (cp|mate) (-?\d+)/))) {
        cur.score = m[1] === 'cp' ? +m[2] : (m[2] > 0 ? 1000 : -1000);
      }
      if ((m = l.match(/^bestmove (\S+)/))) { var c = cur; cur = null; c.done({ score: c.score, best: m[1] }); }
    };
    worker.postMessage('uci');

    function ev(fen) {
      if (cache[fen]) return cache[fen];
      var g = new Chess(fen);
      if (g.game_over()) {
        return (cache[fen] = Promise.resolve({ score: g.in_checkmate() ? -1000 : 0, best: null }));
      }
      return (cache[fen] = queue = queue.then(function () {
        return new Promise(function (done) {
          cur = { score: 0, done: done };
          worker.postMessage('position fen ' + fen);
          worker.postMessage('go depth 10');
        });
      }));
    }

    function grade(before, after, mv, fenAfter) {
      var loss = before.score + after.score; // من وجهة نظر اللاعب
      var g = new Chess(fenAfter);
      var moved = VAL[mv.piece], got = mv.captured ? VAL[mv.captured] : 0;
      var sac = false;
      if (moved >= 3 && moved - got >= 2) {
        sac = g.moves({ verbose: true }).some(function (m) {
          return m.to === mv.to && m.captured && VAL[m.piece] < moved;
        });
      }
      if (sac && loss <= 15 && -after.score > -80) return 'brilliant';
      if (loss <= 8) return 'best';
      if (loss <= 30) return 'excellent';
      if (loss <= 70) return 'good';
      if (loss <= 130) return 'inaccuracy';
      if (loss <= 260) return 'mistake';
      return 'blunder';
    }

    // ---------- الواجهة ----------
    var host = document.createElement('div');
    host.id = ID;
    host.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:2147483647';
    document.body.appendChild(host);
    var sh = host.attachShadow({ mode: 'open' });
    sh.innerHTML =
      '<style>' +
      '.w{width:256px;background:#262421;color:#eee;border-radius:8px;font:13px Tahoma,sans-serif;direction:rtl;box-shadow:0 4px 14px #0009;overflow:hidden}' +
      '.bar{display:flex;gap:4px;align-items:center;padding:4px 8px;background:#1b1a18;cursor:move;user-select:none}' +
      '.bar b{flex:1;font-weight:400}' +
      'button{background:#3a3835;color:#eee;border:0;border-radius:5px;padding:3px 8px;cursor:pointer;font-size:13px}' +
      'button:hover{background:#4a4743}' +
      '.bd{display:grid;grid-template-columns:repeat(8,32px);grid-template-rows:repeat(8,32px);direction:ltr}' +
      '.s{position:relative;display:flex;align-items:center;justify-content:center;font-size:25px;line-height:1;cursor:pointer}' +
      '.l{background:#ebecd0}.d{background:#779556}' +
      '.s.w1{color:#fff;text-shadow:0 0 2px #000,0 0 2px #000,0 0 1px #000}.s.b1{color:#111}' +
      '.sel{box-shadow:inset 0 0 0 3px #f7c631}.lm{background:#f5f682!important}.ht{box-shadow:inset 0 0 0 3px #2196f3}' +
      '.bg{position:absolute;top:-1px;right:-1px;min-width:14px;height:14px;border-radius:7px;color:#fff;font:700 9px/14px Arial;text-align:center;z-index:2;direction:ltr}' +
      '.st{padding:5px 8px;text-align:center;min-height:18px}' +
      '.ct{display:flex;gap:4px;padding:0 6px 6px}.ct button{flex:1}' +
      '.mini{width:40px;height:40px;border-radius:50%;background:#262421;color:#fff;font-size:22px;display:none;padding:0;box-shadow:0 2px 8px #0009}' +
      '</style>' +
      '<div class="w" id="w"><div class="bar" id="bar"><b>♟ شطرنج</b>' +
      '<button id="fl" title="قلب الرقعة">⇅</button><button id="mn" title="تصغير">–</button><button id="x" title="إغلاق">✕</button></div>' +
      '<div class="bd" id="bd"></div><div class="st" id="st"></div>' +
      '<div class="ct"><button id="ht">تلميح</button><button id="un">تراجع</button><button id="rs">جديدة</button></div></div>' +
      '<button class="mini" id="mi">♟</button>';

    var $ = function (i) { return sh.getElementById(i); };
    var hint = null;

    function render() {
      var bd = $('bd'), b = game.board();
      bd.innerHTML = '';
      for (var i = 0; i < 8; i++) for (var j = 0; j < 8; j++) {
        var r = flipped ? 7 - i : i, c = flipped ? 7 - j : j;
        var sq = 'abcdefgh'[c] + (8 - r), p = b[r][c];
        var d = document.createElement('div');
        d.className = 's ' + ((r + c) % 2 ? 'd' : 'l') + (p ? (p.color === 'w' ? ' w1' : ' b1') : '');
        if (last && (last.from === sq || last.to === sq)) d.className += ' lm';
        if (sel === sq) d.className += ' sel';
        if (hint && (hint.slice(0, 2) === sq || hint.slice(2, 4) === sq)) d.className += ' ht';
        if (p) d.textContent = G[p.type];
        if (badge && last && last.to === sq) {
          var bg = document.createElement('span');
          bg.className = 'bg'; bg.textContent = RATE[badge][0]; bg.style.background = RATE[badge][1];
          d.appendChild(bg);
        }
        d.onclick = (function (s) { return function () { click(s); }; })(sq);
        bd.appendChild(d);
      }
      var t = game.in_checkmate() ? 'كش مات! فاز ' + (game.turn() === 'w' ? 'الأسود' : 'الأبيض')
        : game.in_draw() ? 'تعادل'
        : (game.turn() === 'w' ? 'دور الأبيض' : 'دور الأسود') + (game.in_check() ? ' (كش)' : '');
      $('st').textContent = t + (msg ? ' | ' + msg : '');
    }

    function click(sq) {
      if (game.game_over()) return;
      if (sel) {
        var ok = game.moves({ square: sel, verbose: true }).some(function (m) { return m.to === sq; });
        if (ok) return play(sel, sq);
      }
      var p = game.get(sq);
      sel = p && p.color === game.turn() ? sq : null;
      render();
    }

    function play(from, to) {
      var fenBefore = game.fen();
      var mv = game.move({ from: from, to: to, promotion: 'q' });
      var fenAfter = game.fen();
      var token = game.history().length;
      sel = null; hint = null; last = mv; badge = null; msg = '...';
      render();
      Promise.all([ev(fenBefore), ev(fenAfter)]).then(function (r) {
        if (game.history().length !== token) return; // تغيّر الوضع (تراجع)
        badge = grade(r[0], r[1], mv, fenAfter);
        msg = RATE[badge][0] + ' ' + RATE[badge][2];
        render();
      });
    }

    $('fl').onclick = function () { flipped = !flipped; render(); };
    $('ht').onclick = function () {
      if (game.game_over()) return;
      msg = 'بفكر...'; render();
      ev(game.fen()).then(function (r) { hint = r.best; msg = ''; render(); });
    };
    $('un').onclick = function () { game.undo(); last = badge = sel = hint = null; msg = ''; render(); };
    $('rs').onclick = function () { game.reset(); last = badge = sel = hint = null; msg = ''; render(); };
    $('x').onclick = function () { worker.terminate(); host.remove(); };
    $('mn').onclick = function () { $('w').style.display = 'none'; $('mi').style.display = 'block'; };
    $('mi').onclick = function () { if (!dragged) { $('w').style.display = 'block'; $('mi').style.display = 'none'; } };

    // ---------- سحب النافذة ----------
    var drag = null, dragged = false;
    function startDrag(e) {
      if (e.target.tagName === 'BUTTON' && e.target.id !== 'mi') return;
      var r = host.getBoundingClientRect();
      drag = { x: e.clientX - r.left, y: e.clientY - r.top }; dragged = false;
      host.style.right = host.style.bottom = 'auto';
      host.style.left = r.left + 'px'; host.style.top = r.top + 'px';
    }
    $('bar').onmousedown = startDrag;
    $('mi').onmousedown = startDrag;
    document.addEventListener('mousemove', function (e) {
      if (!drag) return;
      dragged = true;
      host.style.left = e.clientX - drag.x + 'px';
      host.style.top = e.clientY - drag.y + 'px';
    });
    document.addEventListener('mouseup', function () { drag = null; setTimeout(function () { dragged = false; }, 0); });

    render();
    ev(game.fen()); // تسخين المحرك وتقييم البداية
  }
})();
