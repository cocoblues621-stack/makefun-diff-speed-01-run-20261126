const FORMAT = 'makefun-diff/1';
const KEEP = '=';
const DELETE = '-';
const INSERT = '+';
const CONTEXT = 3;

function tokenize(text) {
  const parts = text.split('\n');
  const last = parts.length - 1;
  const lines = new Array(last + (parts[last] === '' ? 0 : 1));
  for (let i = 0; i < last; i++) lines[i] = `${parts[i]}\n`;
  if (parts[last] !== '') lines[last] = parts[last];
  return lines;
}

function internLines(oldLines, newLines) {
  const ids = new Map();
  let next = 0;
  const intern = (lines) => {
    const out = new Int32Array(lines.length);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let id = ids.get(line);
      if (id === undefined) {
        id = next++;
        ids.set(line, id);
      }
      out[i] = id;
    }
    return out;
  };
  return [intern(oldLines), intern(newLines)];
}

function appendRun(runs, kind, count) {
  if (count <= 0) return;
  const last = runs[runs.length - 1];
  if (last && last.kind === kind) last.count += count;
  else runs.push({ kind, count });
}

function myersRuns(oldIds, oldStart, oldEnd, newIds, newStart, newEnd) {
  const n = oldEnd - oldStart;
  const m = newEnd - newStart;
  let x = 0;
  while (x < n && x < m && oldIds[oldStart + x] === newIds[newStart + x]) x++;

  // Frontier entries store x + 1; zero means unreachable, so typed-array zero-fill is sufficient.
  const trace = [Uint32Array.of(x + 1)];
  let distance = 0;
  if (x !== n || x !== m) {
    const max = n + m;
    let found = false;
    for (let d = 1; d <= max; d++) {
      const prev = trace[d - 1];
      const row = new Uint32Array(d + 1);
      for (let k = -d, i = 0; k <= d; k += 2, i++) {
        const delCode = k > -d ? prev[(k + d - 2) >> 1] : 0;
        const addCode = k < d ? prev[(k + d) >> 1] : 0;
        const canDelete = delCode !== 0 && delCode <= n;
        const canInsert = addCode !== 0 && addCode - 1 - (k + 1) < m;
        if (!canDelete && !canInsert) continue;

        // Deletion wins when it reaches at least as far into the old text as insertion.
        x = canDelete && (!canInsert || delCode >= addCode - 1) ? delCode : addCode - 1;
        let y = x - k;
        while (x < n && y < m && oldIds[oldStart + x] === newIds[newStart + y]) {
          x++;
          y++;
        }
        row[i] = x + 1;
        if (x === n && y === m) {
          trace.push(row);
          distance = d;
          found = true;
          break;
        }
      }
      if (found) break;
      trace.push(row);
      distance = d;
    }
    if (!found) throw new Error('makefun-diff: the search ended without reaching both ends');
  }

  const reverse = [];
  x = n;
  let y = m;
  for (let d = distance; d > 0; d--) {
    const k = x - y;
    const prev = trace[d - 1];
    const delCode = k > -d ? prev[(k + d - 2) >> 1] : 0;
    const addCode = k < d ? prev[(k + d) >> 1] : 0;
    const canDelete = delCode !== 0 && delCode <= n;
    const canInsert = addCode !== 0 && addCode - 1 - (k + 1) < m;
    const takeDelete = canDelete && (!canInsert || delCode >= addCode - 1);

    if (takeDelete) {
      const afterX = delCode;
      const afterY = afterX - k;
      appendRun(reverse, KEEP, x - afterX);
      appendRun(reverse, DELETE, 1);
      x = delCode - 1;
      y = x - (k - 1);
      if (afterY !== x + 1 - k) throw new Error('makefun-diff: invalid deletion trace');
    } else {
      const afterX = addCode - 1;
      const afterY = afterX - k;
      appendRun(reverse, KEEP, x - afterX);
      appendRun(reverse, INSERT, 1);
      x = afterX;
      y = x - (k + 1);
      if (afterY !== x - k) throw new Error('makefun-diff: invalid insertion trace');
    }
  }
  appendRun(reverse, KEEP, x);
  reverse.reverse();
  return reverse;
}

function written(op, line) {
  return line.endsWith('\n') ? `${op}${line}` : `${op}${line}\n%\n`;
}

export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }

  const oldLines = tokenize(input.old);
  const newLines = tokenize(input.new);
  const n = oldLines.length;
  const m = newLines.length;
  const [oldIds, newIds] = internLines(oldLines, newLines);

  let prefix = 0;
  while (prefix < n && prefix < m && oldIds[prefix] === newIds[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && oldIds[n - 1 - suffix] === newIds[m - 1 - suffix]) suffix++;

  const runs = [];
  appendRun(runs, KEEP, prefix);
  for (const r of myersRuns(oldIds, prefix, n - suffix, newIds, prefix, m - suffix)) appendRun(runs, r.kind, r.count);
  appendRun(runs, KEEP, suffix);

  const changes = [];
  let oldPos = 0;
  let newPos = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      oldPos += r.count;
      newPos += r.count;
      continue;
    }
    let c = changes[changes.length - 1];
    if (!c || c.o + c.dels !== oldPos || c.p + c.ins !== newPos) {
      c = { o: oldPos, p: newPos, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      oldPos += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      newPos += r.count;
      inserted += r.count;
    }
  }

  const hunks = [];
  for (const c of changes) {
    const h = hunks[hunks.length - 1];
    const prev = h && h[h.length - 1];
    if (prev && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written(KEEP, oldLines[at]));
      for (let i = 0; i < c.dels; i++) out.push(written(DELETE, oldLines[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written(INSERT, newLines[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written(KEEP, oldLines[at]));
  }
  return out.join('');
}
