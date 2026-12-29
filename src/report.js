const MARKS = { run: ['✓', 'RUN    ', 32], skip: ['–', 'SKIP   ', 33], invalid: ['✗', 'INVALID', 31] };
const MAX_FILES = 5;

export function formatReport({ context, results }, { color = false } = {}) {
  const paint = (code, text) => (color ? `\u001b[${code}m${text}\u001b[0m` : text);
  const target = context.tag ? `tag ${context.tag}`
    : context.event === 'push' ? `branch ${context.branch}` : `into ${context.branch}`;
  const count = context.files.length;
  const lines = [`${context.event} ${target}, ${count} changed ${count === 1 ? 'file' : 'files'}`, ''];

  for (const result of results) {
    const [mark, label, code] = MARKS[result.status];
    lines.push(`${paint(code, `${mark} ${label}`)} ${result.file}`, `          ${result.reason}`);
    if (result.status === 'skip' && result.files?.length) {
      for (const { file, pattern } of result.files.slice(0, MAX_FILES)) {
        lines.push(paint(2, `            ${file}: ${pattern ? `matched by "${pattern}"` : 'no pattern matched'}`));
      }
      const hidden = result.files.length - MAX_FILES;
      if (hidden > 0) lines.push(paint(2, `            and ${hidden} more`));
    }
    for (const hint of result.hints ?? []) lines.push(`          hint: ${hint}`);
  }

  const total = (status) => results.filter((result) => result.status === status).length;
  const bad = total('invalid');
  lines.push('', `${total('run')} will run, ${total('skip')} will not${bad ? `, ${bad} invalid` : ''}`);
  return lines.join('\n');
}
