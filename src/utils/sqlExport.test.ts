import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCreateTableSql, parseTypedInput, rowsToCsv } from './sqlExport.ts';

test('buildCreateTableSql generates valid single and composite primary keys', () => {
  const ddl = buildCreateTableSql('heroes', [
    { name: 'id', colType: 'INTEGER', notNull: true, primaryKey: true, autoIncrement: true, unique: false, defaultValue: '' },
    { name: 'name', colType: 'TEXT', notNull: true, primaryKey: false, autoIncrement: false, unique: true, defaultValue: 'Unnamed' },
    { name: 'hp', colType: 'INTEGER', notNull: false, primaryKey: false, autoIncrement: false, unique: false, defaultValue: '100' },
  ]);
  assert.match(ddl, /CREATE TABLE "heroes"/);
  assert.match(ddl, /"id" INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL/);
  assert.match(ddl, /"name" TEXT NOT NULL UNIQUE DEFAULT 'Unnamed'/);
  assert.match(ddl, /"hp" INTEGER DEFAULT 100/);

  const comp = buildCreateTableSql('edges', [
    { name: 'src', colType: 'INTEGER', notNull: true, primaryKey: true, autoIncrement: false, unique: false, defaultValue: '' },
    { name: 'dst', colType: 'INTEGER', notNull: true, primaryKey: true, autoIncrement: false, unique: false, defaultValue: '' },
  ]);
  assert.match(comp, /PRIMARY KEY \("src", "dst"\)/);
});

test('rowsToCsv escapes quotes, commas, newlines, and nulls cleanly', () => {
  const csv = rowsToCsv(['id', 'note'], [
    [1, 'Hello, "world"'],
    [2, null],
    [3, 'line1\nline2'],
  ]);
  assert.equal(csv, 'id,note\r\n1,"Hello, ""world"""\r\n2,\r\n3,"line1\nline2"');
});

test('parseTypedInput coerces numbers and booleans based on column affinity', () => {
  assert.equal(parseTypedInput('42', 'INTEGER'), 42);
  assert.equal(parseTypedInput('3.14', 'REAL'), 3.14);
  assert.equal(parseTypedInput('true', 'BOOLEAN'), 1);
  assert.equal(parseTypedInput('hello', 'TEXT'), 'hello');
});
