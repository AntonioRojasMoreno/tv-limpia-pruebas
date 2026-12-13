// Generado por scripts/build.js: no editar.
(function () {
// TizenBrew puede registrar el script varias veces: solo debe actuar una.
if (window.__aflvTv) return;
window.__aflvTv = true;
var module; // evita que core.js exporte en el navegador
// Lógica pura (sin DOM): se prueba con node. ES5 porque las teles viejas usan Chromium 47.
var SITE_HOST = /(^|\.)animeflv\.at$/i;
var LOCAL_HOST = /^(127\.0\.0\.1|localhost)?$/i;

// Lista blanca: los reproductores sacan sus anuncios de dominios que cambian cada semana.
var SCRIPT_CDNS = [
  'https://cdnjs.cloudflare.com', 'https://cdn.jsdelivr.net',
  'https://ssl.p.jwpcdn.com', 'https://content.jwplatform.com', 'https://cdn.jwplayer.com'
];

function pageKind(hostname) {
  if (LOCAL_HOST.test(hostname)) return 'tizenbrew';
  return SITE_HOST.test(hostname) ? 'site' : 'player';
}

function buildCsp(kind) {
  // En la web sobran todos los iframes (ocultos seguirían cargando anuncios).
  var frames = kind === 'site' ? "; frame-src 'none'" : '';
  return "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: " + SCRIPT_CDNS.join(' ') +
    "; object-src 'none'" + frames;
}

// rects: {left, top, width, height}. Devuelve el índice del mejor vecino en esa dirección, o -1.
function pickNext(current, rects, dir) {
  var horizontal = dir === 'left' || dir === 'right';
  var sign = dir === 'left' || dir === 'up' ? -1 : 1;
  var best = -1;
  var bestScore = Infinity;
  var cx = current.left + current.width / 2;
  var cy = current.top + current.height / 2;
  for (var i = 0; i < rects.length; i++) {
    var r = rects[i];
    var dx = r.left + r.width / 2 - cx;
    var dy = r.top + r.height / 2 - cy;
    var main = (horizontal ? dx : dy) * sign;
    if (main <= 1) continue;
    // Hueco lateral entre bordes: 0 si se solapan en la otra dirección.
    var gap = horizontal
      ? Math.max(0, r.top - (current.top + current.height), current.top - (r.top + r.height))
      : Math.max(0, r.left - (current.left + current.width), current.left - (r.left + r.width));
    var off = Math.abs(horizontal ? dy : dx);
    var score = main + gap * 5 + off * 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--';
  var s = Math.floor(seconds);
  var h = Math.floor(s / 3600);
  var m = Math.floor((s % 3600) / 60);
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
}

if (typeof module !== 'undefined') {
  module.exports = { pageKind: pageKind, buildCsp: buildCsp, pickNext: pickNext, formatTime: formatTime };
}

// Anti-anuncios. Debe ejecutarse antes que los scripts de la página.
function whenExists(selector, callback) {
  var found = document.querySelector(selector);
  if (found) return callback(found);
  var observer = new MutationObserver(function () {
    var node = document.querySelector(selector);
    if (!node) return;
    observer.disconnect();
    callback(node);
  });
  observer.observe(document, { childList: true, subtree: true });
}

function addStyle(css) {
  whenExists('head', function (head) {
    var style = document.createElement('style');
    style.textContent = css;
    head.appendChild(style);
  });
}

function opensWindow(link) {
  var target = link && link.getAttribute('target');
  return !!target && !/^_(self|top|parent)$/i.test(target);
}

function blockPopups() {
  // Devolver un objeto falso evita errores en los scripts que usan la ventana abierta.
  var fakeOpen = function () {
    return { closed: false, focus: function () {}, blur: function () {}, close: function () {}, location: {} };
  };
  // Con getter y setter vacío la página no puede recuperarlo, y asignarlo no da error.
  Object.defineProperty(window, 'open', { get: function () { return fakeOpen; }, set: function () {} });
  window.alert = function () {};
  window.confirm = function () { return false; };
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && opensWindow(e.target.closest('a[target]'))) e.preventDefault();
  }, true);
  // Un enlace que no está en el documento no pasa por el listener anterior.
  var click = HTMLElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!opensWindow(this)) click.call(this);
  };
}

