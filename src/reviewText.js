const header = "【帧藏·观影札记】";
const legacy = "【帧藏·重看】";
const end = "【/帧藏】";
const markers = [header, legacy, end];
const typed =
  /^(\d{4}-\d{2}-\d{2})｜(初看|重看)(?:｜(一句话|声音|颜色|一件东西)：([^\r\n]+))?$/;
const simple = /^(\d{4}\.\d{2}\.\d{2}) (初看|重看)(?: · ([^\r\n]+))?$/;
const looksLikeEntry = /^\d{4}\.\d{2}\.\d{2} (?:初看|重看)(?:$| ·)/;

function readLine(line, marked = false) {
  const match = (marked ? typed : simple).exec(line);
  if (!match || markers.some((token) => line.includes(token))) return;
  const date = match[1].replaceAll(".", "-");
  const time = Date.parse(date);
  const note = match[marked ? 4 : 3];
  if (
    date < "1888-01-01" ||
    !Number.isFinite(time) ||
    !new Date(time).toISOString().startsWith(date) ||
    (note !== undefined && !note.trim())
  )
    return;
  return {
    date,
    kind: match[2],
    ...(note && { note }),
    ...(marked && match[3] && { type: match[3] }),
  };
}

const identity = ({ date, kind }) => date.replaceAll("-", ".") + " " + kind;
const format = (row) => identity(row) + (row.note ? " · " + row.note : "");

// New reviews have one contiguous group of complete journal lines. Anything
// before or after that group is the user's own prose, kept byte for byte.
function splitReview(text) {
  let before, after, lines;
  const marked = markers.some((token) => text.includes(token));
  const old = text.includes(legacy);
  if (marked) {
    const startToken = old ? legacy : header;
    const start = text.indexOf(startToken);
    const finish = text.indexOf(end);
    if (
      start < 0 ||
      finish <= start ||
      start !== text.lastIndexOf(startToken) ||
      finish !== text.lastIndexOf(end) ||
      (old && text.includes(header))
    )
      return;
    const block = text.slice(start + startToken.length, finish);
    if (!block.startsWith("\n") || !block.endsWith("\n")) return;
    before = text.slice(0, start);
    after = text.slice(finish + end.length);
    // Inline or mixed blocks cannot be safely converted to unmarked lines.
    if (
      (before && !before.endsWith("\n")) ||
      (after && !after.startsWith("\n")) ||
      [...before.split("\n"), ...after.split("\n")].some((s) =>
        looksLikeEntry.test(s),
      )
    )
      return;
    lines = block.slice(1, -1).split("\n");
  } else {
    const all = text.split("\n");
    const start = all.findIndex((line) => looksLikeEntry.test(line));
    if (start < 0)
      return {
        before: text ? text + "\n\n" : "",
        after: "",
        rows: [],
        lines: [],
      };
    const last = all.findLastIndex((line) => looksLikeEntry.test(line));
    lines = all.slice(start, last + 1);
    before = start ? all.slice(0, start).join("\n") + "\n" : "";
    after = last < all.length - 1 ? "\n" + all.slice(last + 1).join("\n") : "";
  }
  const rows = lines.map((line) =>
    readLine(
      old ? line.slice(0, 10) + "｜重看" + line.slice(10) : line,
      marked,
    ),
  );
  if (!rows.every(Boolean)) return;
  const first = rows.filter((r) => r.kind === "初看");
  if (
    first.length > 1 ||
    (first.length && rows.some((r) => r.date < first[0].date))
  )
    return;
  return {
    before,
    after,
    rows,
    lines,
    marked,
    old,
    size: text.length - before.length - after.length,
  };
}

export function parseJournal(comment) {
  const block = splitReview(comment.replace(/\r\n?/g, "\n"));
  if (!block || block.size > 350) return null;
  if (!block.rows.length) return;
  const result = { rewatches: [] };
  for (const { kind, ...entry } of block.rows) {
    if (kind === "初看") result.firstNote = entry;
    else result.rewatches.push(entry);
  }
  return result;
}

