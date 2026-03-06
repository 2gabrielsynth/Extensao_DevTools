'use strict';

// ─── STATE ────────────────────────────────────────────────────
var reqs   = [];
var sel    = {};
var filter = 'all';
var sf     = 'timestamp';
var sa     = false;
var folder = 'devexport';

// ─── SINALIZA PRONTO PARA O devtools.js ──────────────────────
window.PANEL_READY = true;

// ─── ENTRY POINT — chamado pelo devtools.js ───────────────────
window.receiveEntry = function(entry) {
  if (entry.__nav) {
    document.getElementById('purl').textContent = trunc(entry.url, 70);
    return;
  }
  entry.category = classify(entry);
  reqs.push(entry);
  counts();
  render();
};

// ─── INIT ────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function() {
  // Carrega configurações salvas
  chrome.storage.local.get(['folder'], function(d) {
    if (d.folder) { folder = d.folder; document.getElementById('fv').textContent = folder; }
  });

  // URL da página inspecionada
  try {
    chrome.devtools.inspectedWindow.eval('location.href', function(u) {
      if (u) document.getElementById('purl').textContent = trunc(u, 70);
    });
  } catch(e) {}

  showEmpty();
  bindEvents();
  initUrlTooltip();
});

function bindEvents() {
  // Pills de filtro
  document.querySelectorAll('.pill').forEach(function(p) {
    p.addEventListener('click', function() { filt(p.id.replace('pill-', '')); });
  });

  // Cabeçalhos de ordenação
  document.querySelectorAll('th[data-sort]').forEach(function(th) {
    th.addEventListener('click', function() { srt(th.dataset.sort); });
  });

  // Busca
  document.getElementById('sq').addEventListener('input', render);

  // Checkboxes de selecionar tudo
  document.getElementById('chk-all').addEventListener('change', function() { selAll(this.checked); });
  document.getElementById('chk-head').addEventListener('change', function() { selAll(this.checked); });

  // Botões de ação
  document.getElementById('btn-assets').addEventListener('click', captureAssets);
  document.getElementById('btn-clear').addEventListener('click', clearAll);
  document.getElementById('btn-export').addEventListener('click', toggleExp);
  document.getElementById('ep-close').addEventListener('click', toggleExp);
  document.getElementById('btn-folder').addEventListener('click', chgFolder);

  // Opções de exportação
  document.querySelectorAll('.eo[data-mode]').forEach(function(el) {
    el.addEventListener('click', function() { doExport(el.dataset.mode); });
  });
}

