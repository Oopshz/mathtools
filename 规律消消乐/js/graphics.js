/* ============================================================
 * graphics.js — 卡通图形素材（手绘 SVG，开心消消乐风格）
 * 按颜色 / 按形状 / 按数量 三个分类维度
 * ============================================================ */
(function (global) {
  'use strict';

  let uid = 0;
  const nextId = p => p + '_' + (++uid);

  /* ---------- 按颜色：同款水果，四种颜色 ---------- */
  const FRUIT_COLORS = {
    A: { light: '#ff9a9e', dark: '#e53935', stroke: '#b71c1c', name: '红色' },
    B: { light: '#8fb8ff', dark: '#2962ff', stroke: '#1746b8', name: '蓝色' },
    C: { light: '#ffe082', dark: '#ffb300', stroke: '#d98a00', name: '黄色' },
    D: { light: '#a5d6a7', dark: '#43a047', stroke: '#2b7a30', name: '绿色' }
  };

  function fruitSVG(type) {
    const c = FRUIT_COLORS[type] || FRUIT_COLORS.A;
    const g = nextId('fg');
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="${g}" cx="34%" cy="26%" r="78%">
          <stop offset="0%" stop-color="#fff" stop-opacity=".9"/>
          <stop offset="26%" stop-color="${c.light}"/>
          <stop offset="100%" stop-color="${c.dark}"/>
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="92" rx="25" ry="4.5" fill="rgba(40,80,90,.15)"/>
      <path d="M50 19 C29 19 15 34 15 53 C15 73 30 87 50 87 C70 87 85 73 85 53 C85 34 71 19 50 19 Z"
            fill="url(#${g})" stroke="${c.stroke}" stroke-width="2.6"/>
      <ellipse cx="35" cy="37" rx="12" ry="7.5" fill="#fff" opacity=".55" transform="rotate(-28 35 37)"/>
      <path d="M50 21 C50 9 60 4 69 7 C67 17 60 21 50 21 Z" fill="#5cbf5c" stroke="#2e8b36" stroke-width="1.6"/>
      <path d="M50 21 L50 10" stroke="#8d6e4f" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="39" cy="54" r="4.8" fill="#fff"/><circle cx="40" cy="55" r="2.7" fill="#263238"/>
      <circle cx="61" cy="54" r="4.8" fill="#fff"/><circle cx="60" cy="55" r="2.7" fill="#263238"/>
      <path d="M43 68 Q50 75 57 68" fill="none" stroke="#5d3a24" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="29" cy="64" r="4.2" fill="#ff6b81" opacity=".5"/>
      <circle cx="71" cy="64" r="4.2" fill="#ff6b81" opacity=".5"/>
    </svg>`;
  }

  /* ---------- 按形状：同色，四种形状 ---------- */
  const SHAPE_COLOR = { light: '#ffd18a', dark: '#fb8c3b', stroke: '#dd6a12' };
  const SHAPE_PATHS = {
    circle:   'M50 18 A34 34 0 1 0 50 86 A34 34 0 1 0 50 18 Z',
    square:   'M20 22 L80 22 Q84 22 84 26 L84 78 Q84 82 80 82 L20 82 Q16 82 16 78 L16 26 Q16 22 20 22 Z',
    triangle: 'M50 15 L88 82 Q89 86 84 86 L16 86 Q11 86 12 82 Z',
    star:     'M50 12 L61 37 L88 39 L67 57 L75 84 L50 69 L25 84 L33 57 L12 39 L39 37 Z'
  };
  const SHAPE_TYPES = { A: 'circle', B: 'square', C: 'triangle', D: 'star' };

  function shapeSVG(type) {
    const shape = SHAPE_TYPES[type] || 'circle';
    const g = nextId('sg');
    const c = SHAPE_COLOR;
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${c.light}"/>
          <stop offset="100%" stop-color="${c.dark}"/>
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="92" rx="24" ry="4.5" fill="rgba(40,80,90,.15)"/>
      <path d="${SHAPE_PATHS[shape]}" fill="url(#${g})" stroke="${c.stroke}" stroke-width="2.6" stroke-linejoin="round"/>
      ${shape === 'circle'
        ? '<ellipse cx="36" cy="36" rx="11" ry="7" fill="#fff" opacity=".5" transform="rotate(-28 36 36)"/>'
        : '<path d="M28 34 Q38 25 52 26" fill="none" stroke="#fff" stroke-width="6" opacity=".45" stroke-linecap="round"/>'}
      <circle cx="40" cy="55" r="4.6" fill="#fff"/><circle cx="41" cy="56" r="2.6" fill="#263238"/>
      <circle cx="60" cy="55" r="4.6" fill="#fff"/><circle cx="59" cy="56" r="2.6" fill="#263238"/>
      <path d="M44 68 Q50 74 56 68" fill="none" stroke="#8a4a12" stroke-width="2.4" stroke-linecap="round"/>
      <circle cx="30" cy="64" r="3.8" fill="#ff6b81" opacity=".45"/>
      <circle cx="70" cy="64" r="3.8" fill="#ff6b81" opacity=".45"/>
    </svg>`;
  }

  /* ---------- 按数量：同款星星，1~4 颗 ---------- */
  const QTY_LAYOUT = {
    A: [{ x: 50, y: 52, r: 30 }],
    B: [{ x: 32, y: 52, r: 24 }, { x: 68, y: 52, r: 24 }],
    C: [{ x: 22, y: 52, r: 19 }, { x: 50, y: 52, r: 19 }, { x: 78, y: 52, r: 19 }],
    D: [{ x: 16, y: 52, r: 15.5 }, { x: 38, y: 52, r: 15.5 }, { x: 62, y: 52, r: 15.5 }, { x: 84, y: 52, r: 15.5 }]
  };

  function starPath(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.46;
      const ang = -Math.PI / 2 + i * Math.PI / 5;
      pts.push((cx + rad * Math.cos(ang)).toFixed(1) + ',' + (cy + rad * Math.sin(ang)).toFixed(1));
    }
    return 'M' + pts.join(' L') + ' Z';
  }

  function quantitySVG(type) {
    const stars = QTY_LAYOUT[type] || QTY_LAYOUT.A;
    const g = nextId('qg');
    const shapes = stars.map(s =>
      `<path d="${starPath(s.x, s.y, s.r)}" fill="url(#${g})" stroke="#c2185b" stroke-width="2" stroke-linejoin="round"/>
       <circle cx="${(s.x - s.r * .22).toFixed(1)}" cy="${(s.y - s.r * .22).toFixed(1)}" r="${(s.r * .13).toFixed(1)}" fill="#fff" opacity=".65"/>`
    ).join('');
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ff6fae"/>
          <stop offset="100%" stop-color="#d81b60"/>
        </linearGradient>
      </defs>
      <ellipse cx="50" cy="92" rx="26" ry="4" fill="rgba(40,80,90,.13)"/>
      ${shapes}
    </svg>`;
  }

  /* ---------- 按字母：卡通拟人大写 A / B / C（风格同第一关水果） ---------- */
  // 字母关：统一玫红渐变，唯一差异是字形本身；大写 A/B/C 字形差异最大，最利于一年級辨认
  const LETTER_COLOR = { light: '#ffa8d0', dark: '#e91e78', stroke: '#ad1457', face: '#7a1f4b' };
  // 内部类型 A/B/C 直接渲染为大写字母
  const LETTER_GLYPH = { A: 'A', B: 'B', C: 'C' };

  function letterSVG(type) {
    const c = LETTER_COLOR;
    const glyph = LETTER_GLYPH[type] || type;
    const g = nextId('lg');
    // 字母本身即角色：粗体字母做主体，叠加五官，风格与第一关水果一致
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="${g}" cx="30%" cy="20%" r="86%">
          <stop offset="0%" stop-color="#fff" stop-opacity=".5"/>
          <stop offset="26%" stop-color="${c.light}"/>
          <stop offset="100%" stop-color="${c.dark}"/>
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="93" rx="25" ry="4.5" fill="rgba(40,80,90,.15)"/>
      <text x="50" y="89" text-anchor="middle" font-family="'Comic Sans MS','Arial Rounded MT Bold',Arial,sans-serif"
            font-size="104" font-weight="900" fill="url(#${g})" stroke="${c.stroke}"
            stroke-width="3" stroke-linejoin="round" paint-order="stroke fill">${glyph}</text>
      <ellipse cx="34" cy="34" rx="7" ry="4.5" fill="#fff" opacity=".4" transform="rotate(-30 34 34)"/>
      <circle cx="40" cy="51" r="6.2" fill="#fff" stroke="rgba(0,0,0,.12)" stroke-width=".6"/>
      <circle cx="41" cy="52" r="3.4" fill="#263238"/>
      <circle cx="60" cy="51" r="6.2" fill="#fff" stroke="rgba(0,0,0,.12)" stroke-width=".6"/>
      <circle cx="59" cy="52" r="3.4" fill="#263238"/>
      <circle cx="42" cy="50" r="1.1" fill="#fff"/><circle cx="60" cy="50" r="1.1" fill="#fff"/>
      <path d="M43 67 Q50 75 57 67" fill="none" stroke="${c.face}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="28" cy="62" r="4.8" fill="#ff6b81" opacity=".55"/>
      <circle cx="72" cy="62" r="4.8" fill="#ff6b81" opacity=".55"/>
    </svg>`;
  }

  /** 统一入口：按分类维度 + 类型返回 SVG 字符串 */
  function renderItem(category, type) {
    if (category === 'shape') return shapeSVG(type);
    if (category === 'letter') return letterSVG(type);
    if (category === 'quantity') return quantitySVG(type);
    return fruitSVG(type);
  }

  /** 图形的文字说明（用于无障碍 / 提示） */
  function itemLabel(category, type) {
    const map = {
      color: { A: '红苹果', B: '蓝苹果', C: '黄苹果', D: '绿苹果' },
      shape: { A: '圆形', B: '方形', C: '三角形', D: '星形' },
      quantity: { A: '1颗星', B: '2颗星', C: '3颗星', D: '4颗星' },
      letter: { A: '字母 A', B: '字母 B', C: '字母 C' }
    };
    return (map[category] || map.color)[type] || type;
  }

  global.Graphics = { renderItem, itemLabel, fruitSVG, shapeSVG, quantitySVG };
})(window);
