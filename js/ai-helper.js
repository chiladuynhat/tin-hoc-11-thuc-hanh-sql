/**
 * Trợ lí AI soi lỗi SQL & CSDL v2 — thông minh, chạy 100% cục bộ trên trình duyệt
 * (không cần API key, hoạt động offline và trên GitHub Pages cho mọi học sinh).
 *
 * Năng lực phân tích:
 * - Bắt lỗi sai chính tả tên bảng & tên cột bằng khoảng cách Levenshtein (VD: SoTua → SoTuan, DUANN → DUAN)
 * - Bắt 25+ lỗi thực tế của học sinh Tin 11: dư/thiếu dấu phẩy, dùng == thay =, đảo SET/WHERE,
 *   nhầm PRIMARY KEY / NOT NULL sang cột khác, đặt kiểu sai thứ tự, dấu ; giữa các cột,
 *   bọc số trong nháy đơn, quên nháy đơn cho chữ, DELETE TABLE / DROP TABLE / UPDATE TABLE...
 * - So sánh chi tiết TỪNG CỘT ở INSERT, UPDATE, DELETE để chỉ rõ sai ở mã nào, cột nào, giá trị nào
 * - Trả lời câu hỏi kiến thức CSDL & SQL (khóa chính tổ hợp, toàn vẹn tham chiếu, DELETE vs DROP, NOT NULL...)
 * - Bảo vệ quy chế thi 15 phút: không lộ đáp án khi đang chạy giờ thi.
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

  // Khoảng cách chỉnh sửa Levenshtein để bắt lỗi gõ nhầm tên bảng / tên cột
  function levenshtein(a, b) {
    const s = a.toLowerCase();
    const t = b.toLowerCase();
    const m = s.length;
    const n = t.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = s[i - 1] === t[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[m][n];
  }

  const SQL_RESERVED = new Set([
    'create', 'table', 'primary', 'key', 'not', 'null', 'varchar', 'nvarchar', 'char', 'text',
    'int', 'integer', 'float', 'date', 'decimal', 'insert', 'into', 'values', 'value', 'update',
    'set', 'where', 'delete', 'from', 'drop', 'select', 'and', 'or', 'foreign', 'references',
    'unique', 'default', 'check', 'constraint'
  ]);

  function findClosestToken(sql, target, ignoreList) {
    const ignore = new Set((ignoreList || []).map((x) => x.toLowerCase()));
    const tokens = sql.replace(/'[^']*'/g, ' ').match(/\b[A-Za-z_][A-Za-z0-9_]*\b/g) || [];
    let best = null;
    let bestDist = Infinity;
    const maxAllowed = target.length <= 4 ? 1 : 2;

    for (const tok of tokens) {
      const low = tok.toLowerCase();
      if (low === target.toLowerCase() || SQL_RESERVED.has(low) || ignore.has(low)) continue;
      const d = levenshtein(tok, target);
      if (d <= maxAllowed && d < bestDist) {
        bestDist = d;
        best = tok;
      }
    }
    return best;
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

    // Double equals == (C++/Python/JS habit)
    if (/[^<>!=]==[^=]/.test(sql.replace(/'[^']*'/g, "''"))) {
      issues.push('Trong SQL phép so sánh bằng chỉ dùng 1 dấu "=" (ví dụ WHERE Ma = \'...\'), KHÔNG dùng "==".');
    }

    // Trailing comma before closing paren
    if (/,\s*\)/.test(sql)) {
      const lines = sql.split(/\r?\n/);
      const badLineIdx = lines.findIndex((l) => /,\s*$/.test(l.trim()) || /,\s*\)/.test(l));
      const whereHint = badLineIdx >= 0 ? ` (kiểm tra dòng ${badLineIdx + 1}: "${lines[badLineIdx].trim()}")` : '';
      issues.push(
        `Dư dấu phẩy (,) ngay trước dấu đóng ngoặc ")"${whereHint}. Dòng cột hoặc giá trị cuối cùng không được đặt dấu phẩy phía sau.`
      );
    }

    // Semicolon used inside parentheses instead of comma
    const parenContent = sql.match(/\(([\s\S]*)\)/);
    if (parenContent && /;/.test(parenContent[1].replace(/'[^']*'/g, "''"))) {
      issues.push('Phát hiện dấu chấm phẩy (;) nằm bên trong ngoặc tròn (...). Giữa các cột/giá trị phải ngăn cách bằng dấu PHẨY (,), dấu ";" chỉ đặt ở cuối câu lệnh.');
    }

    // Common keyword typos
    if (/\bCREAT\s+TABLE\b/i.test(sql) || /\bCREATE\s+TABEL\b/i.test(sql) || /\bCREATE\s+TABL\b/i.test(sql)) {
      issues.push('Sai chính tả từ khóa: viết đúng là "CREATE TABLE".');
    }
    if (/\bPRYMARY\b|\bPRIMERY\b|\bPRIMAY\b/i.test(sql)) {
      issues.push('Sai chính tả: viết đúng là "PRIMARY KEY".');
    }
    if (/\bPRIMARYKEY\b/i.test(sql)) {
      issues.push('Thiếu dấu cách: "PRIMARYKEY" → phải tách thành "PRIMARY KEY".');
    }
    if (/\bNOTNULL\b/i.test(sql)) {
      issues.push('Thiếu dấu cách: "NOTNULL" → phải tách thành "NOT NULL".');
    }
    if (/\bVACHAR\b|\bVARCHA\b|\bVARCAR\b|\bVACHR\b/i.test(sql)) {
      issues.push('Sai chính tả kiểu dữ liệu: phải viết đúng là "VARCHAR(...)".');
    }
    if (/\bVARCHAR\b(?!\s*\(\s*\d+\s*\))/i.test(sql)) {
      issues.push('Kiểu VARCHAR nên ghi rõ độ dài trong ngoặc, ví dụ VARCHAR(10) hoặc VARCHAR(50).');
    }
    if (/\bVALUE\s*\(/i.test(sql) && !/\bVALUES\s*\(/i.test(sql)) {
      issues.push('Sai từ khóa: "VALUE (" → trong INSERT INTO bắt buộc có chữ S: "VALUES (".');
    }
    if (/^INSERT\s+(?!INTO\b)/i.test(sql)) {
      issues.push('Thiếu từ khóa "INTO": cú pháp đúng là "INSERT INTO TenBang (...) VALUES (...);".');
    }
    if (/^UPDATE\s+TABLE\b/i.test(sql)) {
      issues.push('Sai cú pháp "UPDATE TABLE" (thừa chữ TABLE) → cú pháp đúng là "UPDATE TenBang SET ... WHERE ...;".');
    }
    if (/^UPDATE\b/i.test(sql) && /\bWHERE\b[\s\S]*\bSET\b/i.test(sql)) {
      issues.push('Bị đảo ngược thứ tự mệnh đề: trong UPDATE phải viết "SET ..." TRƯỚC rồi mới đến "WHERE ...".');
    }
    if (/^DELETE\s+TABLE\b/i.test(sql)) {
      issues.push('Sai cú pháp: "DELETE TABLE" không hợp lệ để xóa dòng → phải dùng "DELETE FROM TenBang WHERE ...;".');
    }
    if (/^DELETE\s+\*\s+FROM\b/i.test(sql)) {
      issues.push('Thừa dấu "*" trong "DELETE * FROM" → trong SQL chuẩn chỉ viết "DELETE FROM TenBang WHERE ...;".');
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
      issues.push('Số lượng dấu nháy đơn (\') đang bị lẻ — có chuỗi chữ mở nháy nhưng chưa đóng nháy.');
    }

    // CREATE TABLE line-by-line checks
    if (/^CREATE\s+TABLE/i.test(upper)) {
      const m = sql.match(/\(([\s\S]*)\)/);
      if (m) {
        const inner = m[1];
        if (/=/.test(inner.replace(/'[^']*'/g, "''"))) {
          issues.push('Trong CREATE TABLE không dùng dấu "=" giữa tên cột và kiểu dữ liệu — chỉ cách nhau bằng dấu cách (ví dụ: MaDA VARCHAR(10) PRIMARY KEY).');
        }
        if (/\bPRIMARY\s+KEY\s+(VARCHAR|INT|INTEGER|FLOAT|DATE|CHAR|NVARCHAR)\b/i.test(inner)) {
          issues.push('Sai thứ tự khai báo cột: phải ghi "TenCot KieuDuLieu PRIMARY KEY" (kiểu dữ liệu đứng TRƯỚC PRIMARY KEY).');
        }
        if (/\bNOT\s+NULL\s+(VARCHAR|INT|INTEGER|FLOAT|DATE|CHAR|NVARCHAR)\b/i.test(inner)) {
          issues.push('Sai thứ tự khai báo cột: phải ghi "TenCot KieuDuLieu NOT NULL" (kiểu dữ liệu đứng TRƯỚC NOT NULL).');
        }

        const lines = inner
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        for (let i = 0; i < lines.length - 1; i++) {
          if (!lines[i].endsWith(',') && !lines[i].endsWith('(')) {
            issues.push(`Thiếu dấu phẩy (,) ở cuối dòng: "${lines[i]}".`);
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
        const isSingleQuoted = p.startsWith("'") && p.endsWith("'");
        const isDoubleQuoted = p.startsWith('"') && p.endsWith('"');
        const isNum = /^[+-]?\d+(\.\d+)?$/.test(p);
        const isNull = /^NULL$/i.test(p);
        if (isDoubleQuoted) {
          issues.push(`Giá trị thứ ${idx + 1} (${p}) đang dùng nháy kép — trong SQL chuẩn nên dùng nháy đơn: '${p.slice(1, -1)}'.`);
        } else if (!isSingleQuoted && !isNum && !isNull) {
          issues.push(`Giá trị thứ ${idx + 1} (${p}) là chuỗi chữ nên cần đặt trong dấu nháy đơn: '${p}'.`);
        }
      });
    }

    const whereMatch = sql.match(/WHERE\s+([A-Za-z0-9_]+)\s*=\s*([^;\s)]+)/i);
    if (whereMatch) {
      const rhs = whereMatch[2].trim();
      const isQuoted = (rhs.startsWith("'") && rhs.endsWith("'")) || (rhs.startsWith('"') && rhs.endsWith('"'));
      const isNum = /^[+-]?\d+(\.\d+)?$/.test(rhs);
      if (!isQuoted && !isNum && !/^NULL$/i.test(rhs)) {
        issues.push(`Trong điều kiện WHERE, mã chữ ${rhs} cần bọc trong dấu nháy đơn: '${rhs}'.`);
      }
    }
    return issues;
  }

  function inferKindFromSql(sql) {
    const lower = stripDiacriticsLower(sql);
    // Nếu là câu hỏi tiếng Việt (VD: "DELETE khác DROP thế nào?", "UPDATE là gì?") thì KHÔNG coi là dán lệnh SQL
    if (/[?]|khac|la gi|the nao|dung sao|nghia la|phan biet|tai sao|vi sao/.test(lower)) {
      return null;
    }
    const s = sql.trim().toUpperCase();
    if (/^(CREATE|CREAT)\s+TAB/i.test(s)) return 'a';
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
    const allKnownNames = q3 ? [q3.tableName, ...q3.cols.map((c) => c.name)] : [];

    // Kind-specific structural & fuzzy typo checks
    if (kind === 'a') {
      if (!/^CREAT(?:E)?\s+TAB/i.test(sql)) {
        issues.push('Câu 3a cần bắt đầu bằng "CREATE TABLE <TenBang> (...)".');
      }
      if (revealSolution && q3) {
        const tblMatch = sql.match(/^CREAT(?:E)?\s+TAB\w*\s+([A-Za-z0-9_]+)/i);
        if (tblMatch && tblMatch[1].toLowerCase() !== q3.tableName.toLowerCase()) {
          issues.push(`Sai tên bảng: bạn đang ghi "${tblMatch[1]}" → phải đổi thành "${q3.tableName}".`);
        } else if (!tblMatch) {
          issues.push(`Chưa thấy tên bảng "${q3.tableName}" ngay sau CREATE TABLE.`);
        }

        q3.cols.forEach((col) => {
          const colRegex = new RegExp(`\\b${col.name}\\b`, 'i');
          if (!colRegex.test(sql)) {
            const typo = findClosestToken(sql, col.name, allKnownNames);
            if (typo) {
              issues.push(`Gõ nhầm tên cột: "${typo}" → phải sửa thành "${col.name}".`);
            } else {
              issues.push(`Thiếu cột "${col.name}" (kiểu ${col.type}).`);
            }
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
      if (revealSolution && q3) {
        const tblMatch = sql.match(/^INSERT\s+(?:INTO\s+)?([A-Za-z0-9_]+)/i);
        if (tblMatch && tblMatch[1].toLowerCase() !== q3.tableName.toLowerCase()) {
          issues.push(`Sai tên bảng: bạn đang ghi "${tblMatch[1]}" → phải là "${q3.tableName}".`);
        }
      }
    } else if (kind === 'c') {
      if (!/\bSET\b/i.test(sql)) {
        issues.push('Thiếu từ khóa "SET" để chỉ định cột cần đổi giá trị (ví dụ: SET Cot = GiaTri).');
      }
      if (!/\bWHERE\b/i.test(sql)) {
        issues.push('Thiếu mệnh đề "WHERE" — nếu không có WHERE, lệnh UPDATE sẽ sửa nhầm TẤT CẢ các dòng trong bảng!');
      }
      issues.push(...detectMissingQuotesInValues(sql, null));

      if (revealSolution && q3) {
        const tblMatch = sql.match(/^UPDATE\s+(?:TABLE\s+)?([A-Za-z0-9_]+)/i);
        if (tblMatch && tblMatch[1].toLowerCase() !== q3.tableName.toLowerCase()) {
          issues.push(`Sai tên bảng: bạn đang ghi "${tblMatch[1]}" → phải là "${q3.tableName}".`);
        }
        const setMatch = sql.match(/\bSET\s+([A-Za-z0-9_]+)\s*=\s*([^;\s]+)/i);
        if (setMatch) {
          const setCol = setMatch[1];
          const setVal = setMatch[2];
          if (setCol.toLowerCase() !== q3.updateCol.toLowerCase()) {
            issues.push(`Cột trong SET đang là "${setCol}" → đề yêu cầu cập nhật cột "${q3.updateCol}".`);
          } else if (Number(setVal.replace(/^['"]|['"]$/g, '')) !== q3.updateVal) {
            issues.push(`Giá trị mới trong SET đang là "${setVal}" → đề yêu cầu đổi thành ${q3.updateVal}.`);
          }
        }
        const pkName = q3.cols.find((c) => c.pk).name;
        const wMatch = sql.match(/\bWHERE\s+([A-Za-z0-9_]+)\s*=\s*['"]?([^'";\s]+)['"]?/i);
        if (wMatch) {
          if (wMatch[1].toLowerCase() !== pkName.toLowerCase()) {
            issues.push(`Cột điều kiện trong WHERE đang là "${wMatch[1]}" → phải lọc theo khóa chính "${pkName}".`);
          } else if (wMatch[2].toLowerCase() !== String(q3.targetRow[pkName]).toLowerCase()) {
            issues.push(`Mã điều kiện trong WHERE đang là '${wMatch[2]}' → đề yêu cầu mã '${q3.targetRow[pkName]}'.`);
          }
        }
      }
    } else if (kind === 'd') {
      if (!/\bWHERE\b/i.test(sql)) {
        issues.push('Thiếu mệnh đề "WHERE" — nếu không có WHERE, lệnh DELETE FROM sẽ xóa SẠCH toàn bộ dữ liệu trong bảng!');
      }
      issues.push(...detectMissingQuotesInValues(sql, null));

      if (revealSolution && q3) {
        const tblMatch = sql.match(/^DELETE\s+(?:\*\s+)?(?:FROM\s+|TABLE\s+)?([A-Za-z0-9_]+)/i);
        if (tblMatch && tblMatch[1].toLowerCase() !== q3.tableName.toLowerCase()) {
          issues.push(`Sai tên bảng: bạn đang ghi "${tblMatch[1]}" → phải là "${q3.tableName}".`);
        }
        const pkName = q3.cols.find((c) => c.pk).name;
        const wMatch = sql.match(/\bWHERE\s+([A-Za-z0-9_]+)\s*=\s*['"]?([^'";\s]+)['"]?/i);
        if (wMatch) {
          if (wMatch[1].toLowerCase() !== pkName.toLowerCase()) {
            issues.push(`Cột điều kiện trong WHERE đang là "${wMatch[1]}" → phải lọc theo khóa chính "${pkName}".`);
          } else if (wMatch[2].toLowerCase() !== String(q3.targetRow[pkName]).toLowerCase()) {
            issues.push(`Mã cần xóa trong WHERE đang là '${wMatch[2]}' → đề yêu cầu xóa dòng có ${pkName} = '${q3.targetRow[pkName]}'.`);
          }
        }
      }
    }

    // Run against MiniSQL for exact runtime + column-by-column semantic checks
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
        // Translate unknown column error with Levenshtein suggestion if possible
        const colErr = res.error.match(/cột "([^"]+)"/i);
        if (colErr) {
          const badCol = colErr[1];
          const closest = q3.cols.find((c) => levenshtein(c.name, badCol) <= 2);
          if (closest) {
            issues.push(`Gõ nhầm tên cột "${badCol}" → sửa thành "${closest.name}".`);
          }
        }
        if (!issues.some((x) => x.includes(res.error))) {
          issues.push(`Lỗi khi chạy thử bằng MiniSQL: ${res.error}`);
        }
      } else if (kind === 'a') {
        const tKey = Object.keys(db.tables).find((k) => k.toLowerCase() === q3.tableName.toLowerCase());
        const tbl = tKey ? db.tables[tKey] : null;
        if (tbl) {
          q3.cols.forEach((reqCol) => {
            const got = tbl.columns.find((c) => c.name.toLowerCase() === reqCol.name.toLowerCase());
            if (!got) return;
            if (reqCol.pk && !got.primaryKey) {
              const wrongPk = tbl.columns.find((c) => c.primaryKey);
              issues.push(
                wrongPk
                  ? `Bạn đặt PRIMARY KEY nhầm sang cột "${wrongPk.name}" → phải chuyển về cột "${reqCol.name}".`
                  : `Cột "${reqCol.name}" chưa có PRIMARY KEY.`
              );
            }
            if (reqCol.notNull && !reqCol.pk && !got.notNull) {
              issues.push(`Cột "${reqCol.name}" chưa gắn ràng buộc NOT NULL.`);
            }
            const reqBase = reqCol.type.split('(')[0].toUpperCase();
            const gotBase = got.type.split('(')[0].toUpperCase();
            const typeOk =
              gotBase === reqBase ||
              (reqBase === 'VARCHAR' && ['NVARCHAR', 'CHAR', 'TEXT'].includes(gotBase)) ||
              (reqBase === 'INT' && ['INTEGER', 'SMALLINT', 'BIGINT'].includes(gotBase));
            if (!typeOk) {
              issues.push(`Sai kiểu dữ liệu ở cột "${reqCol.name}": bạn khai báo ${got.type} → đề yêu cầu ${reqCol.type}.`);
            }
          });
        }
      } else if (kind === 'b') {
        const tbl = db.tables[q3.tableName];
        if (tbl && tbl.rows.length > 0) {
          const row = tbl.rows[tbl.rows.length - 1];
          q3.cols.forEach((c) => {
            const expected = q3.targetRow[c.name];
            const actual = row[c.name];
            if (typeof expected === 'number') {
              if (Number(actual) !== expected) {
                issues.push(`Sai giá trị cột "${c.name}": bạn chèn "${actual}" nhưng đề yêu cầu số ${expected}.`);
              } else if (typeof actual === 'string') {
                issues.push(`Cột "${c.name}" là kiểu số (INT) — bạn nên viết thẳng ${expected}, không bọc trong dấu nháy đơn.`);
              }
            } else if (stripDiacriticsLower(actual) !== stripDiacriticsLower(expected)) {
              issues.push(`Sai giá trị cột "${c.name}": bạn chèn "${actual}" nhưng đề yêu cầu '${expected}'.`);
            }
          });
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
          issues.push('Điều kiện WHERE bị thiếu hoặc sai nên đã cập nhật nhầm sang các dòng khác!');
        } else if (!targetAfter || Number(targetAfter[q3.updateCol]) !== q3.updateVal) {
          issues.push(
            `Giá trị "${q3.updateCol}" của dòng ${pkName} = '${q3.targetRow[pkName]}' vẫn là ${
              targetAfter ? targetAfter[q3.updateCol] : '?'
            }, chưa đổi thành ${q3.updateVal}.`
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
          issues.push('Lệnh DELETE đã xóa sạch cả các dòng khác trong bảng — kiểm tra lại điều kiện WHERE.');
        }
      }
    }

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
        '• Dán 1 câu SQL vào ô chat này để mình soi <em>lỗi cú pháp chung</em> (dư dấu phẩy, thiếu nháy đơn, dùng ==, sai chính tả từ khóa…).',
        '• Hỏi kiến thức chung như: <em>"vai trò khóa chính"</em>, <em>"DELETE khác DROP thế nào"</em>, <em>"tại sao bảng 3 có 3 cột khóa chính"</em>.',
        '• Hoặc nộp bài xong / chuyển sang <strong>Đề 06 · Hướng dẫn</strong> để mình chỉ lỗi chi tiết từng ý.'
      ].join('<br>');
    }

    const blocks = [];

    // Câu 1
    exam.q1.items.forEach((item, idx) => {
      const picked = answers.q1[idx];
      if (picked !== item.correct) {
        blocks.push(
          `<strong>⚠ Câu 1${String.fromCharCode(97 + idx)}:</strong> Bạn chọn <code>${esc(
            picked || 'trống'
          )}</code> → đáp án đúng là <code>${esc(item.correct)}</code>.<br>${esc(item.explain)}`
        );
      }
    });

    // Câu 2a
    if (answers.q2a !== exam.q2.aCorrect) {
      blocks.push(
        `<strong>⚠ Câu 2a:</strong> Bạn chọn <code>${esc(answers.q2a || 'trống')}</code> → đáp án đúng là <code>${esc(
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
    if (inferredKind && text.length >= 8) {
      const diag = diagnoseSqlStatement(inferredKind, text, allowReveal ? q3 : null, allowReveal);
      const note = !allowReveal
        ? '<div class="ai-note">Đang thi 15 phút: chỉ soi lỗi cú pháp chung, không đối chiếu đáp án của đề.</div>'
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
        return `Khi đang làm bài tính giờ 15 phút, mình không lộ đáp án Câu 3${k}. Bạn có thể <strong>dán thẳng câu SQL bạn gõ</strong> vào đây để mình soi lỗi cú pháp (dư phẩy, thiếu nháy đơn, dùng ==, thiếu WHERE…), hoặc chuyển sang <strong>Đề 06 · Hướng dẫn</strong>.`;
      }
      const diag = diagnoseSqlStatement(k, ctx.answers.q3[k], q3, true);
      return formatDiagHtml(diag);
    }

    // 4. Deep Tin 11 CSDL & SQL Q&A knowledge base
    if (lower.includes('drop') && (lower.includes('delete') || lower.includes('khac') || lower.includes('la gi'))) {
      return [
        '<strong>Phân biệt DELETE FROM và DROP TABLE:</strong>',
        '<ul class="ai-list">',
        '<li><code>DELETE FROM TenBang WHERE ...;</code> — chỉ xóa <strong>các dòng dữ liệu</strong> thỏa điều kiện; cấu trúc bảng vẫn còn nguyên.</li>',
        '<li><code>DROP TABLE TenBang;</code> — xóa bay <strong>cả bảng lẫn cấu trúc cột</strong> khỏi CSDL.</li>',
        '</ul>',
        'Trong Câu 3d đề yêu cầu xóa 1 dòng → luôn dùng <code>DELETE FROM ... WHERE ...;</code>!'
      ].join('');
    }

    if (lower.includes('not null')) {
      return [
        '<strong>Ràng buộc NOT NULL nghĩa là gì?</strong>',
        '<ul class="ai-list">',
        '<li>Bắt buộc cột đó <strong>không được để trống</strong> (không nhận giá trị <code>NULL</code>) khi thêm dòng bằng <code>INSERT INTO</code>.</li>',
        '<li>Cột đã là <code>PRIMARY KEY</code> mặc định luôn là <code>NOT NULL</code> và duy nhất.</li>',
        '<li>Cách viết trong <code>CREATE TABLE</code>: đặt sau kiểu dữ liệu, ví dụ <code>TenDA VARCHAR(50) NOT NULL</code>.</li>',
        '</ul>'
      ].join('');
    }

    if (lower.includes('to hop') || (lower.includes('3 cot') && lower.includes('khoa chinh')) || lower.includes('1c')) {
      return [
        '<strong>Vì sao bảng thứ 3 phải dùng Khóa chính tổ hợp 3 cột?</strong>',
        '<ul class="ai-list">',
        '<li>Bảng thứ 3 ghi lại các sự kiện lặp lại (như 1 nhóm nộp nhiều đợt báo cáo, 1 khách mua cùng món ở nhiều ngày khác nhau).</li>',
        '<li>Nếu chỉ lấy 1 cột hoặc 2 cột mã thì sẽ bị <strong>trùng lặp</strong> → phải gộp thêm cột thời điểm/đợt thành bộ 3 cột <code>(Mã1, Mã2, CộtThờiĐiểm/Đợt)</code>.</li>',
        '<li>Lưu ý: <strong>không</strong> chọn cột số liệu cuối cùng (như <code>DiemSo</code>, <code>SoLuong</code>, <code>TinhTrang</code>) vào khóa chính!</li>',
        '</ul>'
      ].join('');
    }

    if (lower.includes('toan ven') || lower.includes('trung khoa')) {
      return [
        '<strong>2 quy tắc ràng buộc hay ra trong đề Tin 11 (C9 &amp; C10):</strong>',
        '<ul class="ai-list">',
        '<li><strong>Trùng khóa chính (C9):</strong> Khi thêm dòng có giá trị khóa chính đã tồn tại → HQTCSDL <strong>báo lỗi và từ chối</strong> thêm bản ghi.</li>',
        '<li><strong>Toàn vẹn tham chiếu (C10):</strong> Giá trị cột khóa ngoại thêm vào bảng con <strong>bắt buộc phải tồn tại</strong> ở cột khóa chính bảng cha; nếu chưa có → hệ thống <strong>từ chối</strong>.</li>',
        '</ul>'
      ].join('');
    }

    if ((lower.includes('update') && lower.includes('insert')) || lower.includes('khac nhau')) {
      return [
        '<strong>Phân biệt nhanh 4 lệnh SQL (Câu 3a–3d):</strong>',
        '<ul class="ai-list">',
        '<li><code>CREATE TABLE</code>: tạo khung bảng mới (ban đầu có 0 dòng dữ liệu).</li>',
        '<li><code>INSERT INTO ... VALUES</code>: thêm <strong>dòng mới</strong> vào bảng.</li>',
        '<li><code>UPDATE ... SET ... WHERE</code>: <strong>sửa</strong> giá trị trên dòng đã có sẵn.</li>',
        '<li><code>DELETE FROM ... WHERE</code>: <strong>xóa</strong> dòng đã có sẵn.</li>',
        '</ul>'
      ].join('');
    }

    if (lower.includes('varchar') || lower.includes('int') || lower.includes('kieu du lieu')) {
      return [
        '<strong>Phân biệt VARCHAR và INT khi gõ SQL:</strong>',
        '<ul class="ai-list">',
        '<li><code>VARCHAR(n)</code>: kiểu chuỗi kí tự tối đa <code>n</code> kí tự (mã, họ tên, tên sản phẩm…). Khi chèn hoặc so sánh <strong>bắt buộc bọc trong nháy đơn</strong>: <code>\'DA03\'</code>.</li>',
        '<li><code>INT</code>: kiểu số nguyên (số tuần, số trang, đơn giá, số lượng…). Khi chèn hoặc so sánh <strong>viết thẳng số, không nháy đơn</strong>: <code>8</code>, <code>25000</code>.</li>',
        '</ul>'
      ].join('');
    }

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
        "<li>Nhớ dùng 1 dấu <code>=</code> (không dùng <code>==</code>) và bọc mã chữ trong nháy đơn: <code>WHERE Ma = 'MA01';</code></li>",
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
      'Bạn có thể hỏi cụ thể hơn hoặc dán thẳng đoạn SQL bị lỗi vào đây để mình phân tích từng dòng nhé! Ví dụ:',
      '<ul class="ai-list">',
      '<li>Dán câu SQL của bạn để soi lỗi chính tả tên cột/bảng, dấu phẩy, nháy đơn, WHERE…</li>',
      '<li>Hỏi: <em>"DELETE khác DROP thế nào"</em>, <em>"tại sao bảng 3 có 3 cột khóa chính"</em>, <em>"NOT NULL là gì"</em>, <em>"VARCHAR khác INT thế nào"</em>, <em>"vai trò khóa chính"</em>.</li>',
      '</ul>'
    ].join('');
  }

  /* ==================== UI MOUNTING ==================== */
  function mountUi() {
    if (typeof document === 'undefined' || !document.body) return;
    if (document.getElementById('ai-panel')) return;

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

    document.body.appendChild(panel);

    const msgsEl = document.getElementById('ai-messages');
    const inputEl = document.getElementById('ai-input');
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
      } else if (ctx.status === 'submitted' && ctx.grading) {
        const wrongCount = ctx.grading.items.filter((it) => !it.pass).length;
        modeEl.textContent =
          wrongCount > 0 ? `Đã nộp · Phát hiện ${wrongCount} lỗi` : 'Đã nộp · Bài làm đạt 2,50/2,50';
      } else if (ctx.status === 'running') {
        modeEl.textContent = 'Đang thi 15p · Chỉ gợi ý cú pháp';
      } else {
        modeEl.textContent = 'Sẵn sàng hỗ trợ';
      }
    }

    function openPanel() {
      panel.classList.remove('hidden');
      syncStatus();
    }

    function closePanel() {
      panel.classList.add('hidden');
    }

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
          appendMsg(
            'bot',
            answerUserMessage('vai trò khóa chính', ctx) + '<hr class="ai-sep">' + answerUserMessage('mẹo khóa ngoại', ctx)
          );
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
      'Chào bạn! Mình là <strong>Trợ lí AI soi lỗi SQL &amp; CSDL</strong>.<br>Hãy dán câu SQL bạn đang nghi sai hoặc đặt câu hỏi (VD: <em>DELETE khác DROP thế nào</em>, <em>tại sao bảng 3 có 3 cột khóa chính</em>) để mình phân tích chi tiết nhé!'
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
