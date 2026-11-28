// Island map: painted from the world's height + material fields. Click a zone (or anywhere) to teleport.
export function buildMap(el, world, onPick) {
  const N = world.N, V = world.V, c = el.querySelector('canvas'), g = c.getContext('2d');
  c.width = c.height = N * 3;
  const img = g.createImageData(N, N), sh = (i, j) => world.h[Math.min(N, j) * V + Math.min(N, i)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * V + i) * 4, s = world.splat, h = sh(i, j), o = (j * N + i) * 4;
    if (h < 0.2) { img.data[o + 3] = 0; continue; }
    let r = 92 * s[k] + 128 * s[k + 1] + 128 * s[k + 2] + 205 * s[k + 3], gg = 128 * s[k] + 100 * s[k + 1] + 122 * s[k + 2] + 186 * s[k + 3], b = 62 * s[k] + 68 * s[k + 1] + 112 * s[k + 2] + 140 * s[k + 3];
    const w = world.waterAt(i, j); if (w) { r = 50; gg = 110; b = 140; }
    const lit = 1 + (sh(i, j) - sh(i + 1, j + 1)) * 0.25 + (h - 2) * 0.03;
    img.data[o] = r * lit; img.data[o + 1] = gg * lit; img.data[o + 2] = b * lit; img.data[o + 3] = 255;
  }
  const base = document.createElement('canvas'); base.width = base.height = N; base.getContext('2d').putImageData(img, 0, 0);
  const pins = el.querySelector('.pins');
  pins.innerHTML = world.zones.map(z => `<button class="pin" data-z="${z.id}" style="left:${z.x / N * 100}%;top:${z.z / N * 100}%"><b>${z.name}</b><i>${z.desc}</i></button>`).join('');
  pins.addEventListener('click', e => { const b = e.target.closest('.pin'); if (b) { e.stopPropagation(); onPick(b.dataset.z); } });
  c.addEventListener('click', e => { const r = c.getBoundingClientRect(); onPick({ x: (e.clientX - r.left) / r.width * N, z: (e.clientY - r.top) / r.height * N }); });
  return {
    draw(px, pz, yaw) {
      g.imageSmoothingEnabled = true; g.clearRect(0, 0, c.width, c.height); g.drawImage(base, 0, 0, c.width, c.height);
      const x = px / N * c.width, y = pz / N * c.height;
      g.save(); g.translate(x, y); g.rotate(-yaw + Math.PI); g.fillStyle = '#ffd36b'; g.strokeStyle = '#1a1206'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(0, 3); g.lineTo(-6, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
    },
  };
}
