// Bublinky za plechovkou a sprcha při otevření. Běží jen, když je okno otevřené.
const Fizz = (() => {
  const rand = (a, b) => a + Math.random() * (b - a);

  // isCalm() říká, jestli jsou animace vypnuté
  return (canvas, isCalm) => {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, top = 0, frame = 0, last = 0, color = '#a5dc1e';
    let bubbles = [], drops = [];

    function fit() {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      // Plátno může přečnívat nad svůj panel. Tam smí jen sprcha, bublinky zůstanou uvnitř.
      top = Math.max(0, -canvas.offsetTop);
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    const bubble = (y = h + rand(5, 60)) => ({ x: rand(0, w), y, r: rand(1, 4.5), v: rand(22, 70), sway: rand(0, 6.3), a: rand(.15, .6) });

    function draw(now) {
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);

      for (const b of bubbles) {
        b.y -= b.v * dt;
        b.sway += dt * 2;
        if (b.y < top - 10) Object.assign(b, bubble());
        ctx.globalAlpha = b.a * Math.max(0, Math.min(1, (b.y - top) / ((h - top) * .35)));
        ctx.beginPath();
        ctx.arc(b.x + Math.sin(b.sway) * 5, b.y, b.r, 0, 6.3);
        ctx.fillStyle = Array.isArray(color) ? color[Math.min(color.length - 1, Math.floor(b.x / w * color.length))] : color;
        ctx.fill();
        ctx.globalAlpha *= .8;
        ctx.beginPath();
        ctx.arc(b.x + Math.sin(b.sway) * 5 - b.r * .3, b.y - b.r * .3, b.r * .3, 0, 6.3);
        ctx.fillStyle = '#fff';
        ctx.fill();
      }

      drops = drops.filter(d => d.life > 0);
      for (const d of drops) {
        d.vy += 900 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
        ctx.globalAlpha = Math.min(1, d.life * 2.5);
        ctx.fillStyle = d.white ? '#fff' : color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, 6.3);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    }

    return {
      start() {
        if (isCalm() || frame) return;
        fit();
        bubbles = Array.from({ length: Math.round(Math.min(34, w * (h - top) / 7000)) }, () => bubble(rand(top, h)));
        last = performance.now();
        frame = requestAnimationFrame(draw);
      },
      stop() {
        cancelAnimationFrame(frame);
        frame = 0;
        drops = [];
        ctx.clearRect(0, 0, w, h);
      },
      resize() { if (frame) fit(); },
      // jedna barva, nebo víc barev vedle sebe zleva doprava
      tint(c) { color = Array.isArray(c) && c.length < 2 ? c[0] || '#8b979d' : c; },
      // Vystříkne z bodu [x, y] v souřadnicích okna. Vrátí false, když jsou animace vypnuté.
      spray(x, y) {
        if (!frame) return false;
        const box = canvas.getBoundingClientRect();
        for (let i = 0; i < 90; i++) {
          drops.push({ x: x - box.left + rand(-8, 8), y: y - box.top, vx: rand(-230, 230), vy: rand(-620, -160), r: rand(1, 4.5), life: rand(.4, 1), white: Math.random() < .45 });
        }
        return true;
      },
    };
  };
})();