// ─── CLASSIFY ─────────────────────────────────────────────────
function classify(r) {
  var u = (r.url || '').toLowerCase().split('?')[0];
  var m = (r.mimeType || '').toLowerCase();

  if (m.indexOf('html') >= 0)                                         return 'html';
  if (m.indexOf('css') >= 0)                                          return 'css';
  if (m.indexOf('javascript') >= 0 || m.indexOf('ecmascript') >= 0)  return 'js';
  if (m.indexOf('json') >= 0 || m.indexOf('graphql') >= 0)           return 'api';
  if (m.indexOf('xml') >= 0)                                          return 'api';
  if (m.indexOf('image/') === 0 || m.indexOf('svg') >= 0)            return 'img';
  if (m.indexOf('font') >= 0 || m.indexOf('woff') >= 0)              return 'font';

  if (/\.(html?|php|asp)(\?|$)/.test(u))                    return 'html';
  if (/\.css(\?|$)/.test(u))                                return 'css';
  if (/\.(js|mjs|jsx|ts)(\?|$)/.test(u))                   return 'js';
  if (/\.(jpe?g|png|gif|webp|svg|ico|avif)(\?|$)/.test(u)) return 'img';
  if (/\.(woff2?|ttf|otf|eot)(\?|$)/.test(u))              return 'font';
  if (/\.(json|xml)(\?|$)/.test(u))                         return 'api';
  if (/\/(api|graphql|rest|v\d+)\//i.test(u))               return 'api';

  return 'other';
}

// ─── RENDER ───────────────────────────────────────────────────
function render() {
  var q = document.getElementById('sq').value.toLowerCase();
  var rows = reqs.filter(function(r) {
    if (filter !== 'all' && r.category !== filter) return false;
    if (q &&
        r.url.toLowerCase().indexOf(q) < 0 &&
        (r.category || '').indexOf(q) < 0 &&
        String(r.statusCode || '').indexOf(q) < 0 &&
        (r.method || '').toLowerCase().indexOf(q) < 0) return false;
    return true;
  });

  rows.sort(function(a, b) {
    var va = a[sf] != null ? a[sf] : '';
    var vb = b[sf] != null ? b[sf] : '';
    if (typeof va === 'string') { va = va.toLowerCase(); vb = String(vb || '').toLowerCase(); }
    return sa ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1);
  });

  if (!rows.length) { showEmpty(); return; }

  var TYPE_CLS  = { html:'th', css:'tc', js:'tj', api:'ti', img:'tm', font:'tf', other:'to' };
  var METH_CLS  = { GET:'mg', POST:'mp', PUT:'mu', DELETE:'md2', PATCH:'mx' };
  var tbody = document.getElementById('tb');
  var html  = '';

  rows.forEach(function(r) {
    var isSelected = !!sel[r.id];
    var sc  = r.statusCode;
    var scc = !sc ? 'sna' : sc < 300 ? 'sok' : sc < 400 ? 'srd' : 'ser';
    var mt  = (r.method || 'GET').toUpperCase();
    var cat = r.category || 'other';
    var ms  = r.time > 0 ? r.time + 'ms' : '—';
    var sz  = r.bodySize > 0 ? fmtSz(r.bodySize) : '—';
    var sid = 'row-' + r.id.replace(/[^a-zA-Z0-9]/g, '_');

    html += '<tr class="' + (isSelected ? 'sel' : '') + '" data-id="' + esc(r.id) + '">' +
      '<td style="text-align:center"><input type="checkbox" class="rowchk"' + (isSelected ? ' checked' : '') + '></td>' +
      '<td><span class="tbadge ' + (TYPE_CLS[cat] || 'to') + '">' + cat.toUpperCase() + '</span></td>' +
      '<td><span class="mb ' + (METH_CLS[mt] || 'mx') + '">' + mt + '</span></td>' +
      '<td class="' + scc + '">' + (sc || '—') + '</td>' +
      '<td class="ucell" data-url="' + esc(r.url) + '" title="Clique direito para copiar">' + trunc(r.url, 75) + '</td>' +
      '<td class="dim">' + ms + '</td>' +
      '<td class="dim">' + sz + '</td>' +
      '</tr>';
  });

  tbody.innerHTML = html;

  // Bind click events nas linhas
  tbody.querySelectorAll('tr').forEach(function(tr) {
    tr.addEventListener('click', function(e) {
      // Ignora clique na célula de URL — abre o tooltip em vez de selecionar
      if (e.target.classList.contains('ucell') || e.target.closest('.ucell')) return;
      var id = tr.dataset.id;
      if (sel[id]) delete sel[id]; else sel[id] = true;
      updateSelInfo();
      render();
    });
    tr.querySelector('.rowchk').addEventListener('click', function(e) {
      e.stopPropagation();
      var id = tr.dataset.id;
      if (sel[id]) delete sel[id]; else sel[id] = true;
      updateSelInfo();
      render();
    });
    // Clique na URL abre tooltip com URL completa + botão copiar
    var ucell = tr.querySelector('.ucell');
    if (ucell) {
      ucell.addEventListener('click', function(e) {
        e.stopPropagation();
        showUrlTooltip(ucell.dataset.url, e);
      });
    }
  });

  updateSelInfo();
}

// ─── URL TOOLTIP ─────────────────────────────────────────────
function initUrlTooltip() {
  var tt = document.createElement('div');
  tt.id = 'url-tooltip';
  tt.style.cssText = [
    'display:none', 'position:fixed', 'z-index:9999',
    'background:#1c1c2e', 'border:1px solid #7c6aff',
    'border-radius:8px', 'padding:10px 12px',
    'box-shadow:0 4px 24px #00000099',
    'max-width:600px', 'min-width:260px',
    'font-family:JetBrains Mono,monospace', 'font-size:11px'
  ].join(';');

  var urlText = document.createElement('div');
  urlText.id  = 'url-tooltip-text';
  urlText.style.cssText = 'color:#e2e2f0;word-break:break-all;line-height:1.6;margin-bottom:8px';
  tt.appendChild(urlText);

  var copyBtn = document.createElement('button');
  copyBtn.textContent = '📋 Copiar URL';
  copyBtn.style.cssText = [
    'background:#7c6aff', 'color:#fff', 'border:none',
    'border-radius:4px', 'padding:4px 10px',
    'font-family:inherit', 'font-size:11px',
    'font-weight:700', 'cursor:pointer', 'width:100%'
  ].join(';');
  copyBtn.addEventListener('click', function() {
    var url = urlText.textContent;
    navigator.clipboard.writeText(url).then(function() {
      copyBtn.textContent = '✅ Copiado!';
      setTimeout(function() { copyBtn.textContent = '📋 Copiar URL'; }, 1500);
    });
  });
  tt.appendChild(copyBtn);
  document.body.appendChild(tt);

  // Fecha ao clicar fora
  document.addEventListener('click', function(e) {
    if (!tt.contains(e.target)) tt.style.display = 'none';
  });
}

