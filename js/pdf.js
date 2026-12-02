/* Montagem do Relatório de Vistoria Técnica em PDF (A4 retrato), no próprio aparelho, com jsPDF */
window.Rel = (() => {
  const W = 210, H = 297, ML = 15, CW = 180, TOP = 11, BOTTOM = H - 16;
  const C = { teal: [11, 93, 91], or: [255, 91, 20], ink: [21, 24, 28], soft: [93, 106, 104], rule: [185, 203, 200], tint: [242, 248, 247], light: [223, 236, 235], white: [255, 255, 255] };
  const PH_W = 85, PH_H = 63.75, GAP = 2.4;
  const rgb = h => { const s = String(h || '#0b5d5b').replace('#', ''); return [0, 2, 4].map(i => parseInt(s.substr(i, 2), 16) || 0); };
  const br = s => String(s == null ? '' : s);
  const dmy = iso => { if (!iso) return ''; const d = iso.length <= 10 ? new Date(iso + 'T12:00:00') : new Date(iso); return d.toLocaleDateString('pt-BR'); };
  const hm = iso => iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const dec = (n, k = 1) => Number(n).toFixed(k).replace('.', ',');

  async function img(blob, maxPx = 1400, q = 0.78) {
    const bm = await createImageBitmap(blob);
    const s = Math.min(1, maxPx / Math.max(bm.width, bm.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bm.width * s); cv.height = Math.round(bm.height * s);
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bm, 0, 0, cv.width, cv.height);
    if (bm.close) bm.close();
    return { data: cv.toDataURL('image/jpeg', q), w: cv.width, h: cv.height };
  }
  const fit = (w, h, bw, bh) => { const s = Math.min(bw / w, bh / h); return { w: w * s, h: h * s }; };

  async function build(d) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const statusIdx = t => Math.max(0, d.listas.status.findIndex(s => s.texto === t));
    const statusCor = t => rgb((d.listas.status[statusIdx(t)] || {}).cor);
    const logo = d.logoBlob ? await img(d.logoBlob, 600, 0.9) : null;
    let y = 0;

    const font = (size, style = 'normal', color = C.ink) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
    const fill = c => doc.setFillColor(...c), draw = c => doc.setDrawColor(...c);

    function shape(x, cy, s, t) {             // forma + cor do status (leitura também em preto e branco)
      const i = statusIdx(t) % 4, c = statusCor(t); fill(c); draw(c);
      if (i === 0) doc.circle(x + s / 2, cy, s / 2, 'F');
      else if (i === 1) doc.triangle(x, cy + s / 2, x + s, cy + s / 2, x + s / 2, cy - s / 2, 'F');
      else if (i === 2) doc.rect(x, cy - s / 2, s, s, 'F');
      else doc.lines([[s / 2, s / 2], [-s / 2, s / 2], [-s / 2, -s / 2], [s / 2, -s / 2]], x, cy, [1, 1], 'F', true);
    }
    function statusTag(x, cy, t, right) {
      font(8, 'bold', statusCor(t)[0] > 200 && statusCor(t)[1] > 150 ? [154, 109, 0] : statusCor(t));
      const tw = doc.getTextWidth(t), total = 3.2 + 1.4 + tw;
      const x0 = right ? x - total : x;
      shape(x0, cy - 1, 3, t); doc.text(t, x0 + 4.6, cy);
      return total;
    }

    function header() {
      if (logo) { const f = fit(logo.w, logo.h, 42, 13); doc.addImage(logo.data, 'JPEG', ML, TOP + (13 - f.h) / 2, f.w, f.h); }
      else { font(10, 'bold', C.teal); doc.text(doc.splitTextToSize(d.empresa.nome, 42), ML, TOP + 5); }
      font(14, 'bold'); doc.text('Relatório de Vistoria Técnica', ML + 47, TOP + 6);
      font(8, 'normal', C.soft); doc.text(doc.splitTextToSize(br(d.v.projeto), 85)[0] || '', ML + 47, TOP + 11);
      font(7.5, 'normal', C.soft); doc.text('Relatório nº', W - ML, TOP + 3.5, { align: 'right' });
      font(12.5, 'bold', C.teal); doc.text(d.preview ? 'PRÉVIA' : d.numero, W - ML, TOP + 9.5, { align: 'right' });
      fill(C.teal); doc.rect(ML, TOP + 14.5, CW, 1.1, 'F');
      const y0 = TOP + 15.6, rh = 10, cols = [[0, 45], [45, 90], [135, 45]];
      const cells = [[['Vistoria nº', d.v.numero ? String(d.v.numero).padStart(3, '0') : 'provisória'], ['Cliente', d.cliente], ['Data da vistoria', dmy(d.v.data)]],
        [['Local', d.v.local], ['Vistoriador', d.vist], ['Emissão', d.preview ? '—' : dmy(d.emitidaEm)]]];
      draw(C.rule); doc.setLineWidth(0.3);
      cells.forEach((row, r) => row.forEach(([k, val], c) => {
        const [x, w] = cols[c], yy = y0 + r * rh;
        doc.rect(ML + x, yy, w, rh, 'S');
        font(6.3, 'normal', C.soft); doc.text(k, ML + x + 2, yy + 3.3);
        font(8.2, 'normal'); doc.text(doc.splitTextToSize(br(val), w - 4)[0] || '', ML + x + 2, yy + 7.6);
      }));
      y = y0 + 2 * rh + 6;
    }
    function newPage(cont) { doc.addPage(); header(); if (cont) sec(cont, 'continuação'); }
    function ensure(h, cont) { if (y + h > BOTTOM) { newPage(cont); return true; } return false; }
    function sec(t, badge) {
      font(11.5, 'bold', C.teal); doc.text(t, ML, y + 4);
      if (badge) { const tw = doc.getTextWidth(t); font(6.8, 'bold', C.white); const bw = doc.getTextWidth(badge) + 3; fill(C.teal); doc.roundedRect(ML + tw + 2.5, y + 0.6, bw, 4.4, 0.8, 0.8, 'F'); doc.text(badge, ML + tw + 4, y + 3.8); }
      y += 8;
    }
    function para(text, cont) {
      font(9.2, 'normal');
      String(text || '').split(/\n+/).filter(Boolean).forEach(p => {
        doc.splitTextToSize(p, CW).forEach(l => { if (ensure(4.4, cont)) font(9.2, 'normal'); doc.text(l, ML, y + 3.2); y += 4.4; });
        y += 1.6;
      });
    }

    /* ---------- página 1 ---------- */
    header();
    sec('Resumo executivo'); para(d.v.resumo);
    y += 2; ensure(40); sec('Resumo da vistoria');
    const pts = d.pontos, nf = pts.reduce((a, p) => a + p.fotos.length, 0);
    const times = pts.map(p => p.capturadoEm).filter(Boolean).sort();
    const bw = (CW - 6) / 4, bh = 13;
    const box = (x, w, big, label, st) => {
      fill(C.tint); doc.roundedRect(x, y, w, bh, 1, 1, 'F');
      font(15, 'bold'); doc.text(String(big), x + 2.5, y + 7);
      if (st) statusTag(x + 2.5, y + 11, label); else { font(7.5, 'normal', C.soft); doc.text(label, x + 2.5, y + 11); }
    };
    box(ML, bw, pts.length, 'pontos'); box(ML + bw + 2, bw, nf, 'fotos');
    box(ML + 2 * (bw + 2), 2 * bw + 2, times.length ? `${hm(times[0])} a ${hm(times[times.length - 1])}` : '—', 'período de campo');
    y += bh + 2;
    d.listas.status.forEach((s, i) => {
      if (i && i % 4 === 0) y += bh + 2;
      box(ML + (i % 4) * (bw + 2), bw, pts.filter(p => p.status === s.texto).length, s.texto, true);
    });
    y += bh + 6;

    ensure(30); sec('Condições ambientais');
    const LX = ML + 36, RX = ML + CW - 1.6;
    draw(C.light); doc.setLineWidth(0.3); doc.line(ML, y, ML + CW, y);
    d.condDefs.forEach(([k, label]) => {
      const opts = (d.listas[k] || []).map(o => o.texto), sel = (d.v.condicoes || {})[k];
      font(8.2, 'normal');
      const lines = [[]]; let x = LX;
      opts.forEach(o => {
        const t = o === 'Outro' && sel === 'Outro' && d.v.condicoes.obraOutro ? 'Outro: ' + d.v.condicoes.obraOutro : o;
        doc.setFont('helvetica', o === sel ? 'bold' : 'normal');
        const w = 4.2 + doc.getTextWidth(t);
        if (x + w > RX && lines[lines.length - 1].length) { lines.push([]); x = LX; }
        lines[lines.length - 1].push({ t, x, on: o === sel }); x += w + 4;
      });
      const labLines = doc.splitTextToSize(label, 32);
      const rowH = Math.max(lines.length, labLines.length) * 4.4 + 2.6;
      ensure(rowH);
      font(8.2, 'bold'); labLines.forEach((l, i) => doc.text(l, ML + 1.6, y + 4.4 + i * 4.4));
      lines.forEach((ln, li) => ln.forEach(o => {
        const yy = y + 4.4 + li * 4.4;
        doc.setLineWidth(0.3);
        if (o.on) { fill(C.teal); draw(C.teal); doc.rect(o.x, yy - 2.6, 3, 3, 'FD'); draw(C.white); doc.setLineWidth(0.45); doc.line(o.x + 0.6, yy - 1.1, o.x + 1.3, yy - 0.4); doc.line(o.x + 1.3, yy - 0.4, o.x + 2.5, yy - 2); }
        else { draw([138, 154, 151]); doc.rect(o.x, yy - 2.6, 3, 3, 'S'); }
        font(8.2, o.on ? 'bold' : 'normal', o.on ? C.ink : [106, 119, 117]); doc.text(o.t, o.x + 4.2, yy);
      }));
      y += rowH; draw(C.light); doc.setLineWidth(0.3); doc.line(ML, y, ML + CW, y);
    });

    /* ---------- mapa e coordenadas (opcional) ---------- */
    if (d.mapaBlob) {
      const m = await img(d.mapaBlob, 2000, 0.85), f = fit(m.w, m.h, CW, 135);
      newPage(); sec('Mapa de locação dos pontos');
      doc.addImage(m.data, 'JPEG', ML + (CW - f.w) / 2, y, f.w, f.h); draw(C.rule); doc.setLineWidth(0.3); doc.rect(ML + (CW - f.w) / 2, y, f.w, f.h, 'S');
      y += f.h + 4; let lx = ML;
      d.listas.status.forEach(s => { lx += statusTag(lx, y + 1, s.texto) + 5; });
      font(7, 'normal', C.soft); doc.text('Números no mapa correspondem aos pontos da vistoria.', ML, y + 6); y += 12;
      sec('Coordenadas dos pontos');
      const cx = [0, 14, 84, 120, 142, 164], th = () => {
        font(7.4, 'bold', C.soft); ['Ponto', 'Título', 'Status'].forEach((t, i) => doc.text(t, ML + cx[i] + 1, y + 3.5));
        ['Latitude', 'Longitude', 'Precisão'].forEach((t, i) => doc.text(t, ML + [142, 164, 180][i] - 1, y + 3.5, { align: 'right' }));
        draw(C.ink); doc.setLineWidth(0.5); doc.line(ML, y + 5, ML + CW, y + 5); y += 5;
      };
      th();
      pts.filter(p => p.lat != null).forEach(p => {
        if (ensure(6.2, 'Coordenadas dos pontos')) th();
        font(8, 'normal'); doc.text(Exp.code(p.numero), ML + 1, y + 4.2); doc.text(doc.splitTextToSize(br(p.titulo), 68)[0] || '', ML + 15, y + 4.2);
        statusTag(ML + 85, y + 4.2, p.status); font(8, 'normal');
        doc.text(Number(p.lat).toFixed(5), ML + 141, y + 4.2, { align: 'right' }); doc.text(Number(p.lng).toFixed(5), ML + 163, y + 4.2, { align: 'right' });
        doc.text('±' + dec(p.prec) + ' m', ML + 179, y + 4.2, { align: 'right' });
        draw(C.light); doc.setLineWidth(0.3); doc.line(ML, y + 6.2, ML + CW, y + 6.2); y += 6.2;
      });
    }

    /* ---------- pontos vistoriados ---------- */
    newPage(); sec('Pontos vistoriados');
    for (const p of pts) {
      const fotos = [];
      for (const f of p.fotos) fotos.push({ ...f, im: await img(f.blob, 1200, 0.75) });
      const n = fotos.length, IW = CW - 6;
      font(8.4, 'normal');
      const recW = n === 1 ? IW - PH_W - 4 - 5.4 : IW - 5.4;
      const recL = doc.splitTextToSize(br(p.texto), recW);
      const recH = 5.2 + recL.length * 3.8 + 2.2;
      const capH = 4;
      const body = n === 1 ? Math.max(PH_H + capH, recH) : Math.ceil(n / 2) * (PH_H + capH) + (Math.ceil(n / 2) - 1) * GAP + GAP + recH;
      const bh2 = 3 + 12 + body + 3;
      ensure(bh2, 'Pontos vistoriados');
      const x0 = ML + 3, y0 = y;
      draw(C.rule); doc.setLineWidth(0.3); doc.roundedRect(ML, y0, CW, bh2, 1.2, 1.2, 'S');
      font(10, 'bold', C.white); const code = Exp.code(p.numero), cw = doc.getTextWidth(code) + 3.6;
      fill(C.teal); doc.roundedRect(x0, y0 + 2.4, cw, 6.2, 0.9, 0.9, 'F'); doc.text(code, x0 + 1.8, y0 + 6.8);
      font(10, 'bold'); doc.text(doc.splitTextToSize(br(p.titulo), 120)[0] || '', x0 + cw + 2.5, y0 + 6.8);
      statusTag(ML + CW - 3, y0 + 6.8, p.status, true);
      font(7.2, 'normal', C.soft);
      doc.text(p.lat == null ? `Sem coordenadas (fotos da galeria) · ${n} ${n > 1 ? 'fotos' : 'foto'}` : `Lat ${Number(p.lat).toFixed(5)} · Long ${Number(p.lng).toFixed(5)} · precisão ±${dec(p.prec)} m · ${hm(p.capturadoEm)} · ${n} ${n > 1 ? 'fotos' : 'foto'}`, x0, y0 + 12.2);
      const yp = y0 + 15;
      fotos.forEach((f, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const cx = col ? ML + CW - 3 - PH_W : x0, cy = yp + row * (PH_H + capH + GAP);
        const fsz = fit(f.im.w, f.im.h, PH_W, PH_H);
        fill(C.tint); doc.rect(cx, cy, PH_W, PH_H, 'F');
        doc.addImage(f.im.data, 'JPEG', cx + (PH_W - fsz.w) / 2, cy + (PH_H - fsz.h) / 2, fsz.w, fsz.h);
        font(6.8, 'normal', C.soft); doc.text(`Foto ${i + 1}${f.origem === 'galeria' ? ' · imagem da galeria' : f.direcao != null ? ' · direção ' + f.direcao + '°' : ''}`, cx, cy + PH_H + 3);
      });
      const rx = n === 1 ? x0 + PH_W + 4 : x0, ry = n === 1 ? yp : yp + Math.ceil(n / 2) * (PH_H + capH) + (Math.ceil(n / 2) - 1) * GAP + GAP;
      const rw = n === 1 ? IW - PH_W - 4 : IW;
      fill(C.tint); doc.rect(rx, ry, rw, recH, 'F'); fill(C.or); doc.rect(rx, ry, 0.9, recH, 'F');
      font(6.8, 'bold', C.soft); doc.text('Considerações e recomendações', rx + 2.8, ry + 3.6);
      font(8.4, 'normal'); recL.forEach((l, i) => doc.text(l, rx + 2.8, ry + 7.6 + i * 3.8));
      y = y0 + bh2 + 4;
    }

    /* ---------- descrição e anexos ---------- */
    ensure(30); y += 2; sec('Descrição e observações da vistoria');
    para(d.v.descricao, 'Descrição e observações da vistoria');
    if (d.anexos.length) {
      y += 2; ensure(80); sec('Imagens anexadas');
      for (let i = 0; i < d.anexos.length; i += 2) {
        if (ensure(62 + 9, 'Imagens anexadas') === false && i) { /* mesma página */ }
        for (let j = 0; j < 2 && i + j < d.anexos.length; j++) {
          const a = d.anexos[i + j], im = await img(a.blob, 1600, 0.82), f = fit(im.w, im.h, PH_W, 62), x = j ? ML + CW - PH_W : ML;
          draw(C.rule); doc.setLineWidth(0.3); doc.rect(x, y, PH_W, 62, 'S');
          doc.addImage(im.data, 'JPEG', x + (PH_W - f.w) / 2, y + (62 - f.h) / 2, f.w, f.h);
          font(8, 'bold'); doc.text(doc.splitTextToSize(br(a.titulo), PH_W)[0] || '', x, y + 66);
        }
        y += 62 + 9;
      }
    }

    /* ---------- rodapé e numeração ---------- */
    const total = doc.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
      doc.setPage(i);
      draw(C.rule); doc.setLineWidth(0.3); doc.line(ML, H - 13, ML + CW, H - 13);
      let x = ML; const yy = H - 8.6;
      font(7, 'normal', C.soft); doc.text('Emitido pelo ', x, yy); x += doc.getTextWidth('Emitido pelo ');
      font(8, 'bold'); doc.text('Inspec', x, yy); x += doc.getTextWidth('Inspec');
      font(8, 'bold', C.or); doc.text('To', x, yy); x += doc.getTextWidth('To');
      font(7, 'normal', C.soft); doc.text(' · um produto Andrade Junior Engenharia e Traço Consultoria', x, yy);
      doc.text(`Página ${i} de ${total}`, W - ML, yy, { align: 'right' });
      if (d.preview && doc.GState) {
        doc.setGState(new doc.GState({ opacity: 0.1 })); font(80, 'bold', C.teal);
        doc.text('PRÉVIA', W / 2, H / 2, { align: 'center', angle: 35 });
        doc.setGState(new doc.GState({ opacity: 1 }));
      }
    }
    return { blob: doc.output('blob'), pages: total };
  }

  return { build };
})();
