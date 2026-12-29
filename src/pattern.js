// GitHub Actions filter patterns. These are not ordinary globs: `?` and `+`
// are quantifiers that apply to the preceding character.

export class PatternError extends Error {}

const escape = (char) => char.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

/** Compile one pattern (without a leading `!`) to an anchored RegExp. */
export function compilePattern(pattern) {
  let source = '';
  let atom = null; // the last thing a quantifier could apply to
  const flush = () => {
    if (atom) source += atom.source;
    atom = null;
  };

  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];

    if (char === '*') {
      flush();
      let end = i;
      while (pattern[end + 1] === '*') end++;
      const atSegmentStart = i === 0 || pattern[i - 1] === '/';
      if (end === i) {
        atom = { source: '[^/]*', wildcard: true };
      } else if (atSegmentStart && pattern[end + 1] === '/') {
        source += '(?:.*/)?'; // `**/x` also matches `x` with no directory
        end++;
      } else {
        atom = { source: '.*', wildcard: true };
      }
      i = end;
    } else if (char === '?' || char === '+') {
      if (!atom || atom.quantified) {
        throw new PatternError(`"${char}" at position ${i + 1} in "${pattern}" has no preceding character to repeat`);
      }
      // Repeating a wildcard changes nothing, and nesting quantifiers is slow.
      if (!atom.wildcard) atom.source += char;
      atom.quantified = true;
    } else if (char === '[') {
      flush();
      const close = pattern.indexOf(']', i + 1);
      const body = pattern.slice(i + 1, close);
      if (close === -1 || !/^(?:[a-zA-Z0-9]-[a-zA-Z0-9]|[^\\^\]-])+$/.test(body)) {
        throw new PatternError(`invalid character set at position ${i + 1} in "${pattern}"`);
      }
      atom = { source: `[${body.replaceAll('[', '\\[')}]` };
      try {
        new RegExp(atom.source);
      } catch {
        throw new PatternError(`invalid character range "[${body}]" in "${pattern}"`);
      }
      i = close;
    } else {
      flush();
      const literal = char === '\\' && i + 1 < pattern.length ? pattern[++i] : char;
      atom = { source: escape(literal) };
    }
  }
  flush();
  return new RegExp(`^${source}$`, 's');
}

/** Parse a list of patterns, separating the `!` marker from the pattern body. */
export function compilePatterns(patterns) {
  return patterns.map((raw) => {
    const negated = raw.startsWith('!');
    return { raw, negated, regex: compilePattern(negated ? raw.slice(1) : raw) };
  });
}

/**
 * Evaluate patterns in order; the last one to match wins, so a later positive
 * pattern can re-include something an earlier `!` pattern excluded.
 * @returns {{ included: boolean, pattern: string | null }}
 */
export function matchPatterns(patterns, value) {
  let included = false;
  let pattern = null;
  for (const { raw, negated, regex } of compilePatterns(patterns)) {
    if (negated && !included) continue;
    if (regex.test(value)) {
      included = !negated;
      pattern = raw;
    }
  }
  return { included, pattern };
}