// Only the journal may change. Editing a note must not remove a viewing,
// move its date, change its role or erase an existing note in date-only mode.
export function validReviewUpdate(previous, next) {
  if (
    typeof previous !== "string" ||
    typeof next !== "string" ||
    next.length > 350
  )
    return false;
  const prior = splitReview(previous);
  const updated = splitReview(next);
  if (
    !prior ||
    !updated ||
    prior.before !== updated.before ||
    prior.after !== updated.after ||
    !updated.rows.length ||
    (prior.rows.length && !prior.old && updated.old)
  )
    return false;
  const remaining = [...updated.rows];
  // Pair full notes before dates, preserving multiplicity on same-day rewatches.
  for (const row of [...prior.rows].sort(
    (a, b) => Number(!!b.note) - Number(!!a.note),
  )) {
    const i = remaining.findIndex(
      (value) => identity(row) === identity(value) && (!row.note || value.note),
    );
    if (i < 0) return false;
    remaining.splice(i, 1);
  }
  return true;
}

export function journalRows(entries) {
  const dated = entries.filter((e) => e.date);
  const first = entries.some((e) => e.undatedFirst) ? null : dated.at(-1);
  return dated.map((entry) => ({
    key: entry.key,
    date: entry.date,
    note: entry.note,
    kind: entry === first ? "初看" : "重看",
  }));
}

export function reviewPlan(comment, rows) {
  const block = splitReview(comment);
  if (!block)
    return {
      error:
        "豆瓣短评中的札记格式异常或分散在多处。请先到豆瓣核对，原文未改动。",
    };
  const available = new Set(block.rows.keys());
  const oldFirst = block.rows.find((row) => row.kind === "初看");
  const choices = rows.map(({ key, date, kind = "重看", note }) => {
    const row = {
      key,
      date,
      kind,
      note: note?.trim().replace(/[\n\r]+/g, " "),
    };
    const line = format(row);
    const exact = block.rows.findIndex(
      (old, i) => available.has(i) && format(old) === line,
    );
    if (exact >= 0) available.delete(exact);
    return { ...row, line, existing: exact >= 0, invalid: !readLine(line) };
  });
  // Match exact notes first. Multiple unmatched viewings on one day have
  // no stable identifier in the short review; don't guess which to change.
  for (const row of choices) {
    if (row.existing || row.invalid) continue;
    const prior = [...available].filter(
      (i) => identity(block.rows[i]) === identity(row),
    );
    if (
      (oldFirst &&
        (row.kind === "初看"
          ? row.date !== oldFirst.date
          : row.date < oldFirst.date)) ||
      (row.kind === "初看" && block.rows.some((old) => old.date < row.date))
    ) {
      row.conflict = true;
    } else if (prior.length) {
      const same = choices.filter(
        (r) => !r.existing && identity(r) === identity(row),
      );
      if (prior.length !== 1 || same.length !== 1) row.conflict = true;
      else {
        row.replace = prior[0];
        row.original = block.lines[row.replace];
        row.dateOnly = !block.rows[row.replace].note;
        if (!row.note) row.keepNote = true;
      }
    }
  }
  return { ...block, choices };
}

export function reviewPreview(plan, chosen, datesOnly) {
  const rows = [...plan.rows];
  let changed = false;
  for (const row of plan.choices) {
    if (
      !chosen.has(row.key) ||
      row.existing ||
      row.conflict ||
      row.invalid ||
      row.keepNote
    )
      continue;
    if (row.replace !== undefined) {
      if (datesOnly) continue;
      rows[row.replace] = row;
    } else rows.push(datesOnly ? { date: row.date, kind: row.kind } : row);
    changed = true;
  }
  if (!changed) return null;
  rows.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      Number(a.kind === "初看") - Number(b.kind === "初看"),
  );
  return plan.before + rows.map(format).join("\n") + plan.after;
}
