/**
 * Trợ lí AI soi lỗi SQL & CSDL — chạy 100% cục bộ trên trình duyệt (không cần API key,
 * hoạt động offline và trên GitHub Pages cho mọi học sinh).
 *
 * Bảo vệ tính nghiêm túc khi thi 15 phút:
 * - Khi đang trong lượt làm bài 15 phút (status === 'running' && !isGuided):
 *   KHÔNG tiết lộ đáp án đúng của đề hiện tại; chỉ hướng dẫn cú pháp chung và kiểm tra lỗi cú pháp thuần.
 * - Khi ở Đề 06 · Hướng dẫn hoặc sau khi đã Nộp bài (status === 'submitted'):
 *   Soi chi tiết từng lỗi sai ở Câu 1, Câu 2, Câu 3 và gợi ý cách sửa từng dòng.
 */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

  function countChar(str, ch) {
    let n = 0;
    let inSingle = false;
    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      if (c === "'") inSingle = !inSingle;
      else if (!inSingle && c === ch) n++;
    }
    return n;
  }

  function detectSyntaxOnlyIssues(sql) {
    const issues = [];
    const upper = sql.toUpperCase();

    // Unbalanced parentheses
    const openP = countChar(sql, '(');
    const closeP = countChar(sql, ')');
    if (openP !== closeP) {
      issues.push(
        `Ngoặc đơn chưa cân bằng: đang có ${openP} dấu "(" nhưng ${closeP} dấu ")". Kiểm tra lại cặp ngoặc mở/đóng.`
      );
    }

    // Trailing comma before closing paren
    if (/,\s*\)/.test(sql)) {
      issues.push(
        'Dư dấu phẩy (,) ngay trước dấu đóng ngoặc ")". Ở dòng cột hoặc giá trị cuối cùng không được đặt dấu phẩy phía sau.'
      );
    }

    // Common keyword typos
    if (/\bCREAT\s+TABLE\b/i.test(sql)) {
      issues.push('Sai chính tả từ khóa: "CREAT TABLE" → phải viết đúng là "CREATE TABLE".');
    }
    if (/\bPRYMARY\b|\bPRIMERY\b/i.test(sql)) {
      issues.push('Sai chính tả: viết đúng là "PRIMARY KEY".');
    }
    if (/\bPRIMARYKEY\b/i.test(sql)) {
      issues.push('Thiếu dấu cách: "PRIMARYKEY" → phải tách thành "PRIMARY KEY".');
    }
    if (/\bNOTNULL\b/i.test(sql)) {
      issues.push('Thiếu dấu cách: "NOTNULL" → phải tách thành "NOT NULL".');
    }
    if (/\bVACHAR\b|\bVARCHA\b|\bVARCAR\b/i.test(sql)) {
      issues.push('Sai chính tả kiểu dữ liệu: phải viết đúng là "VARCHAR(...)".');
    }
    if (/\bVALUE\s*\(/i.test(sql) && !/\bVALUES\s*\(/i.test(sql)) {
      issues.push('Sai từ khóa: "VALUE (" → trong INSERT INTO phải có chữ S: "VALUES (".');
    }
    if (/^INSERT\s+(?!INTO\b)/i.test(sql)) {
      issues.push('Thiếu từ khóa "INTO": cú pháp đúng là "INSERT INTO TenBang (...) VALUES (...);".');
    }
    if (/^UPDATE\s+TABLE\b/i.test(sql)) {
      issues.push('Sai cú pháp "UPDATE TABLE" (thừa chữ TABLE) → cú pháp đúng là "UPDATE TenBang SET ... WHERE ...;".');
    }
    if (/^DELETE\s+TABLE\b/i.test(sql)) {
      issues.push('Sai cú pháp: "DELETE TABLE" không hợp lệ để xóa dòng → phải dùng "DELETE FROM TenBang WHERE ...;".');
    }
    if (/^DROP\s+TABLE\b/i.test(sql)) {
      issues.push('Cẩn thận! "DROP TABLE" dùng để xóa CẢ BẢNG (mất luôn cấu trúc cột). Để xóa 1 dòng dữ liệu phải dùng "DELETE FROM TenBang WHERE ...;".');
    }
    if (/^DELETE\s+(?!FROM\b|\*)/i.test(sql)) {
      issues.push('Thiếu từ khóa "FROM": cú pháp đúng là "DELETE FROM TenBang WHERE ...;".');
    }

    // Odd single quotes check
    const singleQuoteCount = (sql.match(/'/g) || []).length;
    if (singleQuoteCount % 2 !== 0) {
      issues.push('Số lượng dấu nháy đơn (\') đang bị lẻ — có chuỗi chữ chưa đóng dấu nháy đơn.');
    }

    // Missing comma between column lines in CREATE TABLE
    if (/^CREATE\s+TABLE/i.test(upper)) {
      const m = sql.match(/\(([\s\S]*)\)/);
      if (m) {
        const lines = m[1]
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        for (let i = 0; i < lines.length - 1; i++) {
          if (!lines[i].endsWith(',') && !lines[i].endsWith('(')) {
            issues.push(`Có vẻ thiếu dấu phẩy (,) ở cuối dòng: "${lines[i]}".`);
          }
        }
      }
    }

    return issues;
  }

  function detectMissingQuotesInValues(sql, q3) {
    const issues = [];
    const vm = sql.match(/VALUES\s*\(([\s\S]*?)\)\s*;?$/i);
    if (vm) {
      const parts = vm[1].split(',').map((p) => p.trim());
      if (q3 && q3.cols && parts.length !== q3.cols.length && !/\(([^)]+)\)\s*VALUES/i.test(sql)) {
        issues.push(`Số lượng giá trị trong VALUES (${parts.length}) không khớp số cột của bảng (${q3.cols.length}).`);
      }
      parts.forEach((p, idx) => {
        if (!p) return;
        const isQuoted = (p.startsWith("'") && p.endsWith("'")) || (p.startsWith('"') && p.endsWith('"'));
        const isNum = /^[+-]?\d+(\.\d+)?$/.test(p);
        const isNull = /^NULL$/i.test(p);
        if (!isQuoted && !isNum && !isNull) {
          issues.push(
            `Giá trị thứ ${idx + 1} (${p}) là chữ nên cần đặt trong cặp dấu nháy đơn: '${p}'.`
          );
        }
      });
    }

    const whereMatch = sql.match(/WHERE\s+[A-Za-z0-9_]+\s*=\s*([^;\s)]+)/i);
    if (whereMatch) {
      const rhs = whereMatch[1].trim();
      const isQuoted = (rhs.startsWith("'") && rhs.endsWith("'")) || (rhs.startsWith('"') && rhs.endsWith('"'));
      const isNum = /^[+-]?\d+(\.\d+)?$/.test(rhs);
      if (!isQuoted && !isNum && !/^NULL$/i.test(rhs)) {
        issues.push(`Trong điều kiện WHERE, mã chữ ${rhs} cần bọc trong dấu nháy đơn: '${rhs}'.`);
      }
    }
    return issues;
  }

  function inferKindFromSql(sql) {
    const s = sql.trim().toUpperCase();
    if (/^(CREATE|CREAT)\s+TABLE/.test(s)) return 'a';
    if (/^INSERT\b/.test(s)) return 'b';
    if (/^UPDATE\b/.test(s)) return 'c';
    if (/^(DELETE|DROP)\b/.test(s)) return 'd';
    return null;
  }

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

  function diagnoseSqlStatement(kind, rawSql, q3, revealSolution) {
    const sql = normalizeSql(rawSql);
    const labelMap = {
      a: 'Câu 3a (CREATE TABLE)',
      b: 'Câu 3b (INSERT INTO)',
      c: 'Câu 3c (UPDATE)',
      d: 'Câu 3d (DELETE FROM)'
    };
    const title = labelMap[kind] || 'Câu lệnh SQL';

    if (!sql) {
      const startHints = {
        a: `Bắt đầu gõ từ khóa CREATE TABLE ${q3 ? q3.tableName : '<TenBang>'} ( rồi liệt kê các cột, khóa chính PRIMARY KEY và ràng buộc NOT NULL.`,
        b: `Bắt đầu gõ INSERT INTO ${q3 ? q3.tableName : '<TenBang>'} (...) VALUES (...); — nhớ bọc chữ trong nháy đơn '...', số viết thẳng.`,
        c: `Bắt đầu gõ UPDATE ${q3 ? q3.tableName : '<TenBang>'} SET <Cot> = <GiaTriMoi> WHERE <DieuKien>; — đừng quên WHERE.`,
        d: `Bắt đầu gõ DELETE FROM ${q3 ? q3.tableName : '<TenBang>'} WHERE <DieuKien>; — đừng viết DELETE TABLE và đừng quên WHERE.`
      };
      return {
        ok: false,
        title,
        issues: [
          'Ô này đang để trống — chưa có câu lệnh SQL để chấm.',
          startHints[kind] || 'Hãy nhập câu lệnh SQL cần kiểm tra.'
        ],
        solution: revealSolution && q3 && q3.solutions ? q3.solutions[kind] : null
      };
    }

    const issues = detectSyntaxOnlyIssues(sql);

    // Kind-specific structural checks
    if (kind === 'a') {
      if (!/^CREATE\s+TABLE/i.test(sql) && !/^CREAT\s+TABLE/i.test(sql)) {
        issues.push('Câu 3a cần bắt đầu bằng "CREATE TABLE <TenBang> (...)".');
      }
      if (revealSolution && q3) {
        const tableRegex = new RegExp(`^CREAT(?:E)?\\s+TABLE\\s+${q3.tableName}\\b`, 'i');
        if (!tableRegex.test(sql)) {
          issues.push(`Tên bảng cần là "${q3.tableName}" (khớp chính xác đề bài).`);
        }
        q3.cols.forEach((col) => {
          const colRegex = new RegExp(`\\b${col.name}\\b`, 'i');
          if (!colRegex.test(sql)) {
            issues.push(`Thiếu cột "${col.name}" (kiểu ${col.type}).`);
          }
          if (col.pk && !/\bPRIMARY\s+KEY\b/i.test(sql)) {
            issues.push(`Chưa khai báo khóa chính "PRIMARY KEY" cho cột "${col.name}".`);
          }
          if (col.notNull && !col.pk && !/\bNOT\s+NULL\b/i.test(sql)) {
            issues.push(`Chưa thêm ràng buộc "NOT NULL" cho cột "${col.name}".`);
          }
        });
      }
    } else if (kind === 'b') {
      issues.push(...detectMissingQuotesInValues(sql, revealSolution ? q3 : null));
      if (!/\bVALUES\s*\(/i.test(sql) && !/\bVALUE\s*\(/i.test(sql)) {
        issues.push('Thiếu từ khóa "VALUES (...)" trong câu lệnh INSERT INTO.');
      }
    } else if (kind === 'c') {
      if (!/\bSET\b/i.test(sql)) {
        issues.push('Thiếu từ khóa "SET" để chỉ định cột cần đổi giá trị (ví dụ: SET Cot = GiaTri).');
      }
      if (!/\bWHERE\b/i.test(sql)) {
        issues.push('Thiếu mệnh đề "WHERE" — nếu không có WHERE, lệnh UPDATE sẽ sửa nhầm TẤT CẢ các dòng trong bảng!');
      }
      issues.push(...detectMissingQuotesInValues(sql, null));
    } else if (kind === 'd') {
      if (!/\bWHERE\b/i.test(sql)) {
        issues.push('Thiếu mệnh đề "WHERE" — nếu không có WHERE, lệnh DELETE FROM sẽ xóa SẠCH toàn bộ dữ liệu trong bảng!');
      }
      issues.push(...detectMissingQuotesInValues(sql, null));
    }

    // Run against MiniSQL for exact runtime error detection when safe to check semantics
    if (revealSolution && q3 && typeof MiniSQL === 'function') {
      const db = new MiniSQL();
      if (kind !== 'a') {
        db.execute(buildSeedCreateSql(q3));
        if (kind === 'c' || kind === 'd') {
          db.execute(buildInsertRowSql(q3.tableName, q3.cols, q3.decoyRow));
          db.execute(buildInsertRowSql(q3.tableName, q3.cols, q3.targetRow));
        }
      }
      const res = db.execute(sql);
      if (!res.ok) {
        if (!issues.some((x) => x.includes(res.error))) {
          issues.push(`Lỗi khi chạy thử bằng MiniSQL: ${res.error}`);
        }
      } else if (kind === 'b') {
        const tbl = db.tables[q3.tableName];
        const matched =
          tbl &&
          tbl.rows.some((row) =>
            q3.cols.every((c) => {
              const expected = q3.targetRow[c.name];
              const actual = row[c.name];
              if (typeof expected === 'number') return Number(actual) === expected;
              return stripDiacriticsLower(actual) === stripDiacriticsLower(expected);
            })
          );
        if (!matched && issues.length === 0) {
          issues.push(
            'Cú pháp chạy được nhưng giá trị các cột chưa khớp đúng yêu cầu đề bài. Kiểm tra lại mã, tên (không sai chính tả) và con số.'
          );
        }
      } else if (kind === 'c') {
        const pkName = q3.cols.find((c) => c.pk).name;
        const tbl = db.tables[q3.tableName];
        const targetAfter = tbl.rows.find(
          (r) => String(r[pkName]).toLowerCase() === String(q3.targetRow[pkName]).toLowerCase()
        );
        const decoyAfter = tbl.rows.find(
          (r) => String(r[pkName]).toLowerCase() === String(q3.decoyRow[pkName]).toLowerCase()
        );
        if (decoyAfter && Number(decoyAfter[q3.updateCol]) !== q3.decoyRow[q3.updateCol]) {
          issues.push('Cảnh báo: điều kiện WHERE bị sai hoặc thiếu nên đã cập nhật nhầm cả dòng khác.');
        } else if (!targetAfter || Number(targetAfter[q3.updateCol]) !== q3.updateVal) {
          issues.push(
            `Giá trị "${q3.updateCol}" của dòng ${pkName} = '${q3.targetRow[pkName]}' chưa đổi thành ${q3.updateVal}.`
          );
        }
      } else if (kind === 'd') {
        const pkName = q3.cols.find((c) => c.pk).name;
        const tbl = db.tables[q3.tableName];
        const targetStill = tbl.rows.some(
          (r) => String(r[pkName]).toLowerCase() === String(q3.targetRow[pkName]).toLowerCase()
        );
        const decoyStill = tbl.rows.some(
          (r) => String(r[pkName]).toLowerCase() === String(q3.decoyRow[pkName]).toLowerCase()
        );
        if (targetStill) {
          issues.push(`Dòng có ${pkName} = '${q3.targetRow[pkName]}' vẫn chưa bị xóa — kiểm tra lại điều kiện WHERE.`);
        } else if (!decoyStill) {
          issues.push('Đã xóa mất cả các dòng khác trong bảng — kiểm tra lại điều kiện WHERE.');
        }
      }
    }

    // Deduplicate issues
    const uniqueIssues = [...new Set(issues)];
    const ok = uniqueIssues.length === 0;
    return {
      ok,
      title,
      issues: ok ? ['Không phát hiện lỗi! Câu lệnh đã đúng cú pháp và đáp ứng yêu cầu.'] : uniqueIssues,
      solution: !ok && revealSolution && q3 && q3.solutions ? q3.solutions[kind] : null
    };
  }

  function formatDiagHtml(diag) {
    const header = diag.ok
      ? `<strong>✓ ${esc(diag.title)}</strong>`
      : `<strong>⚠ ${esc(diag.title)} (${diag.issues.length} điểm cần sửa)</strong>`;
    const list = `<ul class="ai-list">${diag.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    const sol = diag.solution
      ? `<div class="ai-sol-label">Câu mẫu tham khảo:</div><pre><code>${esc(diag.solution)}</code></pre>`
      : '';
    return `${header}${list}${sol}`;
  }

  function diagnoseFullExam(ctx) {
    if (!ctx || !ctx.exam) {
      return 'Chưa tải được dữ liệu đề bài để soi lỗi.';
    }
    const { exam, answers, status, isGuided } = ctx;
    const allowReveal = isGuided || status === 'submitted';

    if (!allowReveal) {
      return [
        '<strong>Chế độ thi 15 phút đang chạy</strong> — để giữ công bằng mình không lộ đáp án hay soi toàn bộ bài trước khi nộp.',
        'Bạn vẫn có thể:',
        '• Dán 1 câu SQL vào ô chat này để mình soi <em>lỗi cú pháp chung</em> (dư dấu phẩy, thiếu nháy đơn, sai chính tả từ khóa…).',
        '• Hỏi quy tắc chung như: <em>"vai trò khóa chính"</em>, <em>"lỗi thiếu WHERE"</em>, <em>"tóm tắt 4 lệnh SQL"</em>.',
        '• Hoặc chuyển sang <strong>Đề 06 · Hướng dẫn</strong> / nộp bài xong để mình chỉ lỗi chi tiết từng ý.'
      ].join('<br>');
    }

    const blocks = [];

    // Câu 1
    exam.q1.items.forEach((item, idx) => {
      const picked = answers.q1[idx];
      if (picked !== item.correct) {
        blocks.push(
          `<strong>⚠ Câu 1${String.fromCharCode(97 + idx)}:</strong> Bạn đang chọn <code>${esc(
            picked || 'trống'
          )}</code>, đáp án đúng là <code>${esc(item.correct)}</code>.<br>${esc(item.explain)}`
        );
      }
    });

    // Câu 2a
    if (answers.q2a !== exam.q2.aCorrect) {
      blocks.push(
        `<strong>⚠ Câu 2a:</strong> Đáp án đúng là <code>${esc(
          exam.q2.aCorrect
        )}</code>. ${esc(exam.q2.aExplain)}`
      );
    }

    // Câu 2b & 2c
    const linkSig = (l) => `${l.col}|${l.table}|${l.refCol}`;
    const expectedSigs = exam.q2.expectedLinks.map((l) => `${l.childCol}|${l.refTable}|${l.refCol}`);
    const bSig = linkSig(answers.q2b);
    const cSig = linkSig(answers.q2c);
    if (!expectedSigs.includes(bSig)) {
      const exLink = exam.q2.expectedLinks[0];
      blocks.push(
        `<strong>⚠ Câu 2b:</strong> Liên kết hiện tại chưa khớp. Gợi ý chuẩn: <code>${esc(
          exam.q2.childTable
        )}.${esc(exLink.childCol)} → ${esc(exLink.refTable)}.${esc(exLink.refCol)}</code>.`
      );
    }
    if (!expectedSigs.includes(cSig) || cSig === bSig) {
      const exLink = exam.q2.expectedLinks[1];
      blocks.push(
        `<strong>⚠ Câu 2c:</strong> ${
          cSig === bSig && expectedSigs.includes(bSig)
            ? 'Bạn chọn trùng với Câu 2b! Hãy chọn khóa ngoại còn lại.'
            : `Liên kết tham chiếu chưa khớp. Gợi ý chuẩn: <code>${esc(exam.q2.childTable)}.${esc(
                exLink.childCol
              )} → ${esc(exLink.refTable)}.${esc(exLink.refCol)}</code>.`
        }`
      );
    }

    // Câu 3a-3d
    ['a', 'b', 'c', 'd'].forEach((k) => {
      const diag = diagnoseSqlStatement(k, answers.q3[k], exam.q3, true);
      if (!diag.ok) blocks.push(formatDiagHtml(diag));
    });

    if (blocks.length === 0) {
      return '<strong>✓ Tuyệt vời!</strong> Không tìm thấy lỗi sai nào trong toàn bộ bài làm — bạn đạt trọn <strong>2,50 / 2,50 điểm</strong>!';
    }

    return `Mình tìm thấy <strong>${blocks.length} chỗ cần sửa</strong>:<hr class="ai-sep">${blocks.join('<hr class="ai-sep">')}`;
  }

  function answerUserMessage(rawText, ctx) {
    const text = String(rawText || '').trim();
    const lower = stripDiacriticsLower(text);
    const allowReveal = Boolean(ctx && (ctx.isGuided || ctx.status === 'submitted'));
    const q3 = ctx && ctx.exam ? ctx.exam.q3 : null;

    if (!text) return 'Bạn hãy nhập câu hỏi hoặc dán câu lệnh SQL cần kiểm tra nhé!';

    // 1. Pasted SQL detection
    const inferredKind = inferKindFromSql(text);
    if (inferredKind && text.length >= 10) {
      const diag = diagnoseSqlStatement(inferredKind, text, allowReveal ? q3 : null, allowReveal);
      const note = !allowReveal
        ? '<div class="ai-note">Đang thi 15 phút: mình chỉ kiểm tra lỗi cú pháp chung, không đối chiếu đáp án của đề.</div>'
        : '';
      return note + formatDiagHtml(diag);
    }

    // 2. Full exam scan
    if (lower.includes('toan bo') || lower.includes('soi bai') || lower.includes('het bai') || lower.includes('cham thu')) {
      return diagnoseFullExam(ctx);
    }

    // 3. Specific SQL sub-question (3a, 3b, 3c, 3d)
    const partMatch = lower.match(/\b3\s*([abcd])\b/);
    if (partMatch && ctx && ctx.answers) {
      const k = partMatch[1];
      if (!allowReveal) {
        return 'Khi đang làm bài tính giờ 15 phút, mình không lộ đáp án Câu 3' + k + '. Bạn có thể <strong>dán thẳng câu SQL bạn gõ</strong> vào đây để mình soi lỗi cú pháp (dư phẩy, thiếu nháy đơn, thiếu WHERE…), hoặc chuyển sang <strong>Đề 06 · Hướng dẫn</strong>.';
      }
      const diag = diagnoseSqlStatement(k, ctx.answers.q3[k], q3, true);
      return formatDiagHtml(diag);
    }

    // 4. Knowledge & quick cheat responses
    if (lower.includes('vai tro') || (lower.includes('khoa chinh') && !lower.includes('khoa ngoai'))) {
      return [
        '<strong>3 vai trò của Khóa chính (Primary Key — 4ES1):</strong>',
        '<ul class="ai-list">',
        '<li><strong>Định danh duy nhất</strong> mỗi bản ghi trong bảng (không trùng lặp, không để trống NOT NULL).</li>',
        '<li><strong>Ngăn chặn dữ liệu trùng lặp</strong> khi nhập mới.</li>',
        '<li><strong>Làm cơ sở liên kết</strong> để khóa ngoại ở bảng khác tham chiếu tới.</li>',
        '</ul>',
        '<strong>Mẹo chọn Câu 1c:</strong> Bảng liên kết thứ 3 luôn dùng khóa chính tổ hợp 3 cột <code>(Mã1, Mã2, CộtThờiĐiểm/Đợt)</code>.'
      ].join('');
    }

    if (lower.includes('khoa ngoai') || lower.includes('tham chieu') || lower.includes('cau 2')) {
      return [
        '<strong>Mẹo ăn trọn Câu 2 (Khóa ngoại &amp; Tham chiếu):</strong>',
        '<ul class="ai-list">',
        '<li>Bảng liên kết thứ 3 mượn 2 mã khóa chính của 2 bảng đầu → đó chính là <strong>2 khóa ngoại</strong> (Câu 2a).</li>',
        '<li>Ghép liên kết 3 ô theo mẫu: <code>BảngCon.MãX → BảngCha.MãX</code>.</li>',
        '<li>Không chọn cột ngày/đợt hay cột số lượng làm khóa ngoại.</li>',
        '<li>Câu 2b và 2c đảo thứ tự cho nhau vẫn được chấm đúng!</li>',
        '</ul>'
      ].join('');
    }

    if (lower.includes('where')) {
      return [
        '<strong>Lỗi thiếu WHERE — cực kì hay mất điểm:</strong>',
        '<ul class="ai-list">',
        '<li><code>UPDATE TenBang SET Cot = Moi</code> thiếu WHERE → sửa nhầm <strong>tất cả các dòng</strong> trong bảng!</li>',
        '<li><code>DELETE FROM TenBang</code> thiếu WHERE → xóa sạch <strong>toàn bộ dữ liệu</strong> trong bảng!</li>',
        "<li>Nhớ bọc giá trị mã chữ trong dấu nháy đơn: <code>WHERE Ma = 'MA01';</code></li>",
        '</ul>'
      ].join('');
    }

    if (lower.includes('4 lenh') || lower.includes('cu phap') || lower.includes('tom tat') || lower.includes('cau 3')) {
      return [
        '<strong>Khung chuẩn 4 câu lệnh SQL (Câu 3a–3d):</strong>',
        '<pre><code>CREATE TABLE Bang (\n  Ma VARCHAR(10) PRIMARY KEY,\n  Ten VARCHAR(50) NOT NULL,\n  So INT\n);\n\nINSERT INTO Bang (Ma, Ten, So)\nVALUES (\'M01\', \'Ten mau\', 10);\n\nUPDATE Bang SET So = 12 WHERE Ma = \'M01\';\n\nDELETE FROM Bang WHERE Ma = \'M01\';</code></pre>',
        'Chú ý: không đặt dấu phẩy sau cột cuối cùng của <code>CREATE TABLE</code>; chữ bọc nháy đơn <code>\'...\'</code>, số viết thẳng!'
      ].join('');
    }

    if (lower.includes('cau 1')) {
      return allowReveal
        ? diagnoseFullExam(ctx)
        : 'Mẹo Câu 1: Hai bảng đầu chọn cột mã duy nhất (<code>Ma...</code>). Bảng liên kết thứ 3 chọn khóa chính tổ hợp 3 cột <code>(Mã1, Mã2, CộtThờiĐiểm/Đợt)</code>.';
    }

    return [
      'Mình là trợ lí AI soi lỗi SQL &amp; CSDL. Bạn thử một trong các cách sau nhé:',
      '<ul class="ai-list">',
      '<li>Bấm nút <strong>Soi toàn bộ bài làm</strong> hoặc <strong>Soi Câu 3a–3d</strong> ở trên.</li>',
      '<li>Dán trực tiếp 1 câu SQL bạn đang nghi ngờ sai vào ô chat để mình chỉ ra lỗi cú pháp ngay!</li>',
      '<li>Hỏi nhanh: <em>"vai trò khóa chính"</em>, <em>"mẹo khóa ngoại"</em>, <em>"lỗi thiếu WHERE"</em>, <em>"tóm tắt 4 lệnh SQL"</em>.</li>',
      '</ul>'
    ].join('');
  }

  /* ==================== UI MOUNTING ==================== */
  function mountUi() {
    if (typeof document === 'undefined' || !document.body) return;
    if (document.getElementById('ai-fab')) return;

    const fab = document.createElement('button');
    fab.id = 'ai-fab';
    fab.type = 'button';
    fab.className = 'ai-fab';
    fab.setAttribute('aria-label', 'Mở Trợ lí AI soi lỗi SQL');
    fab.innerHTML = `
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z"/>
        <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>
      </svg>
      <span>AI soi lỗi</span>
      <span id="ai-fab-badge" class="ai-fab-badge hidden">0</span>
    `;

    const panel = document.createElement('aside');
    panel.id = 'ai-panel';
    panel.className = 'ai-panel hidden';
    panel.setAttribute('aria-label', 'Trợ lí AI soi lỗi SQL và CSDL');
    panel.innerHTML = `
      <div class="ai-header">
        <div>
          <div class="ai-title">Trợ lí AI soi lỗi SQL &amp; CSDL</div>
          <div class="ai-mode" id="ai-mode-pill">Sẵn sàng hỗ trợ</div>
        </div>
        <button type="button" class="ai-close" id="ai-close" aria-label="Đóng khung AI">✕</button>
      </div>
      <div class="ai-quick-bar">
        <button type="button" class="ai-chip" data-ai-cmd="soi-all">Soi toàn bộ bài làm</button>
        <button type="button" class="ai-chip" data-ai-cmd="3a">Soi Câu 3a</button>
        <button type="button" class="ai-chip" data-ai-cmd="3b">Soi Câu 3b</button>
        <button type="button" class="ai-chip" data-ai-cmd="3c">Soi Câu 3c</button>
        <button type="button" class="ai-chip" data-ai-cmd="3d">Soi Câu 3d</button>
        <button type="button" class="ai-chip" data-ai-cmd="pkfk">Mẹo Khóa chính / Khóa ngoại</button>
        <button type="button" class="ai-chip" data-ai-cmd="syntax">Tóm tắt 4 lệnh SQL</button>
      </div>
      <div class="ai-messages" id="ai-messages" aria-live="polite"></div>
      <form class="ai-form" id="ai-form">
        <input
          type="text"
          id="ai-input"
          class="ai-input"
          placeholder="Dán câu SQL hoặc hỏi lỗi sai..."
          autocomplete="off"
        />
        <button type="submit" class="ai-send">Gửi</button>
      </form>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    const msgsEl = document.getElementById('ai-messages');
    const inputEl = document.getElementById('ai-input');
    const badgeEl = document.getElementById('ai-fab-badge');
    const modeEl = document.getElementById('ai-mode-pill');

    function getCtx() {
      return global.PracticeExamBridge ? global.PracticeExamBridge.getContext() : null;
    }

    function appendMsg(role, html) {
      const div = document.createElement('div');
      div.className = `ai-msg ai-msg-${role}`;
      div.innerHTML = html;
      msgsEl.appendChild(div);
      msgsEl.scrollTop = msgsEl.scrollHeight;
    }

    function syncStatus() {
      const ctx = getCtx();
      if (!ctx) return;
      if (ctx.isGuided) {
        modeEl.textContent = 'Đề 06 Hướng dẫn · Soi chi tiết';
        badgeEl.classList.add('hidden');
      } else if (ctx.status === 'submitted' && ctx.grading) {
        const wrongCount = ctx.grading.items.filter((it) => !it.pass).length;
        modeEl.textContent =
          wrongCount > 0 ? `Đã nộp · Phát hiện ${wrongCount} lỗi` : 'Đã nộp · Bài làm đạt 2,50/2,50';
        if (wrongCount > 0) {
          badgeEl.textContent = String(wrongCount);
          badgeEl.classList.remove('hidden');
        } else {
          badgeEl.classList.add('hidden');
        }
      } else if (ctx.status === 'running') {
        modeEl.textContent = 'Đang thi 15p · Chỉ gợi ý cú pháp';
        badgeEl.classList.add('hidden');
      } else {
        modeEl.textContent = 'Sẵn sàng hỗ trợ';
        badgeEl.classList.add('hidden');
      }
    }

    function openPanel() {
      panel.classList.remove('hidden');
      fab.classList.add('is-open');
      syncStatus();
    }

    function closePanel() {
      panel.classList.add('hidden');
      fab.classList.remove('is-open');
    }

    fab.addEventListener('click', () => {
      if (panel.classList.contains('hidden')) openPanel();
      else closePanel();
    });

    document.getElementById('ai-close').addEventListener('click', closePanel);

    panel.querySelectorAll('.ai-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const cmd = chip.dataset.aiCmd;
        const ctx = getCtx();
        appendMsg('user', esc(chip.textContent));
        if (cmd === 'soi-all') {
          appendMsg('bot', diagnoseFullExam(ctx));
        } else if (['3a', '3b', '3c', '3d'].includes(cmd)) {
          appendMsg('bot', answerUserMessage('Soi câu ' + cmd, ctx));
        } else if (cmd === 'pkfk') {
          appendMsg('bot', answerUserMessage('vai trò khóa chính', ctx) + '<hr class="ai-sep">' + answerUserMessage('mẹo khóa ngoại', ctx));
        } else if (cmd === 'syntax') {
          appendMsg('bot', answerUserMessage('tóm tắt 4 lệnh sql', ctx));
        }
      });
    });

    document.getElementById('ai-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = inputEl.value.trim();
      if (!raw) return;
      inputEl.value = '';
      appendMsg('user', esc(raw));
      const reply = answerUserMessage(raw, getCtx());
      appendMsg('bot', reply);
    });

    global.addEventListener('practice:updated', syncStatus);

    global.SqlAiCoach.openWithQuery = (queryText) => {
      openPanel();
      if (queryText) {
        appendMsg('user', esc(queryText));
        appendMsg('bot', answerUserMessage(queryText, getCtx()));
      }
    };

    appendMsg(
      'bot',
      'Chào bạn! Mình là <strong>Trợ lí AI soi lỗi SQL &amp; CSDL</strong>.<br>Hãy dán câu SQL bạn đang nghi sai, hoặc bấm <strong>Soi toàn bộ bài làm</strong> để mình chỉ rõ từng lỗi và cách sửa nhé!'
    );
    syncStatus();
  }

  global.SqlAiCoach = {
    detectSyntaxOnlyIssues,
    detectMissingQuotesInValues,
    diagnoseSqlStatement,
    diagnoseFullExam,
    answerUserMessage
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountUi);
    } else {
      mountUi();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
