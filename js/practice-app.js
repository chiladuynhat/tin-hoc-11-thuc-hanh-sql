/**
 * Ứng dụng Kiểm tra Thực hành CSDL & SQL (15 phút — Không trắc nghiệm — Tối đa 2 lần thoát tab)
 */
(function () {
  'use strict';

  const DURATION_SECONDS = 15 * 60;
  const MAX_TAB_SWITCHES = 2;

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatTimer(sec) {
    const s = Math.max(0, sec);
    return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  }

  function formatNowTime() {
    const d = new Date();
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function normalizeSql(raw) {
    return String(raw || '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .trim();
  }

  function stripDiacriticsLower(s) {
    return String(s ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .trim()
      .toLowerCase();
  }

  function formatScore(num) {
    return num.toFixed(2).replace('.', ',');
  }

  const state = {
    examId: PRACTICE_EXAMS[0].id,
    status: 'idle', // 'idle' | 'running' | 'submitted'
    secondsLeft: DURATION_SECONDS,
    timerId: null,
    startedAt: null,
    submittedAt: null,
    submitReason: 'Nộp bài ôn tập',
    tabSwitches: 0,
    tabEvents: [],
    isAway: false,
    lastLeaveTs: 0,
    answers: null,
    grading: null,
    guideLiveChecks: {}
  };

  function getExam() {
    return PRACTICE_EXAMS.find((e) => e.id === state.examId) || PRACTICE_EXAMS[0];
  }

  function isGuidedExam() {
    return Boolean(getExam().isGuided);
  }

  function createEmptyAnswers() {
    return {
      q1: ['', '', ''],
      q2a: '',
      q2b: { col: '', table: '', refCol: '' },
      q2c: { col: '', table: '', refCol: '' },
      q3: { a: '', b: '', c: '', d: '' }
    };
  }

  /* ==================== TIMER & ANTI-TAB-SWITCH ==================== */
  function updateMonitorUI() {
    const timerEl = document.getElementById('timer-display');
    const timerPill = document.getElementById('timer-pill');
    const tabEl = document.getElementById('tab-display');
    const tabPill = document.getElementById('tab-pill');
    const tabLbl = document.getElementById('tab-label');

    timerPill.classList.remove('warn', 'danger', 'guide-mode');
    tabPill.classList.remove('warn', 'danger', 'guide-mode');

    if (isGuidedExam()) {
      timerEl.textContent = 'Tự do';
      if (tabLbl) tabLbl.classList.add('hidden');
      tabEl.textContent = 'Hướng dẫn';
      timerPill.classList.add('guide-mode');
      tabPill.classList.add('guide-mode');
      return;
    }

    if (tabLbl) tabLbl.classList.remove('hidden');
    timerEl.textContent = formatTimer(state.secondsLeft);
    if (state.status === 'running') {
      if (state.secondsLeft <= 120) timerPill.classList.add('danger');
      else if (state.secondsLeft <= 300) timerPill.classList.add('warn');
    }

    tabEl.textContent = `${state.tabSwitches} / ${MAX_TAB_SWITCHES}`;
    if (state.tabSwitches === 1) tabPill.classList.add('warn');
    else if (state.tabSwitches >= MAX_TAB_SWITCHES) tabPill.classList.add('danger');
  }

  function showTabWarning(html) {
    const bar = document.getElementById('tab-warning-bar');
    document.getElementById('tab-warning-text').innerHTML = html;
    bar.classList.remove('hidden');
  }

  function hideTabWarning() {
    document.getElementById('tab-warning-bar').classList.add('hidden');
  }

  function recordTabLeave(trigger) {
    if (state.status !== 'running' || isGuidedExam()) return;
    const now = Date.now();
    // Chống đếm trùng khi blur và visibilitychange kích hoạt cùng lúc
    if (state.isAway || now - state.lastLeaveTs < 1200) return;

    state.isAway = true;
    state.lastLeaveTs = now;
    state.tabSwitches += 1;
    const stamp = formatNowTime();
    state.tabEvents.push({ count: state.tabSwitches, time: stamp, trigger });
    updateMonitorUI();

    if (state.tabSwitches === 1) {
      showTabWarning(
        `Cảnh báo: Bạn vừa rời khỏi trang làm bài (lần 1/${MAX_TAB_SWITCHES} · ${stamp}). Tối đa chỉ được thoát tab ${MAX_TAB_SWITCHES} lần!`
      );
    } else if (state.tabSwitches === MAX_TAB_SWITCHES) {
      showTabWarning(
        `Cảnh báo lần cuối: Bạn đã thoát tab ${MAX_TAB_SWITCHES}/${MAX_TAB_SWITCHES} lần (${stamp}). Rời trang thêm 1 lần nữa hệ thống sẽ tự động nộp bài!`
      );
    } else if (state.tabSwitches > MAX_TAB_SWITCHES) {
      showTabWarning(
        `Cảnh báo: Bạn đã vượt quá số lần thoát tab tối đa (${state.tabSwitches}/${MAX_TAB_SWITCHES} · ${stamp}). Hệ thống đã tự động khóa và nộp bài!`
      );
      submitExam(`Tự động nộp bài do vượt quá giới hạn thoát tab (${state.tabSwitches}/${MAX_TAB_SWITCHES} lần)`);
    }
  }

  function handleReturnFocus() {
    state.isAway = false;
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    state.timerId = setInterval(() => {
      if (state.status !== 'running') {
        stopTimer();
        return;
      }
      state.secondsLeft -= 1;
      updateMonitorUI();
      if (state.secondsLeft <= 0) {
        stopTimer();
        submitExam('Hết giờ 15 phút — Hệ thống tự động nộp bài');
      }
    }, 1000);
  }

  /* ==================== SQL GRADING ENGINE ==================== */
  function buildSeedCreateSql(q3) {
    const colDefs = q3.cols.map((c) => {
      const parts = [c.name, c.type];
      if (c.pk) parts.push('PRIMARY KEY');
      else if (c.notNull) parts.push('NOT NULL');
      return parts.join(' ');
    });
    return `CREATE TABLE ${q3.tableName} (${colDefs.join(', ')});`;
  }

  function buildInsertRowSql(tableName, cols, rowObj) {
    const vals = cols.map((c) => {
      const v = rowObj[c.name];
      return typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
    });
    return `INSERT INTO ${tableName} (${cols.map((c) => c.name).join(', ')}) VALUES (${vals.join(', ')});`;
  }

  function gradeSqlPartA(q3, rawSql) {
    const sql = normalizeSql(rawSql);
    if (!sql) return { pass: false, msg: 'Chưa nhập câu lệnh CREATE TABLE.' };
    const db = new MiniSQL();
    const res = db.execute(sql);
    if (!res.ok) return { pass: false, msg: `Lỗi cú pháp SQL: ${res.error}` };

    const tKey = Object.keys(db.tables).find((k) => k.toLowerCase() === q3.tableName.toLowerCase());
    if (!tKey) return { pass: false, msg: `Chưa tạo đúng bảng tên "${q3.tableName}".` };

    const tbl = db.tables[tKey];
    for (const reqCol of q3.cols) {
      const found = tbl.columns.find((c) => c.name.toLowerCase() === reqCol.name.toLowerCase());
      if (!found) return { pass: false, msg: `Thiếu cột "${reqCol.name}" trong bảng ${q3.tableName}.` };
      if (reqCol.pk && !found.primaryKey) {
        return { pass: false, msg: `Cột "${reqCol.name}" chưa được khai báo PRIMARY KEY.` };
      }
      if (reqCol.notNull && !found.notNull) {
        return { pass: false, msg: `Cột "${reqCol.name}" chưa có ràng buộc NOT NULL.` };
      }
      const reqBaseType = reqCol.type.split('(')[0].toUpperCase();
      const gotBaseType = found.type.split('(')[0].toUpperCase();
      const typeOk =
        gotBaseType === reqBaseType ||
        (reqBaseType === 'VARCHAR' && ['NVARCHAR', 'CHAR', 'TEXT'].includes(gotBaseType)) ||
        (reqBaseType === 'INT' && ['INTEGER', 'SMALLINT', 'BIGINT'].includes(gotBaseType));
      if (!typeOk) {
        return { pass: false, msg: `Cột "${reqCol.name}" cần kiểu ${reqCol.type} (đang khai báo ${found.type}).` };
      }
    }
    return { pass: true, msg: `Tạo bảng ${q3.tableName} đúng cấu trúc, khóa chính và ràng buộc NOT NULL.` };
  }

  function gradeSqlPartB(q3, rawSql) {
    const sql = normalizeSql(rawSql);
    if (!sql) return { pass: false, msg: 'Chưa nhập câu lệnh INSERT INTO.' };
    if (!/^INSERT\s+INTO/i.test(sql)) {
      return { pass: false, msg: 'Cần dùng câu lệnh INSERT INTO ... VALUES (...).' };
    }

    const db = new MiniSQL();
    db.execute(buildSeedCreateSql(q3));
    const res = db.execute(sql);
    if (!res.ok) return { pass: false, msg: `Lỗi thực thi INSERT: ${res.error}` };

    const tbl = db.tables[q3.tableName];
    if (!tbl || tbl.rows.length < 1) {
      return { pass: false, msg: `Chưa thêm được dòng nào vào bảng ${q3.tableName}.` };
    }

    const matched = tbl.rows.some((row) =>
      q3.cols.every((c) => {
        const expected = q3.targetRow[c.name];
        const actual = row[c.name];
        if (typeof expected === 'number') return Number(actual) === expected;
        return stripDiacriticsLower(actual) === stripDiacriticsLower(expected);
      })
    );

    if (!matched) {
      return { pass: false, msg: 'Giá trị các cột vừa chèn chưa khớp đúng yêu cầu đề bài.' };
    }
    return { pass: true, msg: `Đã thêm chính xác bản ghi vào bảng ${q3.tableName}.` };
  }

  function gradeSqlPartC(q3, rawSql) {
    const sql = normalizeSql(rawSql);
    if (!sql) return { pass: false, msg: 'Chưa nhập câu lệnh UPDATE.' };
    if (!/^UPDATE\s+/i.test(sql)) return { pass: false, msg: 'Cần sử dụng câu lệnh UPDATE ... SET ... WHERE ....' };

    const pkName = q3.cols.find((c) => c.pk).name;
    const db = new MiniSQL();
    db.execute(buildSeedCreateSql(q3));
    db.execute(buildInsertRowSql(q3.tableName, q3.cols, q3.decoyRow));
    db.execute(buildInsertRowSql(q3.tableName, q3.cols, q3.targetRow));

    const res = db.execute(sql);
    if (!res.ok) return { pass: false, msg: `Lỗi thực thi UPDATE: ${res.error}` };

    const tbl = db.tables[q3.tableName];
    const targetAfter = tbl.rows.find((r) => String(r[pkName]).toLowerCase() === String(q3.targetRow[pkName]).toLowerCase());
    const decoyAfter = tbl.rows.find((r) => String(r[pkName]).toLowerCase() === String(q3.decoyRow[pkName]).toLowerCase());

    if (!targetAfter || Number(targetAfter[q3.updateCol]) !== q3.updateVal) {
      return {
        pass: false,
        msg: `Giá trị ${q3.updateCol} của bản ghi ${q3.targetRow[pkName]} chưa được cập nhật thành ${q3.updateVal}.`
      };
    }
    if (decoyAfter && Number(decoyAfter[q3.updateCol]) !== q3.decoyRow[q3.updateCol]) {
      return {
        pass: false,
        msg: `Thiếu hoặc sai điều kiện WHERE nên đã sửa nhầm cả các dòng khác trong bảng!`
      };
    }
    return { pass: true, msg: `Cập nhật chính xác ${q3.updateCol} = ${q3.updateVal} cho đúng bản ghi mục tiêu.` };
  }

  function gradeSqlPartD(q3, rawSql) {
    const sql = normalizeSql(rawSql);
    if (!sql) return { pass: false, msg: 'Chưa nhập câu lệnh DELETE FROM.' };
    if (!/^DELETE\s+FROM/i.test(sql)) return { pass: false, msg: 'Cần dùng câu lệnh DELETE FROM ... WHERE ....' };

    const pkName = q3.cols.find((c) => c.pk).name;
    const db = new MiniSQL();
    db.execute(buildSeedCreateSql(q3));
    db.execute(buildInsertRowSql(q3.tableName, q3.cols, q3.decoyRow));
    db.execute(buildInsertRowSql(q3.tableName, q3.cols, q3.targetRow));

    const res = db.execute(sql);
    if (!res.ok) return { pass: false, msg: `Lỗi thực thi DELETE: ${res.error}` };

    const tbl = db.tables[q3.tableName];
    const targetStillThere = tbl.rows.some(
      (r) => String(r[pkName]).toLowerCase() === String(q3.targetRow[pkName]).toLowerCase()
    );
    const decoyStillThere = tbl.rows.some(
      (r) => String(r[pkName]).toLowerCase() === String(q3.decoyRow[pkName]).toLowerCase()
    );

    if (targetStillThere) {
      return { pass: false, msg: `Dòng có ${pkName} = '${q3.targetRow[pkName]}' vẫn chưa bị xóa.` };
    }
    if (!decoyStillThere) {
      return { pass: false, msg: `Thiếu điều kiện WHERE nên đã xóa sạch toàn bộ bảng!` };
    }
    return { pass: true, msg: `Xóa đúng duy nhất dòng có ${pkName} = '${q3.targetRow[pkName]}'.` };
  }

  function gradeExam() {
    const ex = getExam();
    const a = state.answers;
    const items = [];

    // Câu 1 (3 ý × 0,25 = 0,75)
    const q1Results = ex.q1.items.map((item, idx) => {
      const pass = a.q1[idx] === item.correct;
      items.push({
        label: `Câu 1${String.fromCharCode(97 + idx)} — ${item.label.replace(/^[a-c]\)\s*/, '')}`,
        pass,
        points: pass ? 0.25 : 0,
        detail: pass ? 'Đúng' : `Chọn "${a.q1[idx] || 'trống'}" · Đáp án: ${item.correct}`
      });
      return { pass, expected: item.correct, explain: item.explain };
    });

    // Câu 2a (0,25)
    const q2aPass = a.q2a === ex.q2.aCorrect;
    items.push({
      label: `Câu 2a — Khóa ngoại bảng ${ex.q2.childTable}`,
      pass: q2aPass,
      points: q2aPass ? 0.25 : 0,
      detail: q2aPass ? 'Đúng' : `Chọn "${a.q2a || 'trống'}" · Đáp án: ${ex.q2.aCorrect}`
    });

    // Câu 2b & 2c (chấp nhận mọi thứ tự giữa 2 liên kết hợp lệ không trùng nhau)
    const linkSig = (l) => `${l.col}|${l.table}|${l.refCol}`;
    const expectedSigs = ex.q2.expectedLinks.map((l) => `${l.childCol}|${l.refTable}|${l.refCol}`);

    const bSig = linkSig(a.q2b);
    const cSig = linkSig(a.q2c);
    const q2bPass = expectedSigs.includes(bSig);
    const q2cPass = expectedSigs.includes(cSig) && cSig !== bSig;

    // Add exact per-part error breakdown helper for inline AI hints in Câu 2b/2c
    function explainFkMismatch(chosen, expectedLinks, otherChosen, otherPassed) {
      if (!chosen.col && !chosen.table && !chosen.refCol) {
        return `Chưa chọn đủ 3 ô. Bạn cần chọn cột khóa ngoại ở ${ex.q2.childTable}, bảng gốc tương ứng và cột khóa chính của bảng gốc đó.`;
      }
      if (!chosen.col || !chosen.table || !chosen.refCol) {
        const missing = [];
        if (!chosen.col) missing.push(`Trường ở ${ex.q2.childTable}`);
        if (!chosen.table) missing.push('Bảng tham chiếu');
        if (!chosen.refCol) missing.push('Trường tham chiếu');
        return `Còn thiếu ô: ${missing.join(', ')}.`;
      }
      const chosenSig = `${chosen.col}|${chosen.table}|${chosen.refCol}`;
      const otherSig = `${otherChosen.col}|${otherChosen.table}|${otherChosen.refCol}`;
      if (otherPassed && chosenSig === otherSig) {
        return `Bị trùng với liên kết ở ý kia! Hãy chọn cặp khóa ngoại còn lại của bảng ${ex.q2.childTable}.`;
      }
      const matchByCol = expectedLinks.find((l) => l.childCol === chosen.col);
      if (!matchByCol) {
        return `Cột "${chosen.col}" không phải là khóa ngoại của bảng ${ex.q2.childTable} (chỉ chọn 1 trong 2 cột mã: ${expectedLinks.map((l) => l.childCol).join(' hoặc ')}).`;
      }
      if (chosen.table !== matchByCol.refTable) {
        return `Đúng cột "${chosen.col}" nhưng sai bảng tham chiếu: "${chosen.col}" thuộc bảng "${matchByCol.refTable}", không phải "${chosen.table}".`;
      }
      if (chosen.refCol !== matchByCol.refCol) {
        return `Đúng cột và đúng bảng nhưng sai trường khóa chính: phải tham chiếu tới "${matchByCol.refTable}.${matchByCol.refCol}".`;
      }
      return 'Liên kết tham chiếu chưa khớp.';
    }

    const q2bExplain = !q2bPass ? explainFkMismatch(a.q2b, ex.q2.expectedLinks, a.q2c, false) : '';
    const q2cExplain = !q2cPass ? explainFkMismatch(a.q2c, ex.q2.expectedLinks, a.q2b, q2bPass) : '';

    items.push({
      label: 'Câu 2b — Liên kết tham chiếu thứ nhất',
      pass: q2bPass,
      points: q2bPass ? 0.25 : 0,
      detail: q2bPass ? 'Đúng' : q2bExplain
    });
    items.push({
      label: 'Câu 2c — Liên kết tham chiếu thứ hai',
      pass: q2cPass,
      points: q2cPass ? 0.25 : 0,
      detail: q2cPass ? 'Đúng' : q2cExplain
    });

    // Câu 3 (4 ý × 0,25 = 1,00)
    const r3a = gradeSqlPartA(ex.q3, a.q3.a);
    const r3b = gradeSqlPartB(ex.q3, a.q3.b);
    const r3c = gradeSqlPartC(ex.q3, a.q3.c);
    const r3d = gradeSqlPartD(ex.q3, a.q3.d);

    [
      { key: '3a', name: 'CREATE TABLE', r: r3a },
      { key: '3b', name: 'INSERT INTO', r: r3b },
      { key: '3c', name: 'UPDATE ... SET ... WHERE', r: r3c },
      { key: '3d', name: 'DELETE FROM ... WHERE', r: r3d }
    ].forEach((x) => {
      items.push({
        label: `Câu ${x.key} — ${x.name}`,
        pass: x.r.pass,
        points: x.r.pass ? 0.25 : 0,
        detail: x.r.msg
      });
    });

    const total = items.reduce((sum, it) => sum + it.points, 0);
    return {
      total,
      maxTotal: 2.5,
      q1Results,
      q2aPass,
      q2bPass,
      q2cPass,
      q2bExplain,
      q2cExplain,
      q3Results: { a: r3a, b: r3b, c: r3c, d: r3d },
      items
    };
  }

  /* ==================== ACTIONS ==================== */
  function startExam() {
    if (state.status === 'running') return;
    state.status = 'running';
    state.secondsLeft = DURATION_SECONDS;
    state.startedAt = formatNowTime();
    state.submittedAt = null;
    state.submitReason = isGuidedExam() ? 'Hoàn thành Đề 06 (Hướng dẫn)' : 'Nộp bài ôn tập';
    state.tabSwitches = 0;
    state.tabEvents = [];
    state.isAway = false;
    state.lastLeaveTs = 0;
    state.answers = createEmptyAnswers();
    state.grading = null;
    state.guideLiveChecks = {};
    hideTabWarning();

    updateMonitorUI();
    renderAll();
    if (!isGuidedExam()) startTimer();
  }

  function submitExam(reason) {
    if (state.status !== 'running') return;
    stopTimer();
    state.status = 'submitted';
    state.submittedAt = formatNowTime();
    state.submitReason = reason || 'Nộp bài ôn tập';
    state.grading = gradeExam();

    updateMonitorUI();
    renderAll();
    const resEl = document.getElementById('result-summary');
    if (resEl) resEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function resetExam(newExamId) {
    stopTimer();
    if (newExamId) state.examId = newExamId;
    state.secondsLeft = DURATION_SECONDS;
    state.startedAt = isGuidedExam() ? formatNowTime() : null;
    state.submittedAt = null;
    state.tabSwitches = 0;
    state.tabEvents = [];
    state.isAway = false;
    state.answers = createEmptyAnswers();
    state.grading = null;
    state.guideLiveChecks = {};
    // Đề 06 (Hướng dẫn) mở khóa sẵn để học sinh thực hành ngay lập tức
    state.status = isGuidedExam() ? 'running' : 'idle';
    hideTabWarning();

    window.PracticeExamBridge = {
      getContext() {
        return {
          exam: getExam(),
          status: state.status,
          answers: state.answers,
          grading: state.grading,
          isGuided: isGuidedExam()
        };
      }
    };

    updateMonitorUI();
    renderAll();
  }

  function downloadReport() {
    if (state.status !== 'submitted' || !state.grading) return;
    const ex = getExam();
    const g = state.grading;
    const name = document.getElementById('student-name').value.trim() || '(Chưa nhập họ tên)';
    const cls = document.getElementById('student-class').value.trim() || '(Chưa nhập lớp)';
    const elapsed = DURATION_SECONDS - state.secondsLeft;

    const lines = [
      'BIÊN BẢN BÀI KIỂM TRA THỰC HÀNH TIN HỌC 11 (B13 & B14)',
      '======================================================',
      `Họ và tên       : ${name}`,
      `Lớp             : ${cls}`,
      `Đề thực hành    : ${ex.code} — ${ex.title}`,
      `Bắt đầu / Nộp   : ${state.startedAt || '--'} -> ${state.submittedAt || '--'} (Thời gian làm: ${formatTimer(elapsed)})`,
      `Trạng thái nộp  : ${state.submitReason}`,
      `Số lần thoát tab: ${state.tabSwitches} / ${MAX_TAB_SWITCHES} (tối đa)`,
      ...(state.tabEvents.length
        ? state.tabEvents.map((ev) => `  - Lần ${ev.count} lúc ${ev.time} (${ev.trigger})`)
        : ['  - Không vi phạm thoát tab']),
      '',
      `TỔNG ĐIỂM       : ${formatScore(g.total)} / ${formatScore(g.maxTotal)} điểm`,
      '',
      'CHI TIẾT CHẤM ĐIỂM:',
      ...g.items.map(
        (it) => `[${it.pass ? 'ĐÚNG +0,25đ' : 'SAI  +0,00đ'}] ${it.label} — ${it.detail}`
      ),
      '',
      'BÀI LÀM CÂU 3 (SQL TỰ GÕ):',
      '--- 3a (CREATE TABLE) ---',
      state.answers.q3.a || '(Trống)',
      '--- 3b (INSERT INTO) ---',
      state.answers.q3.b || '(Trống)',
      '--- 3c (UPDATE) ---',
      state.answers.q3.c || '(Trống)',
      '--- 3d (DELETE FROM) ---',
      state.answers.q3.d || '(Trống)'
    ];

    const blob = new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = stripDiacriticsLower(name).replace(/[^a-z0-9]+/g, '_') || 'hocsinh';
    a.href = url;
    a.download = `BienBan_TH_SQL_${ex.id}_${safeName}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ==================== RENDERING ==================== */
  function renderExamSelector() {
    const wrap = document.getElementById('exam-selector');
    const locked = state.status === 'running' && !isGuidedExam();
    wrap.innerHTML = PRACTICE_EXAMS.map(
      (ex) =>
        `<button type="button" class="exam-chip ${ex.isGuided ? 'guide-chip' : ''} ${
          ex.id === state.examId ? 'active' : ''
        }" data-ex="${ex.id}" ${locked ? 'disabled' : ''}>${esc(ex.code)}</button>`
    ).join('');

    wrap.querySelectorAll('.exam-chip').forEach((btn) => {
      btn.addEventListener('click', () => resetExam(btn.dataset.ex));
    });

    const startBtn = document.getElementById('btn-start');
    const randBtn = document.getElementById('btn-random');
    const nameIn = document.getElementById('student-name');
    const classIn = document.getElementById('student-class');

    if (isGuidedExam()) {
      startBtn.textContent = 'Đang ở chế độ Hướng dẫn';
      startBtn.disabled = true;
      randBtn.disabled = false;
      nameIn.disabled = false;
      classIn.disabled = false;
    } else if (state.status === 'running') {
      startBtn.textContent = 'Đang làm bài...';
      startBtn.disabled = true;
      randBtn.disabled = true;
      nameIn.disabled = true;
      classIn.disabled = true;
    } else {
      startBtn.textContent = state.status === 'submitted' ? 'Bắt đầu lượt mới (15 phút)' : 'Bắt đầu ôn tập (15 phút)';
      startBtn.disabled = false;
      randBtn.disabled = false;
      nameIn.disabled = false;
      classIn.disabled = false;
    }

    document.getElementById('btn-submit').disabled = state.status !== 'running';
    document.getElementById('btn-download').disabled = state.status !== 'submitted';
  }

  function renderProblemStatement() {
    const ex = getExam();
    const lockNote =
      state.status === 'idle'
        ? `<div class="paper-lock-note">Nhập <strong>Họ và tên</strong>, <strong>Lớp</strong> rồi nhấn <strong>"Bắt đầu ôn tập (15 phút)"</strong> ở trên để mở khóa bài làm, chạy đồng hồ đếm ngược 15:00 và kích hoạt bộ đếm thoát tab (tối đa 2 lần).</div>`
        : '';

    const sampleRows = ex.sampleTable.rows
      .map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
      .join('');

    const plannedHtml = ex.plannedTables
      .map(
        (pt) => `
          <div class="tbl-caption">${esc(pt.title)}</div>
          <div class="tbl-scroll">
            <table class="exam-table">
              <thead><tr>${pt.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
              <tbody><tr>${pt.cols.map(() => '<td class="blank-cell"></td>').join('')}</tr></tbody>
            </table>
          </div>
        `
      )
      .join('');

    const guideOverviewHtml = ex.isGuided && ex.guideNotes
      ? `
        <div class="guide-box">
          <div class="guide-box-title">Mẹo đọc đề 30 giây áp dụng cho TẤT CẢ Đề 01–05 và đề thật</div>
          <ul class="guide-steps">
            ${ex.guideNotes.overview.map((s) => `<li>${esc(s)}</li>`).join('')}
          </ul>
        </div>
      `
      : '';

    document.getElementById('problem-statement').innerHTML = `
      ${lockNote}
      <div class="sec-header">
        <div class="sec-title-wrap">
          <span class="q-badge">${ex.isGuided ? 'Đề hướng dẫn' : 'Đề bài'}</span>
          <h2 class="sec-title">${esc(ex.title)} (${esc(ex.code)})</h2>
        </div>
      </div>
      <p>${esc(ex.intro)}</p>
      <div class="schema-bullets">
        ${ex.tablesInfo
          .map((t) => `<div>• <strong>${esc(t.sig)}:</strong> ${esc(t.desc)}</div>`)
          .join('')}
      </div>
      ${guideOverviewHtml}
      <div class="tbl-caption">${esc(ex.sampleTable.title)}</div>
      <div class="tbl-scroll">
        <table class="exam-table">
          <thead><tr>${ex.sampleTable.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
          <tbody>${sampleRows}</tbody>
        </table>
      </div>
      ${plannedHtml}
    `;
  }

  function renderQ1() {
    const ex = getExam();
    const a = state.answers;
    const disabled = state.status !== 'running';
    const g = state.grading;

    const html = ex.q1.items
      .map((item, idx) => {
        const val = a.q1[idx];
        let cls = 'exam-select';
        if (g) cls += g.q1Results[idx].pass ? ' correct' : ' wrong';
        return `
          <div class="q-field">
            <label class="q-field-label" for="q1-${idx}">${esc(item.label)}</label>
            <select id="q1-${idx}" class="${cls}" data-q1="${idx}" ${disabled ? 'disabled' : ''}>
              <option value="">-- Chọn khóa chính --</option>
              ${item.options
                .map((opt) => `<option value="${esc(opt)}" ${val === opt ? 'selected' : ''}>${esc(opt)}</option>`)
                .join('')}
            </select>
            ${
              g
                ? `<div class="inline-feedback ${g.q1Results[idx].pass ? 'ok' : 'err'}">${
                    g.q1Results[idx].pass ? '✓ Đúng (+0,25đ). ' : `✕ Đáp án: <strong>${esc(item.correct)}</strong>. `
                  }${esc(item.explain)}</div>`
                : ''
            }
          </div>
        `;
      })
      .join('');

    const guideQ1 = ex.isGuided && ex.guideNotes
      ? `
        <div class="guide-box">
          <div class="guide-box-title">Hướng dẫn từng bước làm Câu 1 (Khóa chính)</div>
          <ul class="guide-steps">
            ${ex.guideNotes.q1.map((s) => `<li>${esc(s)}</li>`).join('')}
          </ul>
        </div>
      `
      : '';

    const sec = document.getElementById('section-q1');
    sec.innerHTML = `
      <div class="sec-header">
        <div class="sec-title-wrap">
          <span class="q-badge">Câu 1</span>
          <h2 class="sec-title">Khóa chính (B13, NB)</h2>
        </div>
        <span class="sec-points">0,75 điểm</span>
      </div>
      ${guideQ1}
      <div class="q1-grid">${html}</div>
    `;

    sec.querySelectorAll('select[data-q1]').forEach((sel) => {
      sel.addEventListener('change', () => {
        state.answers.q1[Number(sel.dataset.q1)] = sel.value;
      });
    });
  }

  function renderFkPreviewText(childTable, obj) {
    const left = `${childTable}.${obj.col || '?'}`;
    const right = `${obj.table || '?'}.${obj.refCol || '?'}`;
    return `${left} → ${right}`;
  }

  function renderQ2() {
    const ex = getExam();
    const q2 = ex.q2;
    const a = state.answers;
    const disabled = state.status !== 'running';
    const g = state.grading;

    const aCls = g ? (g.q2aPass ? 'exam-select correct' : 'exam-select wrong') : 'exam-select';

    function renderTriple(partKey, heading, hint, passState) {
      const obj = a[partKey];
      const previewCls =
        g ? (passState ? 'fk-preview-line is-ok' : 'fk-preview-line is-err') : 'fk-preview-line';

      return `
        <div class="q2-block">
          <div class="q-field-label">${esc(heading)}</div>
          <div class="q2-sub-hint">${esc(hint)}</div>
          <div class="fk-triple-grid">
            <div class="q-field">
              <label class="small muted" for="${partKey}-col">Trường ở ${esc(q2.childTable)}</label>
              <select id="${partKey}-col" class="exam-select" data-fk-part="${partKey}" data-fk-field="col" ${
        disabled ? 'disabled' : ''
      }>
                <option value="">-- Chọn trường --</option>
                ${q2.childCols.map((c) => `<option value="${esc(c)}" ${obj.col === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select>
            </div>
            <div class="q-field">
              <label class="small muted" for="${partKey}-table">Bảng tham chiếu</label>
              <select id="${partKey}-table" class="exam-select" data-fk-part="${partKey}" data-fk-field="table" ${
        disabled ? 'disabled' : ''
      }>
                <option value="">-- Chọn bảng --</option>
                ${q2.refTables.map((t) => `<option value="${esc(t)}" ${obj.table === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
              </select>
            </div>
            <div class="q-field">
              <label class="small muted" for="${partKey}-refcol">Trường tham chiếu</label>
              <select id="${partKey}-refcol" class="exam-select" data-fk-part="${partKey}" data-fk-field="refCol" ${
        disabled ? 'disabled' : ''
      }>
                <option value="">-- Chọn khóa chính --</option>
                ${q2.refCols.map((c) => `<option value="${esc(c)}" ${obj.refCol === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="${previewCls}" id="preview-${partKey}">${esc(renderFkPreviewText(q2.childTable, obj))}</div>
          ${
            g
              ? `<div class="inline-feedback ${passState ? 'ok' : 'err'}">${
                  passState
                    ? '✓ Liên kết tham chiếu đúng (+0,25đ).'
                    : `<div class="inline-ai-head"><span class="inline-ai-badge">AI soi lỗi</span><strong>✕ Sai liên kết tham chiếu</strong></div><div class="inline-ai-text">${esc(
                        partKey === 'q2b' ? g.q2bExplain : g.q2cExplain
                      )}</div>`
                }</div>`
              : ''
          }
        </div>
      `;
    }

    const guideQ2a = ex.isGuided && ex.guideNotes
      ? `<div class="guide-box"><div class="guide-box-title">Hướng dẫn Câu 2a</div><div>${esc(ex.guideNotes.q2a)}</div></div>`
      : '';

    const guideQ2bc = ex.isGuided && ex.guideNotes
      ? `
        <div class="guide-box">
          <div class="guide-box-title">Hướng dẫn Câu 2b &amp; 2c (Ghép 3 ô liên kết tham chiếu)</div>
          <ul class="guide-steps">
            ${ex.guideNotes.q2bc.map((s) => `<li>${esc(s)}</li>`).join('')}
          </ul>
        </div>
      `
      : '';

    const sec = document.getElementById('section-q2');
    sec.innerHTML = `
      <div class="sec-header">
        <div class="sec-title-wrap">
          <span class="q-badge">Câu 2</span>
          <h2 class="sec-title">Khóa ngoại &amp; Tham chiếu (B13, TH)</h2>
        </div>
        <span class="sec-points">0,75 điểm</span>
      </div>

      ${guideQ2a}

      <div class="q2-block">
        <label class="q-field-label" for="q2a-sel" style="display:block;margin-bottom:6px;">${esc(q2.aLabel)}</label>
        <select id="q2a-sel" class="${aCls}" ${disabled ? 'disabled' : ''}>
          <option value="">-- Chọn các trường khóa ngoại --</option>
          ${q2.aOptions.map((o) => `<option value="${esc(o)}" ${a.q2a === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}
        </select>
        ${
          g
            ? `<div class="inline-feedback ${g.q2aPass ? 'ok' : 'err'}">${
                g.q2aPass ? '✓ Đúng (+0,25đ). ' : `✕ Đáp án: <strong>${esc(q2.aCorrect)}</strong>. `
              }${esc(q2.aExplain)}</div>`
            : ''
        }
      </div>

      ${guideQ2bc}

      ${renderTriple(
        'q2b',
        'b) Liên kết tham chiếu thứ nhất (0,25 điểm)',
        `Tự chọn trường ở ${q2.childTable}, bảng tham chiếu và trường khóa chính tương ứng.`,
        g ? g.q2bPass : false
      )}

      ${renderTriple(
        'q2c',
        'c) Liên kết tham chiếu thứ hai (0,25 điểm)',
        `Tự chọn khóa ngoại còn lại ở ${q2.childTable}, bảng tham chiếu và trường khóa chính tương ứng.`,
        g ? g.q2cPass : false
      )}
    `;

    document.getElementById('q2a-sel').addEventListener('change', (e) => {
      state.answers.q2a = e.target.value;
    });

    sec.querySelectorAll('select[data-fk-part]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const part = sel.dataset.fkPart;
        const field = sel.dataset.fkField;
        state.answers[part][field] = sel.value;
        document.getElementById(`preview-${part}`).textContent = renderFkPreviewText(q2.childTable, state.answers[part]);
      });
    });
  }

  function renderQ3() {
    const ex = getExam();
    const q3 = ex.q3;
    const a = state.answers.q3;
    const disabled = state.status !== 'running';
    const g = state.grading;

    const keys = ['a', 'b', 'c', 'd'];

    const itemsHtml = keys
      .map((k) => {
        const res = g ? g.q3Results[k] : null;
        const liveRes = !g && ex.isGuided ? state.guideLiveChecks[k] : null;
        const shownRes = res || liveRes;
        const cls = shownRes ? (shownRes.pass ? 'sql-textarea correct' : 'sql-textarea wrong') : 'sql-textarea';
        const gInfo = ex.isGuided && ex.guideNotes ? ex.guideNotes.q3[k] : null;

        const guideBlock = gInfo
          ? `
            <div class="guide-box">
              <div class="guide-box-title">Công thức chuẩn &amp; Cách viết từng dòng cho Câu 3${k}</div>
              <pre class="guide-formula"><code>${esc(gInfo.formula)}</code></pre>
              <ul class="guide-steps">
                ${gInfo.steps.map((st) => `<li>${esc(st)}</li>`).join('')}
              </ul>
            </div>
          `
          : '';

        const guideTools =
          ex.isGuided && !disabled
            ? `
              <div class="guide-sql-tools">
                <button type="button" class="btn btn-dark btn-mini" data-guide-check="${k}">Kiểm tra riêng câu 3${k}</button>
                <button type="button" class="btn btn-outline btn-mini" data-guide-fill="${k}">Điền câu mẫu 3${k} để xem</button>
              </div>
            `
            : '';

        return `
          <div class="sql-item">
            <label class="sql-prompt" for="sql-${k}" style="display:block;">${esc(q3.prompts[k])}</label>
            ${guideBlock}
            <textarea
              id="sql-${k}"
              class="${cls}"
              data-sql-key="${k}"
              spellcheck="false"
              ${disabled ? 'disabled' : ''}
            >${esc(a[k])}</textarea>
            ${guideTools}
            ${
              shownRes
                ? (() => {
                    if (shownRes.pass) {
                      return `<div class="inline-feedback ok"><strong>✓ Đúng (+0,25đ):</strong> ${esc(shownRes.msg)}</div>`;
                    }
                    const aiDiag =
                      typeof window !== 'undefined' && window.SqlAiCoach && window.SqlAiCoach.diagnoseSqlStatement
                        ? window.SqlAiCoach.diagnoseSqlStatement(k, a[k], q3, true)
                        : null;
                    const aiIssuesHtml =
                      aiDiag && aiDiag.issues && aiDiag.issues.length
                        ? `<ul class="inline-ai-list">${aiDiag.issues
                            .map((msg) => `<li>${esc(msg)}</li>`)
                            .join('')}</ul>`
                        : `<div>${esc(shownRes.msg)}</div>`;
                    return `<div class="inline-feedback err">
                      <div class="inline-ai-head">
                        <div class="inline-ai-title-wrap">
                          <span class="inline-ai-badge">AI chỉ lỗi</span>
                          <strong>✕ Chưa đạt:</strong> <span>${esc(shownRes.msg)}</span>
                        </div>
                        <button type="button" class="inline-ai-ask" data-ask-ai="3${k}">Hỏi AI thêm</button>
                      </div>
                      ${aiIssuesHtml}
                      <div class="inline-sol-label">Câu mẫu sửa lại đúng:</div>
                      <pre><code>${esc(q3.solutions[k])}</code></pre>
                    </div>`;
                  })()
                : ''
            }
          </div>
        `;
      })
      .join('');

    const sec = document.getElementById('section-q3');
    sec.innerHTML = `
      <div class="sec-header">
        <div class="sec-title-wrap">
          <span class="q-badge q-badge-sql">Câu 3</span>
          <h2 class="sec-title">Câu lệnh SQL (B14, VD)</h2>
        </div>
        <span class="sec-points">1,00 điểm</span>
      </div>
      ${itemsHtml}
    `;

    sec.querySelectorAll('textarea[data-sql-key]').forEach((ta) => {
      ta.addEventListener('input', () => {
        state.answers.q3[ta.dataset.sqlKey] = ta.value;
      });
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
          e.preventDefault();
          const start = ta.selectionStart;
          const end = ta.selectionEnd;
          ta.value = ta.value.slice(0, start) + '  ' + ta.value.slice(end);
          ta.selectionStart = ta.selectionEnd = start + 2;
          state.answers.q3[ta.dataset.sqlKey] = ta.value;
        }
      });
    });

    sec.querySelectorAll('button[data-guide-check]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.guideCheck;
        const graders = { a: gradeSqlPartA, b: gradeSqlPartB, c: gradeSqlPartC, d: gradeSqlPartD };
        state.guideLiveChecks[k] = graders[k](q3, state.answers.q3[k]);
        renderQ3();
      });
    });

    sec.querySelectorAll('button[data-guide-fill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.guideFill;
        state.answers.q3[k] = q3.solutions[k];
        const graders = { a: gradeSqlPartA, b: gradeSqlPartB, c: gradeSqlPartC, d: gradeSqlPartD };
        state.guideLiveChecks[k] = graders[k](q3, state.answers.q3[k]);
        renderQ3();
      });
    });

    sec.querySelectorAll('button[data-ask-ai]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof window !== 'undefined' && window.SqlAiCoach && window.SqlAiCoach.openWithQuery) {
          window.SqlAiCoach.openWithQuery('Soi câu ' + btn.dataset.askAi);
        }
      });
    });
  }

  function renderResult() {
    const sumEl = document.getElementById('result-summary');
    const detEl = document.getElementById('result-detail');

    if (state.status !== 'submitted' || !state.grading) {
      sumEl.classList.add('hidden');
      detEl.classList.add('hidden');
      return;
    }

    const g = state.grading;
    const name = document.getElementById('student-name').value.trim() || 'Thí sinh ôn tập';
    const cls = document.getElementById('student-class').value.trim();
    const who = cls ? `${name} - Lớp ${cls}` : name;

    sumEl.classList.remove('hidden');
    sumEl.innerHTML = `
      <div>
        <div class="small muted">Kết quả ôn tập</div>
        <div class="score-main">${formatScore(g.total)} / ${formatScore(g.maxTotal)} điểm</div>
      </div>
      <div class="result-meta">
        <div><strong>${esc(who)}</strong> | ${esc(state.submitReason)}</div>
        <div class="small muted">Thoát tab ghi nhận: <strong>${state.tabSwitches} / ${MAX_TAB_SWITCHES} lần</strong> · Thời gian làm: ${formatTimer(
      DURATION_SECONDS - state.secondsLeft
    )}</div>
      </div>
    `;

    detEl.classList.remove('hidden');
    detEl.innerHTML = `
      <h3>Bảng tổng hợp chấm chi tiết</h3>
      <ul class="detail-list">
        ${g.items
          .map(
            (it) => `
              <li class="${it.pass ? 'ok' : 'err'}">
                <span><strong>${esc(it.label)}:</strong> ${esc(it.detail)}</span>
                <strong>${it.pass ? '+0,25đ' : '0,00đ'}</strong>
              </li>
            `
          )
          .join('')}
      </ul>
    `;
  }

  function renderAll() {
    renderExamSelector();
    renderProblemStatement();
    renderQ1();
    renderQ2();
    renderQ3();
    renderResult();
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('practice:updated'));
    }
  }

  /* ==================== INIT ==================== */
  function init() {
    state.answers = createEmptyAnswers();

    document.getElementById('btn-start').addEventListener('click', startExam);
    document.getElementById('btn-submit').addEventListener('click', () => {
      submitExam('Nộp bài ôn tập.');
    });
    document.getElementById('btn-retry').addEventListener('click', () => resetExam(state.examId));
    document.getElementById('btn-download').addEventListener('click', downloadReport);
    document.getElementById('btn-dismiss-warning').addEventListener('click', hideTabWarning);

    document.getElementById('btn-random').addEventListener('click', () => {
      const timedExams = PRACTICE_EXAMS.filter((e) => !e.isGuided && e.id !== state.examId);
      const next = timedExams[Math.floor(Math.random() * timedExams.length)];
      resetExam(next.id);
    });

    // Theo dõi thoát tab / rời cửa sổ trình duyệt
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) recordTabLeave('Chuyển tab / thu nhỏ cửa sổ');
      else handleReturnFocus();
    });

    window.addEventListener('blur', () => {
      recordTabLeave('Rời khỏi cửa sổ trình duyệt');
    });

    window.addEventListener('focus', handleReturnFocus);

    window.PracticeExamBridge = {
      getContext() {
        return {
          exam: getExam(),
          status: state.status,
          answers: state.answers,
          grading: state.grading,
          isGuided: isGuidedExam()
        };
      }
    };

    updateMonitorUI();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
