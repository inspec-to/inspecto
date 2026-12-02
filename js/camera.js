/* Câmera própria do app (sem galeria), carimbo na foto, direção da câmera e GPS com média */
window.Cam = (() => {
  const C = window.INSPECTO_CONFIG;
  let heading = null, listening = false;

  function onOri(e) {
    if (typeof e.webkitCompassHeading === 'number') heading = Math.round(e.webkitCompassHeading);
    else if (e.absolute && typeof e.alpha === 'number') heading = Math.round((360 - e.alpha) % 360);
  }
  async function startCompass() {
    if (listening) return;
    try {
      if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const p = await DeviceOrientationEvent.requestPermission(); if (p !== 'granted') return;
      }
      window.addEventListener('deviceorientationabsolute', onOri, true);
      window.addEventListener('deviceorientation', onOri, true);
      listening = true;
    } catch (e) { console.warn('bússola indisponível', e); }
  }

  /* abre a câmera em tela cheia e devolve { blob, w, h, direcao, capturadaEm } ou null */
  function capture(stampLines) {
    return new Promise(async (resolve) => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { alertBox('Este aparelho não permite abrir a câmera pelo navegador.'); return resolve(null); }
      startCompass();
      const ov = document.createElement('div');
      ov.className = 'cam';
      ov.innerHTML = `<video playsinline autoplay muted></video><div class="cam-hint">Prefira o celular deitado: a foto aproveita melhor a página do relatório. Se a imagem não girar, ative a rotação automática do celular.</div>
        <div class="cam-bar"><button type="button" class="cam-x" aria-label="Fechar câmera">Cancelar</button><button type="button" class="cam-shot" aria-label="Tirar foto"></button><span class="cam-dir" aria-live="polite"></span></div>`;
      document.body.appendChild(ov);
      const video = ov.querySelector('video'), dir = ov.querySelector('.cam-dir');
      let stream;
      const close = r => { if (stream) stream.getTracks().forEach(t => t.stop()); clearInterval(tk); ov.remove(); resolve(r); };
      const tk = setInterval(() => { dir.textContent = heading == null ? '' : heading + '°'; }, 400);
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        video.srcObject = stream;
      } catch (e) { close(null); alertBox('Não foi possível abrir a câmera. Verifique a permissão de câmera do navegador.'); return; }
      ov.querySelector('.cam-x').onclick = () => close(null);
      ov.querySelector('.cam-shot').onclick = async () => {
        const vw = video.videoWidth, vh = video.videoHeight;
        if (!vw) return;
        const s = Math.min(1, C.FOTO_LADO_MAX / Math.max(vw, vh));
        const w = Math.round(vw * s), h = Math.round(vh * s);
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d');
        g.drawImage(video, 0, 0, w, h);
        const direcao = heading;
        const capturadaEm = new Date();
        const lines = stampLines(capturadaEm, direcao);
        const fs = Math.max(14, Math.round(Math.min(w, h) * 0.028)), band = Math.round(fs * 3.2);
        g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, h - band, w, band);
        g.fillStyle = '#fff'; g.font = `500 ${fs}px "IBM Plex Sans",Arial,sans-serif`; g.textBaseline = 'alphabetic';
        g.fillText(lines[0], fs * 0.7, h - band + fs * 1.3);
        g.fillText(lines[1], fs * 0.7, h - band + fs * 2.6);
        cv.toBlob(blob => close({ blob, w, h, direcao, capturadaEm: capturadaEm.toISOString() }), 'image/jpeg', C.FOTO_QUALIDADE);
      };
    });
  }

  /* GPS: média de N leituras; onProgress(n, total, melhorPrecisao) */
  function gps(onProgress, ctl = {}) {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('GPS indisponível neste aparelho.'));
      const N = C.GPS_LEITURAS, got = [];
      let done = false;
      const finish = () => {
        if (done) return; done = true; navigator.geolocation.clearWatch(id); clearTimeout(to);
        if (!got.length) return reject(new Error('Sem sinal de GPS. Vá para um local aberto e tente de novo.'));
        const wsum = got.reduce((a, p) => a + 1 / Math.max(p.acc, 1), 0);
        const lat = got.reduce((a, p) => a + p.lat / Math.max(p.acc, 1), 0) / wsum;
        const lng = got.reduce((a, p) => a + p.lng / Math.max(p.acc, 1), 0) / wsum;
        const prec = Math.min(...got.map(p => p.acc));
        resolve({ lat: +lat.toFixed(6), lng: +lng.toFixed(6), prec: +prec.toFixed(1), leituras: got.length, capturadoEm: new Date().toISOString() });
      };
      const id = navigator.geolocation.watchPosition(p => {
        got.push({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy });
        onProgress && onProgress(got.length, N, Math.min(...got.map(x => x.acc)));
        if (got.length >= N) finish();
      }, e => { if (!got.length) { done = true; navigator.geolocation.clearWatch(id); clearTimeout(to); reject(new Error(e.code === 1 ? 'Permita o acesso à localização para registrar o ponto.' : 'Sem sinal de GPS. Tente de novo.')); } },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
      const to = setTimeout(finish, 20000);
      ctl.stop = () => { if (done) return; done = true; navigator.geolocation.clearWatch(id); clearTimeout(to); };
    });
  }

  /* imagem da galeria: reduz, carimba "Imagem da galeria" e devolve como a câmera (sem coordenadas) */
  async function fromFile(file, stampLines) {
    try {
      const bm = await createImageBitmap(file);
      const s = Math.min(1, C.FOTO_LADO_MAX / Math.max(bm.width, bm.height));
      const w = Math.round(bm.width * s), h = Math.round(bm.height * s);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bm, 0, 0, w, h);
      if (bm.close) bm.close();
      const when = new Date(file.lastModified || Date.now());
      const lines = stampLines(when);
      const fs = Math.max(14, Math.round(Math.min(w, h) * 0.028)), band = Math.round(fs * 3.2);
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, h - band, w, band);
      g.fillStyle = '#fff'; g.font = `500 ${fs}px "IBM Plex Sans",Arial,sans-serif`;
      g.fillText(lines[0], fs * 0.7, h - band + fs * 1.3);
      g.fillText(lines[1], fs * 0.7, h - band + fs * 2.6);
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', C.FOTO_QUALIDADE));
      return { blob, w, h, direcao: null, capturadaEm: when.toISOString(), origem: 'galeria' };
    } catch (e) { console.warn(e); alertBox('Não foi possível ler a imagem ' + (file.name || '') + '. Use JPG ou PNG.'); return null; }
  }

  return { capture, gps, startCompass, fromFile };
})();
