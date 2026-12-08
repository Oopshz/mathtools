/* ============================================================
 * effects.js — 开心消消乐风格消除特效 + Web Audio 音效
 * ============================================================ */
(function (global) {
  'use strict';

  /* ---------------- 粒子系统（Canvas） ---------------- */
  const canvas = document.getElementById('fx-canvas');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let raf = null;
  let dpr = 1;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const PARTICLE_COLORS = ['#ff5e7e', '#ffd23f', '#4ecdc4', '#7bdff2', '#a78bfa', '#fff', '#ff8a3d'];

  function spawn(x, y, color, count) {
    count = count || 12;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 5.2;
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2.4,
        gravity: .16 + Math.random() * .1,
        life: 34 + Math.random() * 20,
        maxLife: 54,
        size: 3 + Math.random() * 6,
        color: color || PARTICLE_COLORS[i % PARTICLE_COLORS.length],
        rot: Math.random() * Math.PI,
        spin: (Math.random() - .5) * .3,
        kind: i % 3
      });
    }
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function drawStar(c, r, rot) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * .45;
      const a = rot - Math.PI / 2 + i * Math.PI / 5;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
      i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
  }

  function loop() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles = particles.filter(p => p.life > 0);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= .985;
      p.rot += p.spin;
      p.life--;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.translate(p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      if (p.kind === 0) {
        ctx.beginPath(); ctx.arc(0, 0, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 1) {
        drawStar(ctx, p.size * 1.3, p.rot);
      } else {
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * .7);
      }
      ctx.restore();
    }
    if (particles.length) raf = requestAnimationFrame(loop);
    else { raf = null; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
  }

  /** 整行消除：在每个格子中心爆出粒子 */
  function burstRow(rowEl) {
    const cells = rowEl.querySelectorAll('.cell, .gap-cell');
    cells.forEach((cell, i) => {
      const r = cell.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      setTimeout(() => spawn(cx, cy, null, cell.classList.contains('gap-cell') ? 18 : 13), i * 26);
    });
  }

  /** 飘分文字 */
  function scorePopup(x, y, text, color) {
    const el = document.createElement('div');
    el.textContent = text;
    Object.assign(el.style, {
      position: 'fixed', left: x + 'px', top: y + 'px', zIndex: 9997,
      pointerEvents: 'none', font: '800 34px "Comic Sans MS","Microsoft YaHei",sans-serif',
      color: color || '#ffd23f', textShadow: '0 3px 0 rgba(0,0,0,.25),0 0 14px rgba(255,210,63,.8)',
      transform: 'translate(-50%,-50%) scale(.5)', opacity: '0'
    });
    document.body.appendChild(el);
    const anim = el.animate([
      { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
      { transform: 'translate(-50%,-90%) scale(1.25)', opacity: 1, offset: .35 },
      { transform: 'translate(-50%,-190%) scale(1)', opacity: 0 }
    ], { duration: 950, easing: 'cubic-bezier(.2,.9,.3,1)' });
    anim.onfinish = () => el.remove();
  }

  /** 行闪光 */
  function rowFlash(rowEl) {
    const flash = document.createElement('div');
    Object.assign(flash.style, {
      position: 'absolute', inset: '-6px -2px', zIndex: 9, pointerEvents: 'none',
      borderRadius: '24px', background: 'radial-gradient(ellipse,rgba(255,255,255,.98),rgba(255,240,180,.5) 55%,transparent 78%)',
      opacity: '0', transform: 'scaleX(.2)'
    });
    rowEl.appendChild(flash);
    flash.animate([
      { opacity: 0, transform: 'scaleX(.2)' },
      { opacity: 1, transform: 'scaleX(1.05)', offset: .4 },
      { opacity: 0, transform: 'scaleX(1.1)' }
    ], { duration: 420, easing: 'ease-out' }).onfinish = () => flash.remove();
  }

  /** 轻微震屏 */
  function shake(el) {
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    setTimeout(() => el.classList.remove('shake'), 460);
  }

  /* ---------------- Web Audio 音效 ---------------- */
  let audioCtx = null;
  let soundOn = true;

  function getCtx() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }

  function tone(freq, dur, type, vol, delay, slideTo) {
    const c = getCtx();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(.0001, t0);
    gain.gain.linearRampToValueAtTime(vol || .12, t0 + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + .03);
  }

  const SFX = {
    pick()   { tone(720, .07, 'sine', .08); },
    drop()   { tone(880, .09, 'sine', .11); tone(1320, .07, 'triangle', .06, .03); },
    wrong()  { tone(190, .22, 'sawtooth', .09, 0, 120); },
    correct(){ tone(523, .12, 'sine', .1); tone(659, .13, 'sine', .1, .09); tone(784, .16, 'sine', .11, .18); },
    clear()  { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, .16, 'triangle', .075, i * .055)); },
    tick()   { tone(1100, .05, 'square', .05); },
    win()    { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .3, 'sine', .1, i * .12)); },
    lose()   { tone(330, .3, 'sine', .09); tone(262, .45, 'sine', .09, .22); }
  };

  global.Effects = {
    spawn, burstRow, scorePopup, rowFlash, shake, SFX,
    setSound(on) { soundOn = !!on; },
    isSoundOn() { return soundOn; }
  };
})(window);
