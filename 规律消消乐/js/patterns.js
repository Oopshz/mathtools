/* ============================================================
 * patterns.js — 规律数据模型与关卡生成器
 * 支持 9 种规律 × 多个分类维度，每行至少 3 组，难度由浅到深
 * ============================================================ */
(function (global) {
  'use strict';

  // 规律单元：A / B 代表同一分类维度下的两种图形
  const PATTERN_UNITS = {
    AB:            ['A', 'B'],
    AAB:           ['A', 'A', 'B'],
    ABB:           ['A', 'B', 'B'],
    ABC:           ['A', 'B', 'C'],
    AABB:          ['A', 'A', 'B', 'B'],
    ABBB:          ['A', 'B', 'B', 'B'],
    AAAB:          ['A', 'A', 'A', 'B'],
    AAABBB:        ['A', 'A', 'A', 'B', 'B', 'B'],
    // 复合规律：AB / AABB / AAABBB —— 本身即 3 组
    ABAABBAAABBB:  ['A', 'B', 'A', 'A', 'B', 'B', 'A', 'A', 'A', 'B', 'B', 'B']
  };

  const DIFFICULTY = {
    AB: 1, AAB: 2, ABB: 2, ABC: 2,
    AABB: 3, ABBB: 3, AAAB: 3,
    AAABBB: 4, ABAABBAAABBB: 5
  };

  const PATTERN_LABEL = {
    AB: 'ABAB…',
    AAB: 'AABAAB…',
    ABB: 'ABBABB…',
    ABC: 'ABCABC…',
    AABB: 'AABBAABB…',
    ABBB: 'ABBBABBB…',
    AAAB: 'AAABAAAB…',
    AAABBB: 'AAABBBAAABBB…',
    ABAABBAAABBB: 'AB · AABB · AAABBB'
  };

  // 关卡：难度由浅到深，行越靠上越难（学生从最下一行开始解）
  // rowDefs 为显式行序（索引 0 = 最底行 = 先解），用于需要精确锁定"哪一行考哪条规律+哪种素材"的关卡
  const LEVELS = [
    {
      id: 1,
      name: '颜色规律',
      patternDesc: 'AB / AAB / ABB / ABC',
      category: 'color',
      patterns: ['AB', 'AAB', 'ABB', 'ABC'],
      rowCount: 4,
      candidateCount: 4
    },
    {
      id: 2,
      name: '形状规律',
      patternDesc: 'AB / ABC / AABB / ABBB',
      category: 'shape',
      // 自下而上：AB → ABC → AABB → ABBB（圆 / 方 / 三角三种形状）
      rowDefs: [
        { pattern: 'AB',   category: 'shape' },
        { pattern: 'ABC',  category: 'shape' },
        { pattern: 'AABB', category: 'shape' },
        { pattern: 'ABBB', category: 'shape' }
      ],
      rowCount: 4,
      candidateCount: 3
    },
    {
      id: 3,
      name: '混合规律',
      patternDesc: '字母AB / 字母ABC / 图形AAAB / 颜色苹果 · 复合规律',
      category: 'letter',
      // 自下而上：字母AB → 字母ABC → 形状AAAB → 颜色苹果 AB·AABB·AAABBB
      rowDefs: [
        { pattern: 'AB',            category: 'letter' },
        { pattern: 'ABC',           category: 'letter' },
        { pattern: 'AAAB',          category: 'shape'  },
        { pattern: 'ABAABBAAABBB',  category: 'color'  }
      ],
      rowCount: 4,
      candidateCount: 4
    }
  ];

  // 候选池：A/B 为规律中的两种，C/D 为干扰项
  const CANDIDATE_POOL = {
    color: ['A', 'B', 'C', 'D'],
    shape: ['A', 'B', 'C', 'D'],
    quantity: ['A', 'B', 'C', 'D']
  };

  function shuffled(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /**
   * 生成单行：规律重复至少 3 组，随机一个空缺位
   */
  function generateRow(patternKey, rng) {
    const unit = PATTERN_UNITS[patternKey];
    if (!unit) throw new Error('未知规律: ' + patternKey);

    const groups = patternKey === 'ABAABBAAABBB' ? 1 : 3;
    const sequence = [];
    for (let g = 0; g < groups; g++) {
      for (const token of unit) sequence.push(token);
    }

    // 空缺位：避开首尾，保证左右都有参照，更考察规律理解
    // 抽法按"答案类型"均衡：先随机选一个字母类型，再从该字母的合法位置里挑一个。
    // 若直接在全区间均匀抽取，序列中占比高的字母会更常成为答案（如 AAAB 有 83% 是 A），
    // 学生靠"这行哪个图形多就填哪个"就能蒙对，绕开了规律判断本身。
    const positionsByToken = {};
    for (let i = 1; i < sequence.length - 1; i++) {
      const t = sequence[i];
      if (!positionsByToken[t]) positionsByToken[t] = [];
      positionsByToken[t].push(i);
    }
    // 只在首尾出现的字母没有合法缺位，自然被排除在候选之外
    const tokens = Object.keys(positionsByToken);
    const token = tokens[Math.floor(rng() * tokens.length)];
    const spots = positionsByToken[token];
    const gapIndex = spots[Math.floor(rng() * spots.length)];

    return {
      patternKey,
      patternLabel: PATTERN_LABEL[patternKey],
      sequence,
      gapIndex,
      answer: sequence[gapIndex],
      count: sequence.length,
      groups: groups
    };
  }

  /**
   * 生成一个关卡的棋盘（行索引 0 = 最底行，最先解）
   * - 若关卡声明的 rowDefs，则严格按该顺序逐行生成（规律 + 素材一一对应）
   * - 否则退回旧逻辑：把 patterns 按难度升序排列后逐行取用
   */
  function generateBoard(level, rng) {
    rng = rng || Math.random;
    const rows = [];

    if (level.rowDefs) {
      const defs = level.rowDefs;
      for (let i = 0; i < level.rowCount; i++) {
        // 行数多于定义时，重复最后一条
        const def = defs[Math.min(i, defs.length - 1)];
        const row = generateRow(def.pattern, rng);
        row.category = def.category || level.category;
        rows.push(row);
      }
      return rows;
    }

    const sorted = level.patterns.slice().sort((a, b) => DIFFICULTY[a] - DIFFICULTY[b]);
    for (let i = 0; i < level.rowCount; i++) {
      // 从易到难；行数多于规律数时，重复最难的规律
      const key = sorted[Math.min(i, sorted.length - 1)];
      const row = generateRow(key, rng);
      // 行级素材：混合关卡可为每行指定不同分类维度
      const categories = level.rowCategories || [];
      row.category = categories[i] || level.category;
      rows.push(row);
    }
    return rows;
  }

  /**
   * 生成候选图形（同题左右一致，故只在关卡开始时生成一次）
   */
  function generateCandidates(level, answer, rng) {
    rng = rng || Math.random;
    const others = CANDIDATE_POOL[level.category].filter(t => t !== answer);
    const distractors = shuffled(others, rng).slice(0, level.candidateCount - 1);
    return shuffled([answer].concat(distractors), rng);
  }

  global.Patterns = {
    PATTERN_UNITS,
    DIFFICULTY,
    PATTERN_LABEL,
    LEVELS,
    generateRow,
    generateBoard,
    generateCandidates,
    shuffled
  };
})(window);
