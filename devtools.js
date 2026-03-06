var __buffer = [];
var __panelWin = null;

// Começa a capturar IMEDIATAMENTE — antes do painel existir
chrome.devtools.network.onRequestFinished.addListener(function(req) {
  var url = req.request.url || '';

  // Ignora requisições de extensões, devtools e esquemas internos do Chrome
  if (
    url.indexOf('chrome-extension://') === 0 ||
    url.indexOf('chrome://') === 0 ||
    url.indexOf('devtools://') === 0 ||
    url.indexOf('data:') === 0 ||
    url.indexOf('blob:chrome') === 0
  ) return;

  req.getContent(function(body, encoding) {
    var entry = {
      id: Date.now() + '_' + Math.random().toString(36).slice(2),
      url:             req.request.url,
      method:          req.request.method,
      statusCode:      req.response.status,
      mimeType:        req.response.content.mimeType || '',
      time:            Math.round(req.time || 0),
      bodySize:        req.response.bodySize || -1,
      requestHeaders:  req.request.headers  || [],
      responseHeaders: req.response.headers || [],
      body:            (encoding === 'base64') ? null : (body || null),
      timestamp:       Date.now()
    };

    if (__panelWin && __panelWin.PANEL_READY) {
      __panelWin.receiveEntry(entry);
    } else {
      __buffer.push(entry);
    }
  });
});

chrome.devtools.panels.create(
  '📦 Exporter',
  'icons/icon16.png',
  'panel/panel.html',
  function(panel) {

    panel.onShown.addListener(function(win) {
      __panelWin = win;

      // Aguarda o painel sinalizar que está pronto
      var attempts = 0;
      var iv = setInterval(function() {
        attempts++;
        if (__panelWin && __panelWin.PANEL_READY) {
          clearInterval(iv);
          // Descarrega buffer acumulado
          __buffer.forEach(function(e) { __panelWin.receiveEntry(e); });
          __buffer = [];
        }
        if (attempts > 50) clearInterval(iv);
      }, 100);
    });

    panel.onHidden.addListener(function() {
      // Mantém referência mas marca como escondido
    });
  }
);

chrome.devtools.network.onNavigated.addListener(function(url) {
  __buffer = [];
  if (__panelWin && __panelWin.PANEL_READY) {
    __panelWin.receiveEntry({ __nav: true, url: url });
  }
});