function showUrlTooltip(url, e) {
  var tt = document.getElementById('url-tooltip');
  if (!tt) return;
  document.getElementById('url-tooltip-text').textContent = url;

  // Posiciona próximo ao clique, mas sem sair da tela
  var x = e.clientX, y = e.clientY;
  tt.style.display = 'block';
  var w = tt.offsetWidth, h = tt.offsetHeight;
  var vw = window.innerWidth, vh = window.innerHeight;
  tt.style.left = Math.min(x, vw - w - 10) + 'px';
  tt.style.top  = (y + h + 10 > vh ? y - h - 8 : y + 8) + 'px';
}

function showEmpty() {
  document.getElementById('tb').innerHTML =
    '<tr><td colspan="7">' +
    '<div class="empty">' +
    '<div class="eico">🔬</div>' +
    '<div class="etxt">Nenhuma requisição ainda.<br>' +
    '<strong>Recarregue a página (F5)</strong> com este painel aberto<br>' +
    'para capturar desde o início.<br>' +
    '<span>Novas requisições aparecem automaticamente.</span>' +
    '</div></div></td></tr>';
}

// ─── COUNTS ───────────────────────────────────────────────────
function counts() {
  var c = { all:reqs.length, html:0, css:0, js:0, api:0, img:0, font:0, other:0 };
  reqs.forEach(function(r) {
    if (c[r.category] !== undefined) c[r.category]++;
    else c.other++;
  });
  Object.keys(c).forEach(function(k) {
    var el = document.getElementById('n-' + k);
    if (el) el.textContent = c[k];
  });
}

// ─── FILTER / SORT ────────────────────────────────────────────
function filt(f) {
  filter = f;
  document.querySelectorAll('.pill').forEach(function(p) { p.classList.remove('on'); });
  var pill = document.getElementById('pill-' + f);
  if (pill) pill.classList.add('on');
  render();
}

function srt(f) {
  sa = sf === f ? !sa : true;
  sf = f;
  render();
}

// ─── SELECTION ────────────────────────────────────────────────
function selAll(checked) {
  var q = document.getElementById('sq').value.toLowerCase();
  reqs.filter(function(r) {
    return (filter === 'all' || r.category === filter) &&
           (!q || r.url.toLowerCase().indexOf(q) >= 0);
  }).forEach(function(r) {
    if (checked) sel[r.id] = true; else delete sel[r.id];
  });
  updateSelInfo();
  render();
}

function updateSelInfo() {
  document.getElementById('si').textContent = Object.keys(sel).length + ' selecionados';
}

// ─── CLEAR ────────────────────────────────────────────────────
function clearAll() {
  if (!confirm('Limpar tudo?')) return;
  reqs = []; sel = {}; counts(); showEmpty();
  document.getElementById('si').textContent = '0 selecionados';
}

// ─── CAPTURE ASSETS ───────────────────────────────────────────
function captureAssets() {
  chrome.devtools.inspectedWindow.getResources(function(resources) {
    var pending = resources.length;
    if (!pending) return;
    resources.forEach(function(res) {
      var already = reqs.some(function(r) { return r.url === res.url; });
      if (already) { pending--; if (!pending) { counts(); render(); } return; }
      res.getContent(function(content, enc) {
        var entry = {
          id: 'a:' + res.url + ':' + Date.now(),
          url: res.url, method: 'GET',
          mimeType: res.type || '', statusCode: 200,
          timestamp: Date.now(), time: -1,
          bodySize: content ? content.length : -1,
          body: enc === 'base64' ? null : (content || null),
          requestHeaders: [], responseHeaders: []
        };
        entry.category = classify(entry);
        reqs.push(entry);
        pending--;
        if (!pending) { counts(); render(); }
      });
    });
  });
}

// ─── EXPORT ───────────────────────────────────────────────────
function toggleExp() {
  document.getElementById('ep').classList.toggle('on');
}

