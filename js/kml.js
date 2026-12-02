/* Exportação dos pontos em KML (Google Earth, My Maps e outras ferramentas) e CSV */
window.Exp = (() => {
  const x = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const code = n => 'P' + String(n).padStart(2, '0');
  const abgr = hex => { const h = (hex || '#0b5d5b').replace('#', ''); return 'ff' + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2); };

  function kml(v, pontos, status, nome) {
    const st = status.map((s, i) => `<Style id="s${i}"><IconStyle><color>${abgr(s.cor)}</color><scale>1.2</scale><Icon><href>http://maps.google.com/mapfiles/kml/paddle/wht-blank.png</href></Icon></IconStyle><LabelStyle><scale>1</scale></LabelStyle></Style>`).join('');
    const pm = pontos.filter(p => p.lat != null).map(p => {
      const i = Math.max(0, status.findIndex(s => s.texto === p.status));
      return `<Placemark><name>${x(code(p.numero) + ' – ' + p.titulo)}</name><styleUrl>#s${i}</styleUrl><description>${x(p.status + ' · precisão ±' + p.prec + ' m\n' + (p.texto || ''))}</description><Point><coordinates>${p.lng},${p.lat},0</coordinates></Point></Placemark>`;
    }).join('');
    const s = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${x(nome)}</name>${st}${pm}</Document></kml>`;
    return new Blob([s], { type: 'application/vnd.google-earth.kml+xml' });
  }

  function csv(pontos) {
    const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const rows = [['Ponto', 'Título', 'Status', 'Latitude', 'Longitude', 'Precisão (m)', 'Capturado em']]
      .concat(pontos.map(p => [code(p.numero), p.titulo, p.status, p.lat, p.lng, p.prec, p.capturadoEm]));
    return new Blob(['﻿' + rows.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv' });
  }

  function save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  return { kml, csv, save, code };
})();
