'use strict';
// ATHERION Arcade: four games ported from the Lumex concepts. Each reports a score 0-100 via onDone(score).
// The server validates the session, play time and decides the real EP reward.
(function () {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (s) => Math.max(0, Math.min(100, Math.round(s)));
  const makeStars = (W, H) => Array.from({ length: 50 }, () => ({ x: rnd(0, W), y: rnd(0, H), s: rnd(1, 2.2), a: rnd(.2, .7), v: rnd(8, 30) }));
  function diamond(ctx, x, y, r, fill, glow) {
    ctx.save(); ctx.shadowColor = glow || fill; ctx.shadowBlur = 14; ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.3); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function hud(ctx, W, l, r) {
    ctx.save(); ctx.font = '700 13px Inter,sans-serif'; ctx.fillStyle = '#E4E6E9'; ctx.textBaseline = 'top';
    ctx.textAlign = 'left'; ctx.fillText(l, 14, 12); ctx.textAlign = 'right'; ctx.fillText(r, W - 14, 12); ctx.restore();
  }
  function bg(ctx, W, H, stars, t) {
    ctx.fillStyle = '#0a0a0b'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#C9CCD1';
    for (const s of stars) { ctx.globalAlpha = s.a; ctx.fillRect(s.x, (s.y + t * s.v) % H, s.s, s.s); }
    ctx.globalAlpha = 1;
  }
  function canvasGame(box, onDone, build) {
    const wrap = document.createElement('div'); wrap.className = 'game-wrap'; box.appendChild(wrap);
    const canvas = document.createElement('canvas'); wrap.appendChild(canvas);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(200, wrap.clientWidth), H = Math.max(200, wrap.clientHeight);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let done = false, alive = true, raf = 0, last = performance.now();
    const finish = (s) => { if (done) return; done = true; alive = false; onDone(clamp(s)); };
    const game = build({ ctx, W, H, finish });
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = (e) => { e.preventDefault(); game.down && game.down(pos(e)); };
    const move = (e) => { game.move && game.move(pos(e)); };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    const frame = (now) => {
      if (!alive) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      game.update(dt); if (alive) game.draw(); raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); wrap.remove(); };
  }

  // 1. Crystal Rush: tap crystals for 30 seconds. 25 crystals = 100.
  function crystalRush(box, onDone) {
    return canvasGame(box, onDone, ({ ctx, W, H, finish }) => {
      let t = 0, spawn = 0, got = 0, id = 0; const stars = makeStars(W, H), cr = [], fx = [];
      return {
        update(dt) {
          t += dt; spawn -= dt;
          if (spawn <= 0 && cr.length < 4) { cr.push({ id: id++, x: rnd(40, W - 40), y: rnd(70, H - 60), r: rnd(15, 22), age: 0, life: 1.35 }); spawn = .42; }
          for (let i = cr.length - 1; i >= 0; i--) { cr[i].age += dt; if (cr[i].age > cr[i].life) cr.splice(i, 1); }
          for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t > .45) fx.splice(i, 1); }
          if (t >= 30) finish(got * 4);
        },
        draw() {
          bg(ctx, W, H, stars, t);
          for (const c of cr) {
            const k = 1 - c.age / c.life;
            ctx.save(); ctx.strokeStyle = 'rgba(228,230,233,.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 1.9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); ctx.stroke(); ctx.restore();
            diamond(ctx, c.x, c.y, c.r * (.7 + .3 * k), '#D5D8DC', '#9A9DA3');
          }
          for (const f of fx) { ctx.save(); ctx.globalAlpha = 1 - f.t / .45; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(f.x, f.y, 10 + f.t * 90, 0, 7); ctx.stroke(); ctx.restore(); }
          hud(ctx, W, 'TIME ' + Math.max(0, Math.ceil(30 - t)) + 's', 'CRYSTALS ' + got);
        },
        down({ x, y }) {
          for (let i = cr.length - 1; i >= 0; i--) { const c = cr[i]; if (Math.hypot(c.x - x, (c.y - y) * .8) < c.r + 16) { cr.splice(i, 1); got++; fx.push({ x: c.x, y: c.y, t: 0 }); break; } }
        },
      };
    });
  }

  // 2. Memory: 8 pairs, 90 seconds. Fewer moves = more points.
  function memory(box, onDone) {
    const S = ['✦', '◆', '●', '▲', '■', '✚', '☾', '❖'];
    const cards = [...S, ...S].map((s, i) => ({ s, i, k: Math.random() })).sort((a, b) => a.k - b.k);
    const wrap = document.createElement('div'); wrap.className = 'game-wrap'; box.appendChild(wrap);
    wrap.innerHTML = '<div class="memory-wrap"><div class="memory-hud"><span id="mt">TIME 90s</span><span id="mm">MOVES 0</span><span id="mp">PAIRS 0/8</span></div><div class="memory-grid"></div></div>';
    const grid = wrap.querySelector('.memory-grid');
    let open = [], matched = [], moves = 0, left = 90, lock = false, done = false;
    const end = (s) => { if (done) return; done = true; clearInterval(timer); onDone(clamp(s)); };
    const paint = () => {
      wrap.querySelector('#mt').textContent = 'TIME ' + left + 's'; wrap.querySelector('#mm').textContent = 'MOVES ' + moves; wrap.querySelector('#mp').textContent = 'PAIRS ' + matched.length / 2 + '/8';
      [...grid.children].forEach((b, i) => { const show = open.includes(i) || matched.includes(i); b.className = 'memory-card' + (show ? ' show' : '') + (matched.includes(i) ? ' ok' : ''); b.textContent = show ? cards[i].s : ''; });
    };
    cards.forEach((c, idx) => {
      const b = document.createElement('button'); grid.appendChild(b);
      b.onclick = () => {
        if (lock || done || open.includes(idx) || matched.includes(idx)) return;
        open.push(idx); paint();
        if (open.length === 2) {
          lock = true; moves++; const [a, c2] = open; paint();
          setTimeout(() => {
            if (cards[a].s === cards[c2].s) { matched.push(a, c2); if (matched.length === 16) { paint(); end(Math.max(15, 100 - (moves - 8) * 7)); } }
            open = []; lock = false; paint();
          }, 650);
        }
      };
    });
    const timer = setInterval(() => { left--; paint(); if (left <= 0) end(matched.length / 2 * 5); }, 1000);
    paint();
    return () => { done = true; clearInterval(timer); wrap.remove(); };
  }

  // 3. Meteor Dodge: survive 40 seconds, drag to steer. 2.5 points per second.
  function meteorDodge(box, onDone) {
    return canvasGame(box, onDone, ({ ctx, W, H, finish }) => {
      let t = 0, spawn = .4, px = W / 2; const py = H - 70, stars = makeStars(W, H), met = [];
      return {
        update(dt) {
          t += dt; spawn -= dt;
          if (spawn <= 0) { met.push({ x: rnd(16, W - 16), y: -30, r: rnd(12, 26), v: rnd(150, 230) + t * 6, rot: rnd(0, 6) }); spawn = Math.max(.22, .7 - t * .012); }
          for (let i = met.length - 1; i >= 0; i--) {
            const m = met[i]; m.y += m.v * dt; m.rot += dt * 2;
            if (m.y > H + 40) { met.splice(i, 1); continue; }
            if (Math.hypot(m.x - px, m.y - py) < m.r + 11) return finish(t * 2.5);
          }
          if (t >= 40) finish(100);
        },
        draw() {
          bg(ctx, W, H, stars, t * 6);
          for (const m of met) {
            ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.rot); ctx.shadowColor = '#9A9DA3'; ctx.shadowBlur = 12; ctx.fillStyle = '#4A4C51';
            ctx.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, rr = m.r * (k % 2 ? .82 : 1); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.restore();
          }
          ctx.save(); ctx.shadowColor = '#fff'; ctx.shadowBlur = 14; ctx.fillStyle = '#E4E6E9';
          ctx.beginPath(); ctx.moveTo(px, py - 16); ctx.lineTo(px + 12, py + 12); ctx.lineTo(px, py + 6); ctx.lineTo(px - 12, py + 12); ctx.closePath(); ctx.fill(); ctx.restore();
          hud(ctx, W, 'SURVIVE ' + t.toFixed(1) + 's / 40s', 'SCORE ' + Math.min(100, Math.round(t * 2.5)));
        },
        down(p) { px = Math.max(14, Math.min(W - 14, p.x)); },
        move(p) { px = Math.max(14, Math.min(W - 14, p.x)); },
      };
    });
  }

  // 4. Space Shooter: auto-fire, drag to steer, 3 lives, 40 seconds. 5 points per asteroid.
  function spaceShooter(box, onDone) {
    return canvasGame(box, onDone, ({ ctx, W, H, finish }) => {
      let t = 0, spawn = .5, fire = 0, px = W / 2, lives = 3, kills = 0, hurt = 0; const py = H - 70, stars = makeStars(W, H), ast = [], bul = [];
      return {
        update(dt) {
          t += dt; spawn -= dt; fire -= dt; hurt = Math.max(0, hurt - dt);
          if (fire <= 0) { bul.push({ x: px, y: py - 18 }); fire = .2; }
          if (spawn <= 0) { const hp = Math.random() < .35 ? 2 : 1; ast.push({ x: rnd(22, W - 22), y: -30, r: 14 + hp * 6, hp, v: rnd(70, 120) + t * 2, rot: rnd(0, 6) }); spawn = Math.max(.42, .9 - t * .01); }
          for (let i = bul.length - 1; i >= 0; i--) { bul[i].y -= 520 * dt; if (bul[i].y < -10) bul.splice(i, 1); }
          for (let i = ast.length - 1; i >= 0; i--) {
            const a = ast[i]; a.y += a.v * dt; a.rot += dt; let removed = false;
            for (let j = bul.length - 1; j >= 0; j--) {
              if (Math.hypot(a.x - bul[j].x, a.y - bul[j].y) < a.r + 3) { bul.splice(j, 1); a.hp--; if (a.hp <= 0) { kills++; ast.splice(i, 1); removed = true; break; } }
            }
            if (removed) continue;
            if (a.y > H + 40) { ast.splice(i, 1); continue; }
            if (Math.hypot(a.x - px, a.y - py) < a.r + 12) { ast.splice(i, 1); lives--; hurt = .4; if (lives <= 0) return finish(kills * 5); }
          }
          if (t >= 40) finish(kills * 5);
        },
        draw() {
          bg(ctx, W, H, stars, t * 8);
          for (const a of ast) {
            ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.rot); ctx.fillStyle = a.hp > 1 ? '#6A6C72' : '#4A4C51'; ctx.shadowColor = '#9A9DA3'; ctx.shadowBlur = 8;
            ctx.beginPath(); for (let k = 0; k < 8; k++) { const ang = k / 8 * Math.PI * 2, rr = a.r * (k % 2 ? .85 : 1); ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); } ctx.closePath(); ctx.fill(); ctx.restore();
          }
          ctx.fillStyle = '#fff'; for (const b of bul) ctx.fillRect(b.x - 1.5, b.y - 8, 3, 12);
          ctx.save(); ctx.globalAlpha = hurt > 0 && Math.floor(hurt * 20) % 2 ? .3 : 1; ctx.shadowColor = '#fff'; ctx.shadowBlur = 14; ctx.fillStyle = '#E4E6E9';
          ctx.beginPath(); ctx.moveTo(px, py - 18); ctx.lineTo(px + 14, py + 14); ctx.lineTo(px, py + 7); ctx.lineTo(px - 14, py + 14); ctx.closePath(); ctx.fill(); ctx.restore();
          hud(ctx, W, 'LIVES ' + '♥'.repeat(Math.max(0, lives)) + '  ' + Math.max(0, Math.ceil(40 - t)) + 's', 'DESTROYED ' + kills);
        },
        down(p) { px = Math.max(16, Math.min(W - 16, p.x)); },
        move(p) { px = Math.max(16, Math.min(W - 16, p.x)); },
      };
    });
  }

  window.Games = { crystal_rush: crystalRush, memory, meteor_dodge: meteorDodge, space_shooter: spaceShooter };
})();
