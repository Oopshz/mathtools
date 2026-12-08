/* ============================================================
 * game.js — 规律消消乐 主逻辑
 * 同题双屏 PK / 从最下一行解题 / 拖拽填空 / 消除下落 / 计时计分
 * ============================================================ */
(function (global) {
  'use strict';

  const $ = id => document.getElementById(id);
  const BOTTOM_PAD = 10;
  const ROW_STEP = 'calc(var(--row-h) + 8px)';
  const SCORE_PER_ROW = 100;
  const SPEED_BONUS = 30;
  // 速度奖励只在"零失误"时生效，且窗口放宽到 8s：本行读一遍 9~12 格需要时间
  const SPEED_WINDOW = 8000;
  // 错误代价：同一行每错一次扣 30（下限 20），且有错即失去速度奖励。
  // 权重 ≈「一次错 = 两次速度奖励」，使正确率的鉴别力高于速度，
  // 避免"3 个候选轮流试比读规律更快得分"的反向激励。
  const WRONG_PENALTY = 30;
  const SCORE_MIN = 20;
  const MISTAKE_KEY = 'pattern-game-mistakes-v1';
  const MISTAKE_MAX = 200;

  class Game {
    constructor() {
      this.state = 'idle';
      this.duration = 90;
      this.timeLeft = 90;
      this.endAt = 0;
      this.timerId = null;
      this.levelIndex = 0;
      this.board = [];
      this.candidates = [];
      this.drag = null;
      this.selected = { left: null, right: null };
      this.lastTick = -1;
      this.mistakes = this.loadMistakes();
      this.sides = {
        left: this.makeSide('left'),
        right: this.makeSide('right')
      };
      this.bindGlobalUI();
      this.bindMistakeUI();
      this.bindDrag();
      this.updateMistakeBadge();
    }

    makeSide(name) {
      return {
        name,
        rows: [],
        score: 0,
        cleared: 0,
        totalCleared: 0,
        locked: false,
        levelDone: false,
        activeSince: 0
      };
    }

    /* ---------------- 全局 UI ---------------- */
    bindGlobalUI() {
      $('btn-start').addEventListener('click', () => this.startGame());
      $('btn-quit').addEventListener('click', () => this.goHome());
      $('btn-again').addEventListener('click', () => this.startGame());
      $('btn-home').addEventListener('click', () => this.goHome());
      $('btn-next-level').addEventListener('click', () => {
        $('level-overlay').classList.add('hidden');
        if (this.timeLeft <= 0) { this.endGame('time'); return; }
        this.loadLevel(this.levelIndex + 1);
        this.resumeTimer();
      });
      $('sound-toggle').addEventListener('click', () => {
        const on = !Effects.isSoundOn();
        Effects.setSound(on);
        $('sound-toggle').textContent = on ? '🔊' : '🔇';
        $('sound-toggle').classList.toggle('off', !on);
      });
    }

    /* ---------------- 错题看板 ---------------- */
    bindMistakeUI() {
      $('btn-mistakes').addEventListener('click', () => this.openMistakes());
      $('btn-mistakes-result').addEventListener('click', () => this.openMistakes());
      $('btn-close-mistakes').addEventListener('click', () => this.closeMistakes());
      $('mistake-overlay').addEventListener('click', e => {
        if (e.target === $('mistake-overlay')) this.closeMistakes();
      });
      $('btn-clear-mistakes').addEventListener('click', () => {
        if (!window.confirm('确定清空全部错题记录吗？')) return;
        this.mistakes = [];
        this.saveMistakes();
        this.renderMistakes();
        this.updateMistakeBadge();
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') this.closeMistakes();
      });
    }

    loadMistakes() {
      try {
        const raw = localStorage.getItem(MISTAKE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.slice(0, MISTAKE_MAX) : [];
      } catch (e) { return []; }
    }

    saveMistakes() {
      try {
        localStorage.setItem(MISTAKE_KEY, JSON.stringify(this.mistakes.slice(0, MISTAKE_MAX)));
      } catch (e) { /* 隐私模式或空间不足时静默降级为仅内存保存 */ }
    }

    recordMistake(side, rowData, wrongType) {
      const level = Patterns.LEVELS[this.levelIndex];
      this.mistakes.unshift({
        id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        side,
        level: level.id,
        levelName: level.name,
        category: rowData.category,
        pattern: rowData.patternKey,
        patternLabel: rowData.patternLabel,
        sequence: rowData.sequence.slice(),
        gapIndex: rowData.gapIndex,
        answer: rowData.answer,
        wrong: wrongType,
        at: Date.now()
      });
      if (this.mistakes.length > MISTAKE_MAX) this.mistakes.length = MISTAKE_MAX;
      this.saveMistakes();
      this.updateMistakeBadge();
    }

    updateMistakeBadge() {
      const badge = $('mistake-badge');
      const n = this.mistakes.length;
      badge.textContent = n > 99 ? '99+' : n;
      badge.classList.toggle('zero', n === 0);
    }

    openMistakes() {
      this.renderMistakes();
      $('mistake-overlay').classList.remove('hidden');
    }

    closeMistakes() {
      $('mistake-overlay').classList.add('hidden');
    }

    renderMistakes() {
      const list = $('mistake-list');
      list.innerHTML = '';
      $('mistake-summary').textContent = this.mistakes.length
        ? '共 ' + this.mistakes.length + ' 道错题（点击清空可删除全部）'
        : '还没有错题记录，继续保持！';

      if (!this.mistakes.length) {
        const empty = document.createElement('div');
        empty.className = 'mistake-empty';
        empty.textContent = '🌟 暂无错题，孩子们都掌握得很好';
        list.appendChild(empty);
        return;
      }

      this.mistakes.forEach(m => {
        const item = document.createElement('div');
        item.className = 'mistake-item ' + (m.side === 'right' ? 'side-right' : 'side-left');

        const meta = document.createElement('div');
        meta.className = 'mistake-meta';
        const who = document.createElement('span');
        who.className = 'mistake-who';
        who.textContent = m.side === 'right' ? '玩家二 🦊' : '玩家一 🐻';
        const tag = document.createElement('span');
        tag.className = 'mistake-tag';
        tag.textContent = '第' + m.level + '关 · ' + m.levelName + ' · ' + m.patternLabel;
        const time = document.createElement('span');
        time.className = 'mistake-time';
        time.textContent = new Date(m.at).toLocaleString('zh-CN', {
          month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
        });
        meta.appendChild(who); meta.appendChild(tag); meta.appendChild(time);
        item.appendChild(meta);

        const seq = document.createElement('div');
        seq.className = 'mistake-seq';
        m.sequence.forEach((t, i) => {
          const cell = document.createElement('div');
          if (i === m.gapIndex) {
            cell.className = 'mcell gap';
          } else {
            cell.className = 'mcell';
            cell.innerHTML = Graphics.renderItem(m.category, t);
          }
          seq.appendChild(cell);
        });
        item.appendChild(seq);

        const ans = document.createElement('div');
        ans.className = 'mistake-answer';
        ans.innerHTML =
          '<span class="ans-pair"><span class="lbl">选错：</span>' +
            '<span class="wrong-val">' + Graphics.itemLabel(m.category, m.wrong) + '</span></span>' +
          '<span class="ans-pair"><span class="lbl">正确：</span>' +
            '<span class="right-val">' + Graphics.itemLabel(m.category, m.answer) + '</span>' +
            '<span class="mini">' + Graphics.renderItem(m.category, m.answer) + '</span></span>';
        item.appendChild(ans);
        list.appendChild(item);
      });
    }

    showScreen(id) {
      document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
      $(id).classList.add('active');
    }

    startGame() {
      this.duration = parseInt($('select-duration').value, 10) || 90;
      this.timeLeft = this.duration;
      this.levelIndex = 0;
      ['left', 'right'].forEach(side => {
        const s = this.sides[side];
        s.score = 0;
        s.totalCleared = 0;
        s.totalWrongs = 0;
      });
      this.showScreen('game-screen');
      this.loadLevel(0);
      this.startTimer();
    }

    goHome() {
      this.stopTimer();
      this.state = 'idle';
      $('level-overlay').classList.add('hidden');
      this.showScreen('start-screen');
    }

    /* ---------------- 关卡装载 ---------------- */
    loadLevel(index) {
      if (index >= Patterns.LEVELS.length) {
        this.endGame('complete');
        return;
      }
      this.levelIndex = index;
      const level = Patterns.LEVELS[index];
      this.state = 'playing';

      // 同题：棋盘与候选只生成一次，左右共用
      this.board = Patterns.generateBoard(level);
      // 给每行一个稳定 id：board 对象左右共用，错误次数不能挂在行数据上（否则一侧的错会算到另一侧）
      this.board.forEach((d, i) => { d.id = i; });
      const answers = this.board.map(r => r.answer);
      // 候选需覆盖本关出现过的所有答案类型
      this.candidates = this.buildCandidates(level, answers);

      ['left', 'right'].forEach(side => {
        const s = this.sides[side];
        s.rows = [];
        s.cleared = 0;
        s.locked = false;
        s.levelDone = false;
        s.activeSince = 0;
        // 按行 id 记录本侧的错误次数，左右互不影响
        s.wrongCounts = {};
        this.selected[side] = null;
        const boardEl = $('board-' + side);
        boardEl.innerHTML = '';
        const trayEl = $('tray-' + side);
        trayEl.innerHTML = '';
        this.board.forEach((data, i) => {
          const rowEl = this.createRow(data, i);
          boardEl.appendChild(rowEl);
          s.rows.push({ data, el: rowEl, slot: i });
        });
        // 入场动画：先以 entering（opacity:0）入 DOM，下一帧移除触发过渡
        // rAF 在部分环境（后台标签页 / 无绘制帧的 headless）会被节流甚至不触发，
        // 因此追加 setTimeout 兜底，避免整行永久停在 opacity:0 而看不见
        const revealRows = () => s.rows.forEach(r => r.el.classList.remove('entering'));
        requestAnimationFrame(revealRows);
        setTimeout(revealRows, 80);
        this.setActive(side);
        this.updateProgress(side);
        this.updateScore(side);
        document.querySelector('.player[data-side="' + side + '"]').classList.remove('done');
      });

      $('level-badge').textContent = '第 ' + level.id + ' 关';
      $('level-name').textContent = level.name + ' · ' + level.patternDesc;
    }

    buildCandidates(level, answers) {
      // 每关固定三个候选：A / B / C（覆盖本关全部图形类型，顺序随机）
      return Patterns.shuffled(['A', 'B', 'C'], Math.random);
    }

    renderTray(side, category) {
      const tray = $('tray-' + side);
      tray.innerHTML = '';
      this.candidates.forEach(type => {
        const el = document.createElement('div');
        el.className = 'candidate';
        el.dataset.type = type;
        el.dataset.side = side;
        el.setAttribute('aria-label', Graphics.itemLabel(category, type));
        el.innerHTML = Graphics.renderItem(category, type);
        tray.appendChild(el);
      });
    }

    createRow(data, slot) {
      const row = document.createElement('div');
      row.className = 'row entering';
      row.style.setProperty('--count', data.count);
      row.style.setProperty('--bottom', `calc(${BOTTOM_PAD}px + ${slot} * ${ROW_STEP})`);
      row.dataset.pattern = data.patternKey;
      row.dataset.category = data.category;

      data.sequence.forEach((type, i) => {
        const cell = document.createElement('div');
        cell.className = 'cell';
        if (i === data.gapIndex) {
          cell.classList.add('gap-cell');
        } else {
          cell.innerHTML = Graphics.renderItem(data.category, type);
          cell.setAttribute('aria-label', Graphics.itemLabel(data.category, type));
        }
        row.appendChild(cell);
      });
      return row;
    }

    /* ---------------- 当前可解行 ---------------- */
    activeRow(side) {
      const s = this.sides[side];
      return s.rows.length ? s.rows[0] : null;
    }

    setActive(side) {
      const s = this.sides[side];
      document.querySelectorAll('#board-' + side + ' .gap-cell').forEach(g => g.classList.remove('active'));
      if (s.levelDone || !s.rows.length) return;
      const active = s.rows[0];
      const gap = active.el.querySelector('.gap-cell');
      if (gap) gap.classList.add('active');
      // 托盘素材跟随当前行的分类维度（混合关卡按需切换）
      this.renderTray(side, active.data.category);
      s.activeSince = Date.now();
    }

    updateProgress(side) {
      const s = this.sides[side];
      const total = this.board.length;
      const done = s.cleared;
      // 最后一行消除后 rows 已空，done 会等于 total，需一并视为完成，避免出现「第 5 / 4 行」
      $('progress-' + side).textContent = (s.levelDone || done >= total)
        ? '本关全部消除 ✓'
        : '第 ' + (done + 1) + ' / ' + total + ' 行';
    }

    updateScore(side) {
      const chip = $('score-' + side);
      chip.textContent = this.sides[side].score;
      chip.classList.remove('bump');
      void chip.offsetWidth;
      chip.classList.add('bump');
    }

    /* ---------------- 交互：拖拽 + 点选（鼠标/触屏/触控笔通用） ---------------- */
    bindDrag() {
      document.addEventListener('pointerdown', e => {
        const cand = e.target.closest('.candidate');
        if (!cand || this.state !== 'playing') return;
        const side = cand.dataset.side;
        if (this.sides[side].locked || this.sides[side].levelDone) return;
        e.preventDefault();

        const clone = cand.cloneNode(true);
        clone.classList.remove('candidate');
        clone.classList.add('drag-clone');
        clone.removeAttribute('data-side');
        document.body.appendChild(clone);
        moveClone(clone, e.clientX, e.clientY);

        this.drag = {
          side,
          type: cand.dataset.type,
          source: cand,
          clone,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          moved: false,
          hoverGap: null
        };
        Effects.SFX.pick();
      });

      document.addEventListener('pointermove', e => {
        if (!this.drag || e.pointerId !== this.drag.pointerId) return;
        const d = this.drag;
        if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 6) d.moved = true;
        moveClone(d.clone, e.clientX, e.clientY);

        // 触屏时 elementFromPoint 会被 clone 挡住（clone 有 pointer-events:none，不会）
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const gap = el && el.closest('.gap-cell.active');
        const valid = gap && gap.closest('.player').dataset.side === d.side;
        const target = valid ? gap : null;
        if (d.hoverGap && d.hoverGap !== target) d.hoverGap.classList.remove('hover');
        if (target) target.classList.add('hover');
        d.hoverGap = target;
      });

      const finish = e => {
        if (!this.drag || e.pointerId !== this.drag.pointerId) return;
        const d = this.drag;
        const droppedOnGap = !!d.hoverGap;
        if (d.hoverGap) d.hoverGap.classList.remove('hover');
        d.clone.remove();
        this.drag = null;

        if (droppedOnGap) {
          this.clearSelection(d.side);
          this.attemptSolve(d.side, d.type);
        } else if (!d.moved) {
          // 轻点图形 = 选中，随后点空缺即可填入（触屏/鼠标都支持）
          this.toggleSelection(d.side, d.type, d.source);
        }
      };
      document.addEventListener('pointerup', finish);
      document.addEventListener('pointercancel', e => {
        if (this.drag && e.pointerId === this.drag.pointerId) {
          if (this.drag.hoverGap) this.drag.hoverGap.classList.remove('hover');
          this.drag.clone.remove();
          this.drag = null;
        }
      });

      // 点击空缺位：若该侧已选中图形，则提交
      document.addEventListener('pointerup', e => {
        if (this.state !== 'playing' || this.drag) return;
        const gap = e.target.closest && e.target.closest('.gap-cell.active');
        if (!gap) return;
        const side = gap.closest('.player').dataset.side;
        const sel = this.selected[side];
        if (!sel) return;
        e.preventDefault();
        this.clearSelection(side);
        this.attemptSolve(side, sel.type);
      });
    }

    toggleSelection(side, type, sourceEl) {
      const cur = this.selected[side];
      if (cur && cur.type === type) { this.clearSelection(side); return; }
      this.clearSelection(side);
      sourceEl.classList.add('selected');
      this.selected[side] = { type, el: sourceEl };
    }

    clearSelection(side) {
      const cur = this.selected[side];
      if (cur && cur.el) cur.el.classList.remove('selected');
      this.selected[side] = null;
    }

    /* ---------------- 解题判定 ---------------- */
    attemptSolve(side, type) {
      const s = this.sides[side];
      const row = this.activeRow(side);
      if (!row || s.locked || s.levelDone || this.state !== 'playing') return;

      if (type !== row.data.answer) {
        // 错误反馈：抖动 + 音效，图形仍可再次尝试
        // 但错误有代价：本行累计错误次数 → 该行收益递减、且失去速度奖励
        const id = row.data.id;
        s.wrongCounts[id] = (s.wrongCounts[id] || 0) + 1;
        s.totalWrongs = (s.totalWrongs || 0) + 1;
        this.recordMistake(side, row.data, type);
        Effects.SFX.wrong();
        const gap = row.el.querySelector('.gap-cell');
        gap.classList.remove('wrong');
        void gap.offsetWidth;
        gap.classList.add('wrong');
        setTimeout(() => gap.classList.remove('wrong'), 450);
        const bottle = document.querySelector('.player[data-side="' + side + '"] .bottle');
        Effects.shake(bottle);
        return;
      }

      // 正确：锁定该侧，填入 → 整行消除 → 上方下落
      s.locked = true;
      const gap = row.el.querySelector('.gap-cell');
      gap.classList.add('filled');
      gap.innerHTML = Graphics.renderItem(row.data.category, row.data.answer);
      Effects.SFX.drop();

      setTimeout(() => {
        if (this.state === 'result' || this.state === 'idle') return;
        const r = row.el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;

        Effects.rowFlash(row.el);
        Effects.burstRow(row.el);
        Effects.SFX.correct();
        Effects.SFX.clear();

        // 计分：基础 100，本行每错一次 -30（下限 20）；速度奖励只给零失误
        const wrongs = s.wrongCounts[row.data.id] || 0;
        const base = Math.max(SCORE_MIN, SCORE_PER_ROW - wrongs * WRONG_PENALTY);
        const quick = wrongs === 0 && Date.now() - s.activeSince <= SPEED_WINDOW;
        const gain = base + (quick ? SPEED_BONUS : 0);
        s.score += gain;
        s.cleared += 1;
        s.totalCleared += 1;
        this.updateScore(side);
        // 零失误且快=金黄，零失误=绿，有错=橙（孩子能从颜色看出"这次是稳做对的"）
        const popColor = quick ? '#ffd23f' : (wrongs === 0 ? '#7ee0b0' : '#ffa552');
        Effects.scorePopup(cx, cy, '+' + gain, popColor);

        row.el.querySelectorAll('.cell').forEach((cell, i) => {
          setTimeout(() => cell.classList.add('pop'), i * 22);
        });
        row.el.classList.add('clearing');

        setTimeout(() => {
          if (this.state === 'result' || this.state === 'idle') return;
          row.el.remove();
          s.rows.shift();
          s.rows.forEach((r2, idx) => {
            r2.slot = idx;
            r2.el.style.setProperty('--bottom', `calc(${BOTTOM_PAD}px + ${idx} * ${ROW_STEP})`);
          });
          this.updateProgress(side);

          if (!s.rows.length) {
            s.levelDone = true;
            s.locked = true;
            document.querySelector('.player[data-side="' + side + '"]').classList.add('done');
            this.checkLevelDone();
          } else {
            s.locked = false;
            this.setActive(side);
          }
        }, 500);
      }, 170);
    }

    checkLevelDone() {
      if (this.state !== 'playing') return;
      const l = this.sides.left.levelDone;
      const r = this.sides.right.levelDone;
      if (!l || !r) return;
      this.timeLeft = Math.max(0, Math.ceil((this.endAt - Date.now()) / 1000));
      this.stopTimer();
      $('timer-value').textContent = this.timeLeft;
      Effects.SFX.win();
      const isLast = this.levelIndex >= Patterns.LEVELS.length - 1;
      if (isLast) {
        setTimeout(() => this.endGame('complete'), 700);
      } else {
        const level = Patterns.LEVELS[this.levelIndex];
        const next = Patterns.LEVELS[this.levelIndex + 1];
        $('level-overlay-title').textContent = '第 ' + level.id + ' 关 · ' + level.name + ' 完成！';
        $('level-overlay-desc').textContent = '下一关：' + next.name + '（' + next.patternDesc + '）';
        $('level-overlay').classList.remove('hidden');
        this.state = 'transition';
      }
    }

    /* ---------------- 计时 ---------------- */
    startTimer() {
      this.timeLeft = this.duration;
      this.endAt = Date.now() + this.duration * 1000;
      this.runTimer();
    }

    /** 关卡过场后按剩余时间继续计时 */
    resumeTimer() {
      this.endAt = Date.now() + this.timeLeft * 1000;
      this.runTimer();
    }

    runTimer() {
      this.stopTimer();
      $('timer-value').textContent = this.timeLeft;
      $('timer-ring').classList.toggle('urgent', this.timeLeft <= 10);
      this.lastTick = -1;
      this.timerId = setInterval(() => this.tick(), 200);
    }

    tick() {
      if (this.state !== 'playing') return;
      const left = Math.max(0, Math.ceil((this.endAt - Date.now()) / 1000));
      this.timeLeft = left;
      $('timer-value').textContent = left;
      $('timer-ring').classList.toggle('urgent', left <= 10);
      if (left !== this.lastTick && left <= 10 && left > 0) Effects.SFX.tick();
      this.lastTick = left;
      if (left <= 0) this.endGame('time');
    }

    stopTimer() {
      if (this.timerId) clearInterval(this.timerId);
      this.timerId = null;
    }

    /* ---------------- 结算 ---------------- */
    endGame(reason) {
      this.stopTimer();
      this.state = 'result';
      this.drag && this.drag.clone && this.drag.clone.remove();
      this.drag = null;
      $('level-overlay').classList.add('hidden');

      const l = this.sides.left;
      const r = this.sides.right;
      let title, subtitle;
      if (l.score > r.score) {
        title = '玩家一 获胜！'; subtitle = '🐻 规律找得又快又准'; Effects.SFX.win();
      } else if (r.score > l.score) {
        title = '玩家二 获胜！'; subtitle = '🦊 规律找得又快又准'; Effects.SFX.win();
      } else {
        title = '平局！'; subtitle = '两位同学都太棒啦'; Effects.SFX.win();
      }
      if (reason === 'complete') subtitle = '全部关卡完成 · ' + subtitle;

      $('result-title').textContent = title;
      $('result-subtitle').textContent = subtitle;
      $('result-score-left').textContent = l.score;
      $('result-score-right').textContent = r.score;
      // 结算同时给"失误次数"：老师能一眼看出这孩子是稳做对的，还是靠试错蒙过去的
      $('result-detail-left').textContent = '消除 ' + l.totalCleared + ' 行 · 失误 ' + (l.totalWrongs || 0) + ' 次';
      $('result-detail-right').textContent = '消除 ' + r.totalCleared + ' 行 · 失误 ' + (r.totalWrongs || 0) + ' 次';
      setTimeout(() => this.showScreen('result-screen'), 250);
    }
  }

  function moveClone(clone, x, y) {
    clone.style.left = x + 'px';
    clone.style.top = y + 'px';
  }

  /* ============================================================
   * 首页玩法演示：循环播放「找规律 → 填空缺 → 整行消除 → 上方下落」
   * ============================================================ */
  class DemoPlayer {
    constructor() {
      this.stage = $('demo-stage');
      if (!this.stage) return;
      this.board = $('demo-board');
      this.tray = $('demo-candidates');
      this.flyer = $('demo-flyer');
      this.caption = $('demo-caption');
      this.rowH = 48;
      this.rowGap = 8;
      // 从下到上三行；底行 AB[?]BAB，空缺答案 B
      this.layout = [
        { seq: ['A', 'B', 'A', 'B', 'A', 'B'], gap: 3 },
        { seq: ['A', 'B', 'B', 'A', 'B', 'B'], gap: 1 },
        { seq: ['A', 'A', 'B', 'A', 'A', 'B'], gap: 3 }
      ];
      this.timer = null;
      this.step = 0;
      this.start();
    }

    start() {
      this.buildTray();
      this.cycle();
    }

    buildTray() {
      this.tray.innerHTML = '';
      ['A', 'B', 'C'].forEach(t => {
        const el = document.createElement('div');
        el.className = 'demo-cand';
        el.dataset.type = t;
        el.innerHTML = Graphics.renderItem('color', t);
        this.tray.appendChild(el);
      });
    }

    buildRows() {
      this.board.innerHTML = '';
      this.rows = this.layout.map((cfg, i) => {
        const row = document.createElement('div');
        row.className = 'demo-row';
        row.style.bottom = (i * (this.rowH + this.rowGap)) + 'px';
        cfg.seq.forEach((t, j) => {
          const cell = document.createElement('div');
          if (j === cfg.gap) cell.className = 'demo-cell gap';
          else { cell.className = 'demo-cell'; cell.innerHTML = Graphics.renderItem('color', t); }
          row.appendChild(cell);
        });
        this.board.appendChild(row);
        return row;
      });
      this.tray.querySelectorAll('.demo-cand').forEach(c => c.classList.remove('active'));
      this.flyer.style.opacity = '0';
      this.flyer.innerHTML = '';
    }

    say(text) { this.caption.textContent = text; }

    wait(ms, fn) { this.timer = setTimeout(() => { if (fn) fn(); this.step++; this.cycle(); }, ms); }

    cycle() {
      const startVisible = $('start-screen').classList.contains('active');
      if (!startVisible) {
        this.step = 0; // 离开首页时重置，回到首页后从完整瓶子重新演示
        this.timer = setTimeout(() => this.cycle(), 600);
        return;
      }

      switch (this.step) {
        case 0:
          this.buildRows();
          this.say('① 从最下面一行开始找规律');
          this.wait(1500);
          break;
        case 1: {
          const gap = this.rows[0].querySelector('.gap');
          gap.classList.add('hot');
          this.say('② 找到问号处，选对图形');
          this.wait(1200);
          break;
        }
        case 2: {
          this.tray.querySelector('[data-type="B"]').classList.add('active');
          this.say('③ 把正确图形拖进问号处');
          this.wait(1100);
          break;
        }
        case 3: {
          const gap = this.rows[0].querySelector('.gap');
          const gr = gap.getBoundingClientRect();
          const sr = this.stage.getBoundingClientRect();
          this.flyer.innerHTML = Graphics.renderItem('color', 'B');
          this.flyer.style.transition = 'none';
          this.flyer.style.left = '50%';
          this.flyer.style.top = (this.stage.clientHeight - 30) + 'px';
          this.flyer.style.opacity = '1';
          void this.flyer.offsetWidth;
          this.flyer.style.transition = 'left .62s cubic-bezier(.3,.8,.4,1),top .62s cubic-bezier(.3,.8,.4,1)';
          this.flyer.style.left = (gr.left - sr.left + gr.width / 2) + 'px';
          this.flyer.style.top = (gr.top - sr.top + gr.height / 2) + 'px';
          this.wait(720);
          break;
        }
        case 4: {
          const gap = this.rows[0].querySelector('.gap');
          gap.classList.add('filled');
          gap.classList.remove('hot');
          gap.innerHTML = Graphics.renderItem('color', 'B');
          this.flyer.style.opacity = '0';
          this.say('④ 填对了！整行消除');
          this.wait(600);
          break;
        }
        case 5:
          this.rows[0].classList.add('clear');
          this.wait(520);
          break;
        case 6:
          this.rows.shift();
          this.rows.forEach((r, i) => { r.style.bottom = (i * (this.rowH + this.rowGap)) + 'px'; });
          this.say('⑤ 上面的行落下来，继续挑战');
          this.wait(1500);
          break;
        case 7:
          this.say('轮到你了，开始闯关吧！');
          this.wait(1400, () => { this.step = -1; });
          break;
        default:
          this.step = 0;
          this.cycle();
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    global.game = new Game();
    global.demoPlayer = new DemoPlayer();
  });
})(window);
