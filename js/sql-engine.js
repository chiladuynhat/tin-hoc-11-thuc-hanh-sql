/**
 * MiniSQL — Bộ thực thi SQL chạy trực tiếp trên trình duyệt cho Tin học 11 (Bài 13 & 14)
 * Hỗ trợ: CREATE TABLE (PRIMARY KEY, NOT NULL, FOREIGN KEY), INSERT INTO, DELETE FROM,
 * UPDATE, SELECT, DROP TABLE với kiểm tra ràng buộc toàn vẹn và thông báo lỗi tiếng Việt rõ ràng.
 */
(function (global) {
  'use strict';

  function stripComments(sql) {
    return sql
      .replace(/--[^\n\r]*/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .trim();
  }

  function splitStatements(sql) {
    const cleaned = stripComments(sql);
    const stmts = [];
    let current = '';
    let inSingle = false;
    let inDouble = false;

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (ch === "'" && !inDouble) {
        if (inSingle && cleaned[i + 1] === "'") {
          current += "''";
          i++;
          continue;
        }
        inSingle = !inSingle;
        current += ch;
      } else if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        current += ch;
      } else if (ch === ';' && !inSingle && !inDouble) {
        if (current.trim()) stmts.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) stmts.push(current.trim());
    return stmts;
  }

  function splitTopLevelCommas(str) {
    const parts = [];
    let cur = '';
    let depth = 0;
    let inSingle = false;
    let inDouble = false;

    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "'" && !inDouble) {
        if (inSingle && str[i + 1] === "'") {
          cur += "''";
          i++;
          continue;
        }
        inSingle = !inSingle;
        cur += ch;
      } else if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        cur += ch;
      } else if (!inSingle && !inDouble) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (ch === ',' && depth === 0) {
          if (cur.trim()) parts.push(cur.trim());
          cur = '';
          continue;
        }
        cur += ch;
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
  }

  function unquoteIdent(name) {
    const s = name.trim();
    if ((s.startsWith('`') && s.endsWith('`')) || (s.startsWith('"') && s.endsWith('"')) || (s.startsWith('[') && s.endsWith(']'))) {
      return s.slice(1, -1).trim();
    }
    return s;
  }

  function parseLiteral(raw) {
    const s = raw.trim();
    if (/^NULL$/i.test(s)) return null;
    if (/^TRUE$/i.test(s)) return true;
    if (/^FALSE$/i.test(s)) return false;
    // Handle N'...' (SQL Server Unicode literal) or '...' or "..."
    if ((/^N'/i.test(s) && s.endsWith("'")) || (s.startsWith("'") && s.endsWith("'"))) {
      const inner = /^N'/i.test(s) ? s.slice(2, -1) : s.slice(1, -1);
      return inner.replace(/''/g, "'");
    }
    if (s.startsWith('"') && s.endsWith('"')) {
      return s.slice(1, -1).replace(/""/g, '"');
    }
    if (/^[+-]?\d+(\.\d+)?$/.test(s)) {
      return Number(s);
    }
    throw new Error(`Giá trị không hợp lệ: "${s}". Chuỗi kí tự hoặc ngày tháng cần đặt trong dấu nháy đơn '...'.`);
  }

  function findTableKey(tables, name) {
    const lower = name.toLowerCase();
    return Object.keys(tables).find((k) => k.toLowerCase() === lower) || null;
  }

  function findCol(table, name) {
    const lower = name.toLowerCase();
    return table.columns.find((c) => c.name.toLowerCase() === lower) || null;
  }

  function valuesEqual(a, b) {
    if (a === null || b === null) return a === b;
    if (typeof a === 'number' && typeof b === 'number') return a === b;
    return String(a).toLowerCase() === String(b).toLowerCase();
  }

  function evalWhere(row, table, whereStr) {
    if (!whereStr || !whereStr.trim()) return true;

    // Split by OR at top level
    const orParts = splitLogical(whereStr, 'OR');
    return orParts.some((orPart) => {
      const andParts = splitLogical(orPart, 'AND');
      return andParts.every((cond) => evalAtom(row, table, cond));
    });
  }

  function splitLogical(str, keyword) {
    const parts = [];
    let cur = '';
    let inSingle = false;
    let inDouble = false;
    let depth = 0;
    const kwLen = keyword.length;

    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "'" && !inDouble) inSingle = !inSingle;
      else if (ch === '"' && !inSingle) inDouble = !inDouble;
      else if (!inSingle && !inDouble) {
        if (ch === '(') depth++;
        else if (ch === ')') depth--;
        if (depth === 0) {
          const slice = str.slice(i, i + kwLen);
          const prev = i === 0 ? ' ' : str[i - 1];
          const next = i + kwLen >= str.length ? ' ' : str[i + kwLen];
          if (slice.toUpperCase() === keyword && /\s|\)/.test(prev) && /\s|\(/.test(next)) {
            parts.push(cur.trim());
            cur = '';
            i += kwLen - 1;
            continue;
          }
        }
      }
      cur += ch;
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
  }

  function evalAtom(row, table, condRaw) {
    let cond = condRaw.trim();
    while (cond.startsWith('(') && cond.endsWith(')')) {
      // Only strip matching outer parens
      let depth = 0;
      let balanced = true;
      for (let i = 0; i < cond.length - 1; i++) {
        if (cond[i] === '(') depth++;
        else if (cond[i] === ')') depth--;
        if (depth === 0) {
          balanced = false;
          break;
        }
      }
      if (balanced) cond = cond.slice(1, -1).trim();
      else break;
    }

    const isNullMatch = cond.match(/^([A-Za-z0-9_`\["\]]+)\s+IS\s+(NOT\s+)?NULL$/i);
    if (isNullMatch) {
      const colName = unquoteIdent(isNullMatch[1]);
      const col = findCol(table, colName);
      if (!col) throw new Error(`Không tìm thấy cột "${colName}" trong bảng "${table.name}".`);
      const isNot = Boolean(isNullMatch[2]);
      return isNot ? row[col.name] !== null : row[col.name] === null;
    }

    const opMatch = cond.match(/^([A-Za-z0-9_`\["\]]+)\s*(<=|>=|<>|!=|=|<|>|LIKE)\s*(.+)$/i);
    if (!opMatch) {
      throw new Error(`Biểu thức điều kiện WHERE không đúng cú pháp: "${cond}".`);
    }

    const colName = unquoteIdent(opMatch[1]);
    const op = opMatch[2].toUpperCase();
    const rhs = parseLiteral(opMatch[3]);
    const col = findCol(table, colName);
    if (!col) throw new Error(`Không tìm thấy cột "${colName}" trong bảng "${table.name}".`);

    const lhs = row[col.name];
    if (lhs === null || rhs === null) return false;

    if (op === '=') return valuesEqual(lhs, rhs);
    if (op === '!=' || op === '<>') return !valuesEqual(lhs, rhs);
    if (op === '<') return Number(lhs) < Number(rhs) || (isNaN(Number(lhs)) && String(lhs) < String(rhs));
    if (op === '>') return Number(lhs) > Number(rhs) || (isNaN(Number(lhs)) && String(lhs) > String(rhs));
    if (op === '<=') return Number(lhs) <= Number(rhs) || (isNaN(Number(lhs)) && String(lhs) <= String(rhs));
    if (op === '>=') return Number(lhs) >= Number(rhs) || (isNaN(Number(lhs)) && String(lhs) >= String(rhs));
    if (op === 'LIKE') {
      const pattern = String(rhs)
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/%/g, '.*')
        .replace(/_/g, '.');
      return new RegExp('^' + pattern + '$', 'i').test(String(lhs));
    }
    return false;
  }

  class MiniSQL {
    constructor() {
      this.tables = {};
    }

    clone() {
      const copy = new MiniSQL();
      copy.tables = JSON.parse(JSON.stringify(this.tables));
      return copy;
    }

    reset() {
      this.tables = {};
    }

    execute(sqlText) {
      const stmts = splitStatements(sqlText);
      if (stmts.length === 0) {
        return {
          ok: false,
          results: [],
          error: 'Chưa có câu lệnh SQL nào để thực thi. Hãy nhập lệnh CREATE TABLE, INSERT INTO, SELECT hoặc DELETE FROM.'
        };
      }

      const results = [];
      for (const stmt of stmts) {
        try {
          const res = this.executeOne(stmt);
          results.push(res);
        } catch (err) {
          return {
            ok: false,
            results,
            error: err.message,
            failedStatement: stmt
          };
        }
      }
      return { ok: true, results, error: null };
    }

    executeOne(stmt) {
      const trimmed = stmt.trim();
      const upper = trimmed.toUpperCase();

      if (upper.startsWith('CREATE TABLE')) return this.execCreateTable(trimmed);
      if (upper.startsWith('INSERT INTO') || upper.startsWith('INSERT ')) return this.execInsert(trimmed);
      if (upper.startsWith('DELETE FROM') || upper.startsWith('DELETE ')) return this.execDelete(trimmed);
      if (upper.startsWith('SELECT ')) return this.execSelect(trimmed);
      if (upper.startsWith('UPDATE ')) return this.execUpdate(trimmed);
      if (upper.startsWith('DROP TABLE')) return this.execDropTable(trimmed);

      throw new Error(
        `Câu lệnh chưa được hỗ trợ hoặc sai từ khóa đầu: "${trimmed.split(/\s+/)[0]}". Hỗ trợ: CREATE TABLE, INSERT INTO, SELECT, UPDATE, DELETE FROM, DROP TABLE.`
      );
    }

    execCreateTable(stmt) {
      const m = stmt.match(/^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z0-9_`\["\]]+)\s*\(([\s\S]+)\)$/i);
      if (!m) {
        throw new Error(
          'Sai cú pháp CREATE TABLE. Mẫu chuẩn: CREATE TABLE TenBang (Cot1 KieuDuLieu PRIMARY KEY, Cot2 KieuDuLieu NOT NULL);'
        );
      }

      const tableName = unquoteIdent(m[1]);
      const ifNotExists = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS/i.test(stmt);
      const existingKey = findTableKey(this.tables, tableName);
      if (existingKey) {
        if (ifNotExists) {
          return {
            type: 'CREATE_TABLE',
            table: existingKey,
            message: `Bảng "${existingKey}" đã tồn tại (bỏ qua do có IF NOT EXISTS).`
          };
        }
        throw new Error(`Bảng "${existingKey}" đã tồn tại trong CSDL. Hãy dùng tên khác hoặc xóa bảng cũ trước.`);
      }

      const defs = splitTopLevelCommas(m[2]);
      if (defs.length === 0) {
        throw new Error(`Bảng "${tableName}" cần có ít nhất 1 cột.`);
      }

      const columns = [];
      const primaryKeys = [];
      const foreignKeys = [];

      for (const rawDef of defs) {
        const def = rawDef.trim();
        if (!def) continue;

        // Table-level PRIMARY KEY
        const pkMatch = def.match(/^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)$/i);
        if (pkMatch) {
          const pkCols = pkMatch[1].split(',').map((c) => unquoteIdent(c));
          pkCols.forEach((c) => {
            if (!primaryKeys.some((x) => x.toLowerCase() === c.toLowerCase())) primaryKeys.push(c);
          });
          continue;
        }

        // Table-level FOREIGN KEY
        const fkMatch = def.match(
          /^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+([A-Za-z0-9_`\["\]]+)\s*\(([^)]+)\)/i
        );
        if (fkMatch) {
          foreignKeys.push({
            column: unquoteIdent(fkMatch[1]),
            refTable: unquoteIdent(fkMatch[2]),
            refColumn: unquoteIdent(fkMatch[3])
          });
          continue;
        }

        // Column definition: name type [constraints...]
        const colMatch = def.match(/^([A-Za-z0-9_`\["\]]+)\s+([A-Za-z]+(?:\s*\([^)]*\))?)([\s\S]*)$/i);
        if (!colMatch) {
          throw new Error(`Định nghĩa cột không hợp lệ: "${def}". Cần ghi rõ "TenCot KieuDuLieu [Ràng buộc]".`);
        }

        const colName = unquoteIdent(colMatch[1]);
        const colType = colMatch[2].replace(/\s+/g, '').toUpperCase();
        const rest = (colMatch[3] || '').trim();

        if (columns.some((c) => c.name.toLowerCase() === colName.toLowerCase())) {
          throw new Error(`Trùng tên cột "${colName}" trong bảng "${tableName}".`);
        }

        const isPk = /\bPRIMARY\s+KEY\b/i.test(rest);
        const isNotNull = isPk || /\bNOT\s+NULL\b/i.test(rest);
        const isUnique = isPk || /\bUNIQUE\b/i.test(rest);

        // Inline REFERENCES
        const inlineRef = rest.match(/\bREFERENCES\s+([A-Za-z0-9_`\["\]]+)\s*\(([^)]+)\)/i);
        if (inlineRef) {
          foreignKeys.push({
            column: colName,
            refTable: unquoteIdent(inlineRef[1]),
            refColumn: unquoteIdent(inlineRef[2])
          });
        }

        if (isPk) primaryKeys.push(colName);

        columns.push({
          name: colName,
          type: colType,
          primaryKey: isPk,
          notNull: isNotNull,
          unique: isUnique
        });
      }

      // Apply table-level PKs onto column definitions
      for (const pk of primaryKeys) {
        const col = columns.find((c) => c.name.toLowerCase() === pk.toLowerCase());
        if (!col) {
          throw new Error(`Cột khóa chính "${pk}" không tồn tại trong danh sách cột của bảng "${tableName}".`);
        }
        col.primaryKey = true;
        col.notNull = true;
        col.unique = true;
      }

      // Normalize FK references
      const normalizedFks = foreignKeys.map((fk) => {
        const col = columns.find((c) => c.name.toLowerCase() === fk.column.toLowerCase());
        if (!col) {
          throw new Error(`Cột khóa ngoại "${fk.column}" không tồn tại trong bảng "${tableName}".`);
        }
        const refTableKey = findTableKey(this.tables, fk.refTable);
        if (refTableKey) {
          const refCol = findCol(this.tables[refTableKey], fk.refColumn);
          if (!refCol) {
            throw new Error(`Cột tham chiếu "${fk.refColumn}" không tồn tại trong bảng "${refTableKey}".`);
          }
          return { column: col.name, refTable: refTableKey, refColumn: refCol.name };
        }
        return { column: col.name, refTable: fk.refTable, refColumn: fk.refColumn };
      });

      this.tables[tableName] = {
        name: tableName,
        columns,
        primaryKey: columns.filter((c) => c.primaryKey).map((c) => c.name),
        foreignKeys: normalizedFks,
        rows: []
      };

      const pkLabel = this.tables[tableName].primaryKey.length
        ? `Khóa chính: ${this.tables[tableName].primaryKey.join(', ')}`
        : 'Chưa khai báo khóa chính';

      return {
        type: 'CREATE_TABLE',
        table: tableName,
        message: `Đã khởi tạo bảng "${tableName}" với ${columns.length} cột (${pkLabel}). Bảng hiện có 0 bản ghi (chỉ có cấu trúc cột, chưa có dữ liệu).`
      };
    }

    execInsert(stmt) {
      const m = stmt.match(
        /^INSERT\s+INTO\s+([A-Za-z0-9_`\["\]]+)\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]+)$/i
      );
      if (!m) {
        throw new Error(
          "Sai cú pháp INSERT INTO. Mẫu chuẩn: INSERT INTO TenBang (Cot1, Cot2) VALUES ('GiaTri1', 'GiaTri2');"
        );
      }

      const rawTable = unquoteIdent(m[1]);
      const tableKey = findTableKey(this.tables, rawTable);
      if (!tableKey) {
        throw new Error(`Không tìm thấy bảng "${rawTable}". Hãy tạo bảng bằng CREATE TABLE trước khi thêm dữ liệu.`);
      }
      const table = this.tables[tableKey];

      let targetCols;
      if (m[2]) {
        const colNames = m[2].split(',').map((c) => unquoteIdent(c));
        targetCols = colNames.map((cn) => {
          const col = findCol(table, cn);
          if (!col) throw new Error(`Cột "${cn}" không tồn tại trong bảng "${table.name}".`);
          return col;
        });
      } else {
        targetCols = table.columns;
      }

      // Parse one or multiple tuples: (...), (...)
      const valuesBlock = m[3].trim();
      const tuples = splitTopLevelCommas(valuesBlock);
      if (tuples.length === 0) {
        throw new Error('Thiếu danh sách giá trị sau từ khóa VALUES.');
      }

      const insertedRows = [];
      for (const tupleRaw of tuples) {
        const t = tupleRaw.trim();
        if (!t.startsWith('(') || !t.endsWith(')')) {
          throw new Error(`Danh sách giá trị phải nằm trong dấu ngoặc đơn: "${t}".`);
        }
        const rawVals = splitTopLevelCommas(t.slice(1, -1));
        if (rawVals.length !== targetCols.length) {
          throw new Error(
            `Số lượng giá trị (${rawVals.length}) không khớp với số cột (${targetCols.length}) của bảng "${table.name}".`
          );
        }

        const row = {};
        table.columns.forEach((c) => {
          row[c.name] = null;
        });

        targetCols.forEach((col, idx) => {
          const val = parseLiteral(rawVals[idx]);
          row[col.name] = val;
        });

        // Validate NOT NULL
        for (const col of table.columns) {
          if (col.notNull && (row[col.name] === null || row[col.name] === '')) {
            throw new Error(
              `Lỗi vi phạm ràng buộc NOT NULL: Cột "${col.name}" trong bảng "${table.name}" không được để trống (NULL).`
            );
          }
        }

        // Validate PRIMARY KEY (single or composite)
        if (table.primaryKey.length > 0) {
          const duplicate = table.rows.some((existing) =>
            table.primaryKey.every((pkCol) => valuesEqual(existing[pkCol], row[pkCol]))
          );
          if (duplicate) {
            const pkVals = table.primaryKey.map((pk) => `${pk}=${JSON.stringify(row[pk])}`).join(', ');
            throw new Error(
              `Lỗi vi phạm KHÓA CHÍNH (PRIMARY KEY): Giá trị (${pkVals}) đã tồn tại trong bảng "${table.name}". Hệ quản trị CSDL từ chối thêm bản ghi trùng khóa chính!`
            );
          }
        }

        // Validate UNIQUE columns
        for (const col of table.columns) {
          if (col.unique && !col.primaryKey && row[col.name] !== null) {
            const dup = table.rows.some((r) => valuesEqual(r[col.name], row[col.name]));
            if (dup) {
              throw new Error(`Lỗi vi phạm UNIQUE: Giá trị "${row[col.name]}" đã tồn tại ở cột "${col.name}".`);
            }
          }
        }

        // Validate FOREIGN KEY (Referential Integrity)
        for (const fk of table.foreignKeys) {
          const fkVal = row[fk.column];
          if (fkVal === null) continue;
          const parentKey = findTableKey(this.tables, fk.refTable);
          if (parentKey) {
            const parentTable = this.tables[parentKey];
            const exists = parentTable.rows.some((pr) => valuesEqual(pr[fk.refColumn], fkVal));
            if (!exists) {
              throw new Error(
                `Lỗi vi phạm TOÀN VẸN THAM CHIẾU (FOREIGN KEY): Giá trị ${fk.column} = '${fkVal}' không tồn tại ở khóa chính ${parentTable.name}.${fk.refColumn}. Hệ thống từ chối thêm bản ghi!`
              );
            }
          }
        }

        table.rows.push(row);
        insertedRows.push(row);
      }

      return {
        type: 'INSERT',
        table: table.name,
        affectedRows: insertedRows.length,
        message: `Đã thêm thành công ${insertedRows.length} bản ghi vào bảng "${table.name}" (hiện có ${table.rows.length} dòng).`
      };
    }

    execDelete(stmt) {
      const m = stmt.match(/^DELETE\s+FROM\s+([A-Za-z0-9_`\["\]]+)(?:\s+WHERE\s+([\s\S]+))?$/i);
      if (!m) {
        throw new Error('Sai cú pháp DELETE. Mẫu chuẩn: DELETE FROM TenBang WHERE DieuKien;');
      }

      const rawTable = unquoteIdent(m[1]);
      const tableKey = findTableKey(this.tables, rawTable);
      if (!tableKey) {
        throw new Error(`Không tìm thấy bảng "${rawTable}" để xóa dữ liệu.`);
      }
      const table = this.tables[tableKey];
      const whereClause = m[2] ? m[2].trim() : null;

      const toDelete = [];
      const toKeep = [];
      for (const row of table.rows) {
        if (evalWhere(row, table, whereClause)) {
          toDelete.push(row);
        } else {
          toKeep.push(row);
        }
      }

      // Check FK references from child tables before deleting
      for (const childName of Object.keys(this.tables)) {
        const child = this.tables[childName];
        for (const fk of child.foreignKeys) {
          if (fk.refTable.toLowerCase() === table.name.toLowerCase()) {
            for (const delRow of toDelete) {
              const referenced = child.rows.some((cr) => valuesEqual(cr[fk.column], delRow[fk.refColumn]));
              if (referenced) {
                throw new Error(
                  `Lỗi TOÀN VẸN THAM CHIẾU: Không thể xóa bản ghi có ${fk.refColumn} = '${delRow[fk.refColumn]}' ở bảng "${table.name}" vì đang được tham chiếu bởi bảng "${child.name}" (${fk.column}).`
                );
              }
            }
          }
        }
      }

      table.rows = toKeep;
      return {
        type: 'DELETE',
        table: table.name,
        affectedRows: toDelete.length,
        message:
          toDelete.length > 0
            ? `Đã xóa ${toDelete.length} bản ghi khỏi bảng "${table.name}" (còn lại ${table.rows.length} dòng).`
            : `Không có bản ghi nào thỏa điều kiện trong bảng "${table.name}" (0 dòng bị xóa).`
      };
    }

    execUpdate(stmt) {
      const m = stmt.match(/^UPDATE\s+([A-Za-z0-9_`\["\]]+)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i);
      if (!m) {
        throw new Error('Sai cú pháp UPDATE. Mẫu chuẩn: UPDATE TenBang SET Cot = GiaTri WHERE DieuKien;');
      }
      const rawTable = unquoteIdent(m[1]);
      const tableKey = findTableKey(this.tables, rawTable);
      if (!tableKey) throw new Error(`Không tìm thấy bảng "${rawTable}".`);
      const table = this.tables[tableKey];
      const assignments = splitTopLevelCommas(m[2]).map((a) => {
        const idx = a.indexOf('=');
        if (idx === -1) throw new Error(`Phép gán không hợp lệ trong SET: "${a}".`);
        const colName = unquoteIdent(a.slice(0, idx));
        const col = findCol(table, colName);
        if (!col) throw new Error(`Không tìm thấy cột "${colName}" trong bảng "${table.name}".`);
        return { col, val: parseLiteral(a.slice(idx + 1)) };
      });
      const whereClause = m[3] ? m[3].trim() : null;

      let count = 0;
      for (const row of table.rows) {
        if (evalWhere(row, table, whereClause)) {
          for (const { col, val } of assignments) {
            if (col.notNull && val === null) {
              throw new Error(`Lỗi NOT NULL: Không thể gán NULL cho cột "${col.name}".`);
            }
            row[col.name] = val;
          }
          count++;
        }
      }
      return {
        type: 'UPDATE',
        table: table.name,
        affectedRows: count,
        message: `Đã cập nhật ${count} bản ghi trong bảng "${table.name}".`
      };
    }

    execSelect(stmt) {
      const m = stmt.match(
        /^SELECT\s+([\s\S]+?)\s+FROM\s+([A-Za-z0-9_`\["\]]+)(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([A-Za-z0-9_`\["\]]+)(?:\s+(ASC|DESC))?)?$/i
      );
      if (!m) {
        throw new Error('Sai cú pháp SELECT. Mẫu chuẩn: SELECT * FROM TenBang WHERE DieuKien;');
      }

      const rawCols = m[1].trim();
      const rawTable = unquoteIdent(m[2]);
      const whereClause = m[3] ? m[3].trim() : null;
      const orderColRaw = m[4] ? unquoteIdent(m[4]) : null;
      const orderDir = (m[5] || 'ASC').toUpperCase();

      const tableKey = findTableKey(this.tables, rawTable);
      if (!tableKey) throw new Error(`Không tìm thấy bảng "${rawTable}".`);
      const table = this.tables[tableKey];

      let selectedCols;
      if (rawCols === '*') {
        selectedCols = table.columns.map((c) => c.name);
      } else {
        selectedCols = rawCols.split(',').map((c) => {
          const cn = unquoteIdent(c);
          const col = findCol(table, cn);
          if (!col) throw new Error(`Không tìm thấy cột "${cn}" trong bảng "${table.name}".`);
          return col.name;
        });
      }

      let rows = table.rows.filter((r) => evalWhere(r, table, whereClause));
      if (orderColRaw) {
        const oCol = findCol(table, orderColRaw);
        if (!oCol) throw new Error(`Không tìm thấy cột sắp xếp "${orderColRaw}".`);
        rows = [...rows].sort((a, b) => {
          const va = a[oCol.name];
          const vb = b[oCol.name];
          if (va === vb) return 0;
          const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
          return orderDir === 'DESC' ? -cmp : cmp;
        });
      }

      const projected = rows.map((r) => {
        const obj = {};
        selectedCols.forEach((c) => {
          obj[c] = r[c];
        });
        return obj;
      });

      return {
        type: 'SELECT',
        table: table.name,
        columns: selectedCols,
        rows: projected,
        message: `Truy vấn trả về ${projected.length} dòng từ bảng "${table.name}".`
      };
    }

    execDropTable(stmt) {
      const m = stmt.match(/^DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([A-Za-z0-9_`\["\]]+)$/i);
      if (!m) throw new Error('Sai cú pháp DROP TABLE. Mẫu chuẩn: DROP TABLE TenBang;');
      const rawTable = unquoteIdent(m[1]);
      const tableKey = findTableKey(this.tables, rawTable);
      if (!tableKey) {
        if (/IF\s+EXISTS/i.test(stmt)) {
          return { type: 'DROP_TABLE', message: `Bảng "${rawTable}" chưa tồn tại (bỏ qua).` };
        }
        throw new Error(`Không tìm thấy bảng "${rawTable}" để xóa.`);
      }
      delete this.tables[tableKey];
      return { type: 'DROP_TABLE', table: tableKey, message: `Đã xóa bảng "${tableKey}".` };
    }
  }

  global.MiniSQL = MiniSQL;
})(typeof window !== 'undefined' ? window : globalThis);