function enforceCsp(kind) {
  whenExists('head', function (head) {
    var meta = document.createElement('meta');
    meta.httpEquiv = 'Content-Security-Policy';
    meta.content = buildCsp(kind);
    head.insertBefore(meta, head.firstChild);
  });
}

// VOE lleva un script que ejecuta `debugger` cada 100 ms. TizenBrew tiene el depurador activo y
// no reanuda: la tele se quedaría congelada. El navegador avisa al observador antes de ejecutar
// cada script de la página, así que da tiempo a quitar la orden.
function defuseDebuggerTraps() {
  new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) {
      for (var j = 0; j < records[i].addedNodes.length; j++) {
        var node = records[i].addedNodes[j];
        var script = node.nodeName === 'SCRIPT' ? node : node.parentNode;
        if (script && script.nodeName === 'SCRIPT' && !script.src && /\bdebugger\b/.test(script.textContent)) {
          script.textContent = script.textContent.replace(/\bdebugger\b/g, '');
        }
      }
    }
  }).observe(document, { childList: true, subtree: true });
}

// Mando a distancia: mover el foco con las flechas (el navegador de la tele no lo hace solo).
var KEY = {
  LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27,
  PLAYPAUSE: 10252, PLAY: 415, PAUSE: 19, STOP: 413, FF: 417, RW: 412
};
var ARROWS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' };
var FOCUSABLE = 'a[href], button, input:not([type=hidden]), select, textarea, [data-tv]';

function isShown(el) {
  var r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  if (r.right < 0 || r.left > window.innerWidth) return false;
  var style = window.getComputedStyle(el);
  return style.visibility !== 'hidden' && style.opacity !== '0';
}

function focusEl(el) {
  el.focus();
  var r = el.getBoundingClientRect();
  if (r.top < 120 || r.bottom > window.innerHeight - 60) {
    window.scrollBy(0, r.top + r.height / 2 - window.innerHeight / 2);
  }
}

// Marco sobre lo seleccionado, en el propio elemento: una capa flotante dejaba el vídeo en negro en la tele.
function followFocus() {
  var mark = function (el) {
    var old = document.querySelector('.tv-sel');
    if (old) old.classList.remove('tv-sel');
    if (!el || el === document.body || !el.classList) return;
    // En una tarjeta se marca entera y por fuera: las imágenes tapan un borde dibujado por dentro.
    if (el.querySelector('img')) el = el.closest('article, li') || el;
    el.classList.add('tv-sel');
  };
  document.addEventListener('focusin', function (e) { mark(e.target); }, true);
}

function moveFocus(dir) {
  var all = Array.prototype.filter.call(document.querySelectorAll(FOCUSABLE), isShown);
  var active = document.activeElement;
  if (!active || all.indexOf(active) === -1) {
    var first = document.querySelector('[data-tv-first]') || all[0];
    if (first) focusEl(first);
    return;
  }
  var others = all.filter(function (el) { return el !== active; });
  var index = pickNext(active.getBoundingClientRect(), others.map(function (el) {
    return el.getBoundingClientRect();
  }), dir);
  if (index >= 0) focusEl(others[index]);
  else if (dir === 'up' || dir === 'down') window.scrollBy(0, dir === 'up' ? -300 : 300);
}

function onSiteKey(e) {
  var active = document.activeElement;
  var typing = active && active.tagName === 'INPUT';
  if (e.keyCode === KEY.BACK) {
    e.preventDefault();
    if (typing) active.blur();
    else window.history.back();
    return;
  }
  if (e.keyCode === KEY.PLAY || e.keyCode === KEY.PLAYPAUSE) {
    // ▶ del mando en un episodio: el servidor elegido o, si no, el primero.
    var play = document.querySelector('#tv-play button:focus') || document.querySelector('#tv-play button');
    if (play) {
      e.preventDefault();
      play.click();
    }
    return;
  }
  var dir = ARROWS[e.keyCode];
  if (dir) {
    // Dentro de un campo con texto, izquierda/derecha mueven el cursor.
    if (typing && active.value && (dir === 'left' || dir === 'right')) return;
    e.preventDefault();
    e.stopPropagation();
    moveFocus(dir);
  } else if (e.keyCode === KEY.ENTER && active && active.hasAttribute('data-tv')) {
    e.preventDefault();
    active.click();
  }
}