function doExport(mode) {
  document.getElementById('ep').classList.remove('on');
  var items = reqs.filter(function(r) { return !!sel[r.id]; });
  if (!items.length) { alert('Selecione ao menos um item.'); return; }
  prog(10);

  var files = [];
  var zipName = folder + '_export.zip';

  if (mode === 'json') {
    files.push({ name: 'requests.json', data: JSON.stringify(items.map(cleanEntry), null, 2) });

  } else if (mode === 'har') {
    files.push({ name: 'export.har', data: JSON.stringify(toHAR(items), null, 2) });

  } else if (mode === 'markdown') {
    files.push({ name: 'report.md', data: toMD(items) });

  } else if (mode === 'curl') {
    files.push({ name: 'requests.sh', data: items.map(toCurl).join('\n\n') });

  } else if (mode === 'organized') {
    var usedNames = {};

    items.forEach(function(r) {
      var filePath = urlToPath(r.url, r.category);

      // Evita colisão de nomes
      if (usedNames[filePath]) {
        usedNames[filePath]++;
        var dot = filePath.lastIndexOf('.');
        filePath = dot >= 0
          ? filePath.slice(0, dot) + '_' + usedNames[filePath] + filePath.slice(dot)
          : filePath + '_' + usedNames[filePath];
      } else {
        usedNames[filePath] = 1;
      }

      files.push({
        name: filePath,
        data: r.body || ('// sem conteúdo capturado\n// URL: ' + r.url)
      });
    });

    // Manifesto com detalhes de todas as requisições
    files.push({ name: '_manifest.json', data: JSON.stringify(items.map(cleanEntry), null, 2) });
    files.push({ name: '_report.md',     data: toMD(items) });
  }

  prog(60);

  if (!files.length) { prog(-1); return; }

  dlZip(zipName, files);
  prog(100);
  setTimeout(function() { prog(-1); }, 800);
}

// ─── EXPORT HELPERS ───────────────────────────────────────────
function cleanEntry(r) {
  return {
    url: r.url, category: r.category, method: r.method,
    statusCode: r.statusCode, mimeType: r.mimeType,
    time: r.time, bodySize: r.bodySize,
    requestHeaders: r.requestHeaders,
    responseHeaders: r.responseHeaders,
    body: r.body || null
  };
}

function toHAR(items) {
  return {
    log: {
      version: '1.2',
      creator: { name: 'DevTools Exporter', version: '3.0' },
      entries: items.map(function(r) {
        return {
          startedDateTime: new Date(r.timestamp || Date.now()).toISOString(),
          time: r.time || 0,
          request: { method: r.method || 'GET', url: r.url, httpVersion: 'HTTP/1.1',
            headers: r.requestHeaders || [], queryString: [], cookies: [],
            headersSize: -1, bodySize: -1 },
          response: { status: r.statusCode || 0, statusText: '', httpVersion: 'HTTP/1.1',
            headers: r.responseHeaders || [], cookies: [],
            content: { size: r.bodySize || -1, mimeType: r.mimeType || '', text: r.body || '' },
            redirectURL: '', headersSize: -1, bodySize: r.bodySize || -1 },
          cache: {}, timings: { send: 0, wait: r.time || 0, receive: 0 }
        };
      })
    }
  };
}

function toMD(items) {
  var g = {};
  items.forEach(function(r) {
    if (!g[r.category]) g[r.category] = [];
    g[r.category].push(r);
  });
  var md = '# DevTools Export — ' + new Date().toLocaleString('pt-BR') + '\n\n';
  md += '**Total:** ' + items.length + ' requisições\n\n---\n\n';
  Object.keys(g).forEach(function(cat) {
    md += '## ' + cat.toUpperCase() + ' (' + g[cat].length + ')\n\n';
    md += '| Método | Status | MS | Tamanho | URL |\n|--------|--------|----|---------|-----|\n';
    g[cat].forEach(function(r) {
      md += '| ' + (r.method || 'GET') + ' | ' + (r.statusCode || '—') +
            ' | ' + (r.time > 0 ? r.time + 'ms' : '—') +
            ' | ' + (r.bodySize > 0 ? fmtSz(r.bodySize) : '—') +
            ' | `' + r.url + '` |\n';
    });
    md += '\n';
  });
  return md;
}

function toCurl(r) {
  var cmd = '# ' + (r.category || '').toUpperCase() + ' — ' + r.url +
            '\ncurl -X ' + (r.method || 'GET') + " '" + r.url + "'";
  (r.requestHeaders || []).slice(0, 5).forEach(function(h) {
    cmd += " \\\n  -H '" + h.name + ': ' + h.value + "'";
  });
  return cmd;
}

// ─── ZIP GENERATOR (sem dependências externas) ───────────────
// Implementação mínima de ZIP para empacotar todos os arquivos de uma vez

