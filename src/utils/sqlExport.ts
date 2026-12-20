export interface SqlColumnDraft {
  name: string;
  colType: string;
  notNull: boolean;
  primaryKey: boolean;
  autoIncrement: boolean;
  unique: boolean;
  defaultValue: string;
}

export function quoteSqlIdent(name: string): string {
  return `"${name.trim().replace(/"/g, '""')}"`;
}

export function formatSqlDefaultPreview(raw: string, colType: string): string {
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  if (['NULL', 'CURRENT_TIMESTAMP', 'CURRENT_DATE', 'CURRENT_TIME', 'TRUE', 'FALSE'].includes(upper)) {
    return upper;
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed;
  }
  const ty = colType.toUpperCase();
  if ((ty.includes('INT') || ty.includes('REAL') || ty.includes('NUM') || ty.includes('BOOL')) && !Number.isNaN(Number(trimmed))) {
    return trimmed;
  }
  return `'${trimmed.replace(/'/g, "''")}'`;
}

export function buildCreateTableSql(tableName: string, columns: SqlColumnDraft[]): string {
  const validCols = columns.filter((c) => c.name.trim().length > 0);
  const tName = tableName.trim() || 'new_table';
  if (validCols.length === 0) {
    return `CREATE TABLE ${quoteSqlIdent(tName)} ();`;
  }
  const pkCols = validCols.filter((c) => c.primaryKey);
  const compositePk = pkCols.length > 1;
  const defs = validCols.map((c) => {
    const ty = (c.colType.trim() || 'TEXT').toUpperCase();
    let line = `  ${quoteSqlIdent(c.name)} ${ty}`;
    if (!compositePk && c.primaryKey) {
      line += ' PRIMARY KEY';
      if (c.autoIncrement && ty.includes('INT')) line += ' AUTOINCREMENT';
    }
    if (c.notNull) line += ' NOT NULL';
    if (c.unique && !(!compositePk && c.primaryKey)) line += ' UNIQUE';
    if (c.defaultValue.trim()) {
      line += ` DEFAULT ${formatSqlDefaultPreview(c.defaultValue, ty)}`;
    }
    return line;
  });
  if (compositePk) {
    defs.push(`  PRIMARY KEY (${pkCols.map((c) => quoteSqlIdent(c.name)).join(', ')})`);
  }
  return `CREATE TABLE ${quoteSqlIdent(tName)} (\n${defs.join(',\n')}\n);`;
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(columns: string[], rows: unknown[][]): string {
  const lines = [columns.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

export function parseTypedInput(raw: string, colType: string): unknown {
  const ty = (colType || '').toUpperCase();
  if (ty.includes('INT')) {
    const n = Number(raw.trim());
    if (raw.trim() !== '' && Number.isInteger(n)) return n;
  }
  if (ty.includes('REAL') || ty.includes('FLOA') || ty.includes('DOUB') || ty.includes('NUM')) {
    const n = Number(raw.trim());
    if (raw.trim() !== '' && Number.isFinite(n)) return n;
  }
  if (ty.includes('BOOL')) {
    const lo = raw.trim().toLowerCase();
    if (lo === 'true' || lo === '1') return 1;
    if (lo === 'false' || lo === '0') return 0;
  }
  return raw;
}