// animeflv.at: limpiar, hacer legible desde el sofá y abrir el vídeo sin iframe.
var SITE_CSS = [
  '*:focus{outline:none !important}',
  '.tv-sel{outline:5px solid #ffb300 !important;outline-offset:1px !important}',
  'iframe,ins,.adsbygoogle,.twtch-bx,#twitch-chat-embed,#disqus_thread,a[href*="mega.nz"],a[href*="transfer.it"],.fa-download{display:none !important}',
  '#tv-play{display:flex;flex-wrap:wrap;justify-content:center;padding:40px 10px;background:#111}',
  '#tv-play button{margin:10px;padding:22px 34px;font-size:24px;color:#fff;background:#24282d;border:0;border-radius:8px;cursor:pointer}',
  '#tv-play button[data-tv-first]{background:#0093b8;font-weight:bold}'
].join('\n');

// Byse solo funciona dentro de su iframe original y no llega a arrancar: no se ofrece (ADR 0003).
var UNSUPPORTED = /byse/i;

// `videos` es la variable global de la página de episodio: [{server, title, code}].
function episodeServers() {
  var list = window.videos;
  if (!list || !list.length) return [];
  var ok = list.filter(function (v) { return v && /^https:\/\//.test(v.code || '') && !UNSUPPORTED.test(v.server || ''); });
  // VOE el último: su trampa `debugger` puede congelar la tele si el módulo llega tarde (ADR 0004).
  var isVoe = function (v) { return /voe/i.test(v.server || ''); };
  return ok.filter(function (v) { return !isVoe(v); }).concat(ok.filter(isVoe));
}

function buildPlayPanel(box, servers) {
  var panel = document.createElement('div');
  panel.id = 'tv-play';
  servers.forEach(function (server, i) {
    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = (i === 0 ? '▶ Reproducir · ' : '') + (server.title || server.server);
    button.setAttribute('data-tv', ''); // OK lo pulsa nuestro código, no el navegador de la tele
    if (i === 0) button.setAttribute('data-tv-first', '');
    button.addEventListener('click', function () { window.location.href = server.code; });
    panel.appendChild(button);
  });
  // El contenedor reserva alto de vídeo (16:9) que ya no hace falta.
  box.parentNode.style.cssText = 'padding:0;height:auto';
  box.parentNode.replaceChild(panel, box);
  focusEl(panel.firstChild);
}

function startSite() {
  addStyle(SITE_CSS);
  document.addEventListener('keydown', onSiteKey, true);
  followFocus();
  var ready = function () {
    var box = document.getElementById('video_box');
    var servers = episodeServers();
    if (box && servers.length) {
      // Las pestañas "Opción N" cargarían el iframe otra vez: los botones las sustituyen.
      var tabs = box.parentNode.parentNode.querySelector('[role=presentation]');
      if (tabs && tabs.parentNode) tabs.parentNode.style.display = 'none';
      buildPlayPanel(box, servers);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
}

// Página del reproductor (voe, byse, mp4upload...): solo el vídeo, a pantalla completa.
var PLAYER_CSS = [
  'html,body{background:#000 !important;overflow:hidden !important}',
  'video{position:fixed !important;top:0 !important;left:0 !important;width:100vw !important;height:100vh !important;max-width:none !important;max-height:none !important;object-fit:contain;background:#000;z-index:2147483646 !important;visibility:visible !important;opacity:1 !important;display:block !important}',
  '#tv-hud{position:fixed;left:4%;right:4%;bottom:6%;padding:18px 28px;font:28px sans-serif;color:#fff;background:rgba(0,0,0,.75);border-radius:10px;z-index:2147483647;text-align:center}'
].join('\n');
// En orden de preferencia: querySelector con comas elegiría el primero del documento (en JW, "retroceder").
var PLAY_BUTTONS = ['.jw-display-icon-display', '.plyr__control--overlaid', '.vjs-big-play-button',
  'button[aria-label*="Play"]', 'button[aria-label*="play"]', 'button[aria-label*="Reproducir"]'];

// Se guarda antes de que la página pueda sustituirlo.
var nativeBack = typeof window !== 'undefined' && window.history.back.bind(window.history);

// Si la página atrapa el historial y no se sale de ella, se vuelve a la portada.
function goBack() {
  nativeBack();
  if (window !== window.top) return;
  var escape = setTimeout(function () { window.location.replace('https://animeflv.at/'); }, 2500);
  window.addEventListener('beforeunload', function () { clearTimeout(escape); });
}

var hudTimer;
function showHud(text) {
  var hud = document.getElementById('tv-hud');
  if (!hud) {
    hud = document.createElement('div');
    hud.id = 'tv-hud';
    (document.body || document.documentElement).appendChild(hud);
  }
  hud.textContent = text;
  hud.style.display = 'block';
  clearTimeout(hudTimer);
  hudTimer = setTimeout(function () { hud.style.display = 'none'; }, 3000);
}

function mainVideo() {
  return document.querySelector('video');
}

function status(video) {
  return (video.paused ? '❚❚  ' : '▶  ') + formatTime(video.currentTime) + ' / ' + formatTime(video.duration);
}

function tryPlay() {
  // Si su reproductor ya había leído el minuto guardado, su botón "Start over" lo descarta.
  var startOver = document.querySelector('.m4v-has-resume .m4v-over');
  if (startOver) return startOver.click();
  var video = mainVideo();
  if (video && video.currentSrc) {
    // Dar a play sin datos parece atascar la tele; pasados 5 s se intenta igual.
    if (video.readyState < 3 && Date.now() - logStart < 5000) {
      video.preload = 'auto';
      return;
    }
    var promise = video.play();
    if (promise && promise.catch) promise.catch(function (e) { sendLog('play rechazado ' + e.name); });
    return;
  }
  // Muchos reproductores no cargan el vídeo hasta que se pulsa su botón.
  if (typeof window.jwplayer === 'function') {
    var jw = window.jwplayer();
    if (jw && jw.play) {
      jw.play();
      return;
    }
  }
  for (var i = 0; i < PLAY_BUTTONS.length; i++) {
    var button = document.querySelector(PLAY_BUTTONS[i]);
    if (button) {
      button.click();
      return;
    }
  }
}

function seek(video, delta) {
  var end = isFinite(video.duration) ? video.duration : video.currentTime + delta;
  video.currentTime = Math.max(0, Math.min(end, video.currentTime + delta));
}

function onPlayerKey(e) {
  var code = e.keyCode;
  e.preventDefault();
  e.stopPropagation();
  if (code === KEY.BACK || code === KEY.STOP) return goBack();
  var video = mainVideo();
  if (!video || !video.currentSrc) return tryPlay();
  if (code === KEY.ENTER || code === KEY.PLAYPAUSE) {
    if (video.paused) tryPlay();
    else video.pause();
  } else if (code === KEY.PLAY) tryPlay();
  else if (code === KEY.PAUSE) video.pause();
  else if (code === KEY.LEFT) seek(video, -10);
  else if (code === KEY.RIGHT) seek(video, 10);
  else if (code === KEY.RW || code === KEY.DOWN) seek(video, -85);
  else if (code === KEY.FF || code === KEY.UP) seek(video, 85); // 85 s = un opening
  showHud(status(video));
}

// Algunos servidores meten el reproductor en otro iframe: se agranda y se le pasa el mando.
function focusInnerPlayer() {
  if (mainVideo()) return;
  var frames = document.querySelectorAll('iframe[src^="https://"]');
  for (var i = 0; i < frames.length; i++) {
    if (frames[i].offsetWidth > window.innerWidth * 0.6 && frames[i].offsetHeight > window.innerHeight * 0.6) {
      addStyle('iframe[data-tv-player]{position:fixed !important;top:0;left:0;width:100vw !important;height:100vh !important;z-index:2147483645}');
      frames[i].setAttribute('data-tv-player', '');
      frames[i].focus();
      return true;
    }
  }
}

// VOE entra por una página puente: al volver atrás hasta ella, se sigue hasta el episodio
// en vez de dejar que reenvíe otra vez al vídeo (bucle).
function skipBridgeOnBack() {
  var nav = window.performance && window.performance.navigation;
  if (window === window.top && nav && nav.type === 2) {
    nativeBack();
    return true;
  }
}

// MP4Upload guarda el minuto y, al dar a play, salta allí sin haber cargado nada:
// en la tele el vídeo se queda en negro para siempre.
function forgetSavedPosition() {
  try {
    var store = window.localStorage;
    for (var i = store.length - 1; i >= 0; i--) {
      if (store.key(i).indexOf('m4p:t:') === 0) store.removeItem(store.key(i));
    }
  } catch (e) {}
}

// Solo en la versión de pruebas: en la tele no hay consola ni deja enviar al PC, así que se
// guarda lo que pasa y se enseña, quieto, la siguiente vez que se abre el reproductor.
var LOG_KEY = 'tv-diag';
var logStart = Date.now();
var logLines = [];
function sendLog(text) {
  logLines.push(((Date.now() - logStart) / 1000).toFixed(1) + 's ' + text);
  // Las primeras líneas cuentan el arranque y las últimas, el fallo.
  if (logLines.length > 24) logLines.splice(6, 1);
  try {
    window.localStorage.setItem(LOG_KEY, logLines.join('\n'));
  } catch (e) {}
}

// Devuelve true si había informe: entonces no se arranca el vídeo, para que no lo tape.
function showLastReport() {
  var last;
  try {
    last = window.localStorage.getItem(LOG_KEY);
    window.localStorage.removeItem(LOG_KEY);
  } catch (e) {}
  if (!last) return false;
  var panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;padding:3%;font:19px/1.35 monospace;color:#fff;background:#700;z-index:2147483647;white-space:pre-wrap;word-break:break-all;overflow:hidden';
  panel.textContent = 'INFORME (haz una foto; Atrás para salir)\n' + last;
  document.documentElement.appendChild(panel);
  window.addEventListener('keydown', function (e) {
    if (e.keyCode === KEY.BACK) goBack();
  }, true);
  return true;
}

function describe(el) {
  return el ? el.tagName + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '') : 'nada';
}

function videoState(v) {
  if (!v) return 'sin vídeo';
  var q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
  var r = v.getBoundingClientRect();
  var css = window.getComputedStyle(v);
  return 't=' + v.currentTime.toFixed(1) + (v.paused ? ' pausa' : '') + ' ' + v.videoWidth + 'x' + v.videoHeight +
    ' estado=' + v.readyState + ' red=' + v.networkState + (v.error ? ' ERROR=' + v.error.code : '') +
    ' fotogramas=' + (q ? q.totalVideoFrames + ' perdidos=' + q.droppedVideoFrames : v.webkitDecodedFrameCount) +
    ' caja=' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + 'x' + Math.round(r.height) +
    ' css=' + css.display + '/' + css.visibility + '/' + css.opacity +
    ' encima=' + describe(document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)) +
    ' cargado=' + (v.buffered.length ? v.buffered.end(v.buffered.length - 1).toFixed(0) : 'nada') +
    ' videos=' + document.querySelectorAll('video').length;
}

function showDiagnostics() {
  var box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:2%;top:2%;padding:8px 14px;font:22px sans-serif;color:#fff;background:#900;z-index:2147483647';
  document.documentElement.appendChild(box);
  sendLog('PRUEBA 6 reproductor abierto ' + window.innerWidth + 'x' + window.innerHeight + ' ' + window.navigator.userAgent);
  // Los eventos de vídeo no burbujean: se capturan en el documento.
  ['loadstart', 'loadedmetadata', 'play', 'playing', 'pause', 'waiting', 'stalled', 'emptied', 'error', 'ended', 'resize', 'seeking', 'seeked', 'suspend', 'canplay'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (e.target && e.target.tagName === 'VIDEO') sendLog('evento ' + type + ' ' + videoState(e.target));
    }, true);
  });
  window.addEventListener('keydown', function (e) { sendLog('tecla ' + e.keyCode); }, true);
  // La línea desaparecía en menos de 1 s: se quiere saber si la página se va, se oculta o la borran.
  ['pagehide', 'beforeunload', 'hashchange'].forEach(function (type) {
    window.addEventListener(type, function () { sendLog('la página: ' + type); }, true);
  });
  document.addEventListener('visibilitychange', function () { sendLog('visibilidad ' + document.visibilityState); });
  var painted = '';
  [100, 300, 600, 1000, 2000, 3000, 5000, 8000, 12000, 20000].forEach(function (ms) {
    setTimeout(function () { sendLog(videoState(mainVideo())); }, ms);
  });
  setInterval(function () {
    if (!box.parentNode) {
      sendLog('han borrado la línea roja');
      document.documentElement.appendChild(box);
    }
    var v = mainVideo();
    var text = 'PRUEBA 6 · ' + (v ? 't=' + Math.floor(v.currentTime) : 'sin vídeo');
    if (text !== painted) box.textContent = painted = text;
  }, 500);
}