function buildZip(files) {
  // files = [{name: 'path/file.txt', data: string|Uint8Array}, ...]
  var localHeaders = [];
  var centralDir   = [];
  var offset = 0;

  function strToBytes(s) {
    var bytes = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i) & 0xff;
    return bytes;
  }

  function crc32(data) {
    var table = crc32.t;
    if (!table) {
      table = crc32.t = new Uint32Array(256);
      for (var i = 0; i < 256; i++) {
        var c = i;
        for (var j = 0; j < 8; j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        table[i] = c;
      }
    }
    var crc = 0xffffffff;
    for (var k = 0; k < data.length; k++) crc = table[(crc ^ data[k]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function u16(n) { return [n & 0xff, (n >> 8) & 0xff]; }
  function u32(n) { return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff]; }

  function concat(arrays) {
    var total = arrays.reduce(function(s, a) { return s + a.length; }, 0);
    var out = new Uint8Array(total);
    var pos = 0;
    arrays.forEach(function(a) { out.set(a, pos); pos += a.length; });
    return out;
  }

  files.forEach(function(f) {
    var nameBytes = strToBytes(f.name);
    var data = typeof f.data === 'string' ? strToBytes(f.data) : f.data;
    var crc  = crc32(data);
    var now  = new Date();
    var date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    var time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);

    // Local file header
    var lhdr = new Uint8Array([
      0x50,0x4b,0x03,0x04, // signature
      20,0,                 // version needed
      0,0,                  // flags
      0,0,                  // compression (stored)
    ].concat(u16(time), u16(date), u32(crc),
             u32(data.length), u32(data.length),
             u16(nameBytes.length), u16(0)));

    localHeaders.push(concat([lhdr, nameBytes, data]));

    // Central dir entry
    var cde = new Uint8Array([
      0x50,0x4b,0x01,0x02, // signature
      20,0,                 // version made by
      20,0,                 // version needed
      0,0,                  // flags
      0,0,                  // compression
    ].concat(u16(time), u16(date), u32(crc),
             u32(data.length), u32(data.length),
             u16(nameBytes.length), u16(0), u16(0),
             u16(0), u16(0), u32(0), u32(offset)));
    centralDir.push(concat([cde, nameBytes]));

    offset += lhdr.length + nameBytes.length + data.length;
  });

  var cdOffset = offset;
  var cdData   = concat(centralDir);
  var eocd = new Uint8Array([
    0x50,0x4b,0x05,0x06, // signature
    0,0,0,0,              // disk numbers
  ].concat(u16(files.length), u16(files.length),
           u32(cdData.length), u32(cdOffset),
           u16(0)));

  return concat([concat(localHeaders), cdData, eocd]);
}

function dlZip(zipName, files) {
  var zipData = buildZip(files);
  var blob = new Blob([zipData], { type: 'application/zip' });
  var url  = URL.createObjectURL(blob);
  chrome.downloads.download({
    url: url,
    filename: zipName,
    conflictAction: 'overwrite',
    saveAs: false
  });
}

function urlToPath(url, category) {
  try {
    var u = new URL(url);
    var pathname = u.pathname.replace(/^\//, '');
    if (!pathname || pathname === '' || pathname === '/') pathname = 'index';

    // Adiciona extensão se não tiver
    var hasExt = /\.[a-zA-Z0-9]{1,5}$/.test(pathname);
    if (!hasExt) {
      var extMap = { html:'html', css:'css', js:'js', api:'json', img:'png', font:'woff2', other:'txt' };
      pathname = pathname.replace(/\/$/, '') + '.' + (extMap[category] || 'txt');
    }

    // Sanitiza cada segmento mantendo a estrutura de pastas
    var segments = pathname.split('/').map(function(s) {
      return s.replace(/[^a-zA-Z0-9._\-]/g, '_');
    });

    return segments.join('/') || 'file_' + Date.now();
  } catch(e) { return 'file_' + Date.now(); }
}

function fmtSz(b) {
  if (b < 1024) return b + 'B';
  if (b < 1048576) return (b / 1024).toFixed(1) + 'KB';
  return (b / 1048576).toFixed(1) + 'MB';
}

function trunc(s, n) { return s && s.length > n ? s.slice(0, n) + '…' : s; }
function esc(s) { return (s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }

function prog(p) {
  var w = document.getElementById('pw');
  var b = document.getElementById('pb');
  if (p < 0) { w.style.display = 'none'; return; }
  w.style.display = 'block';
  b.style.width = p + '%';
}

function chgFolder() {
  var n = prompt('Pasta de destino (dentro de Downloads):', folder);
  if (n && n.trim()) {
    folder = n.trim().replace(/[^a-zA-Z0-9_\-\/]/g, '_');
    document.getElementById('fv').textContent = folder;
    chrome.storage.local.set({ folder: folder });
  }
}