// Si a los pocos segundos no hay imagen, se prueba a cargar de nuevo y se apunta si sirve.
function unstick() {
  [8000, 20000].forEach(function (ms, i) {
    setTimeout(function () {
      var v = mainVideo();
      // Solo vídeos con dirección directa: recargar uno en flujo (VOE) lo rompe.
      if (!v || v.readyState >= 3 || !/^https?:/.test(v.currentSrc)) return;
      sendLog('reintento ' + (i + 1) + ' ' + videoState(v));
      if (i) {
        // Un vídeo nuevo desde cero: si este arranca, el atascado era el elemento y no la tele.
        var fresh = document.createElement('video');
        fresh.preload = 'auto';
        fresh.src = v.currentSrc;
        v.pause();
        v.removeAttribute('src');
        v.load();
        v.parentNode.replaceChild(fresh, v);
        sendLog('vídeo nuevo creado');
        v = fresh;
      } else v.load();
      var promise = v.play();
      if (promise && promise.catch) promise.catch(function (e) { sendLog('play rechazado ' + e.name); });
    }, ms);
  });
  setTimeout(function () { sendLog('final ' + videoState(mainVideo())); }, 35000);
}

function startPlayer() {
  if (skipBridgeOnBack()) return;
  if (showLastReport()) return;
  var saved = '';
  try {
    for (var k = 0; k < window.localStorage.length; k++) {
      var key = window.localStorage.key(k);
      if (key.indexOf('m4p:t:') === 0) saved += window.localStorage.getItem(key) + ' ';
    }
  } catch (e) {}
  forgetSavedPosition();
  addStyle(PLAYER_CSS);
  showDiagnostics();
  sendLog('minuto guardado=' + (saved || 'ninguno') + ' botonReanudar=' + !!document.querySelector('.m4v-has-resume'));
  unstick();
  // Al salir se suelta el vídeo, por si la tele se queda con el decodificador ocupado.
  window.addEventListener('pagehide', function () {
    var v = mainVideo();
    if (!v) return;
    v.pause();
    v.removeAttribute('src');
    v.load();
  });
  window.addEventListener('keydown', onPlayerKey, true);
  var attempts = 0;
  var timer = setInterval(function () {
    var video = mainVideo();
    attempts++;
    if (video && !video.paused && video.currentTime > 0) {
      clearInterval(timer);
      video.addEventListener('ended', goBack);
      showHud('OK: pausa · ◀▶ 10 s · ▲▼ 85 s · Atrás: salir');
      return;
    }
    // El iframe se encarga del vídeo: aquí ya no queda nada que vigilar.
    if (focusInnerPlayer()) return clearInterval(timer);
    if (attempts > 20) {
      clearInterval(timer);
      if (video || window === window.top) showHud('No arranca: pulsa OK, o Atrás y elige otra opción');
      return;
    }
    tryPlay();
  }, 1000);
}

(function start() {
  var kind = pageKind(window.location.hostname);
  if (kind === 'tizenbrew') {
    // Un iframe sin dominio (about:blank) de un reproductor también puede abrir ventanas.
    if (window !== window.top && !window.location.hostname) blockPopups();
    return;
  }
  blockPopups();
  enforceCsp(kind);
  if (kind === 'site') startSite();
  else {
    defuseDebuggerTraps();
    startPlayer(); // también en iframes: ahí puede estar el vídeo
  }
})();

})();
