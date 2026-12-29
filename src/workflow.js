import { parseDocument } from 'yaml';

const LIST_FILTERS = [
  'branches', 'branches-ignore', 'tags', 'tags-ignore', 'paths', 'paths-ignore', 'types',
];

const toList = (value) => (value == null ? undefined : [value].flat().map(String));

/**
 * Read the triggers of a workflow file.
 * @returns {{ name: string | null, events: Record<string, object> }}
 */
export function parseWorkflow(text) {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error(`invalid YAML: ${doc.errors[0].message.split('\n')[0]}`);

  const data = doc.toJS();
  const on = data?.on;
  if (on == null) throw new Error('no "on" key found');

  const events = {};
  if (typeof on === 'string' || Array.isArray(on)) {
    for (const event of [on].flat()) events[event] = {};
  } else {
    for (const [event, config] of Object.entries(on)) {
      events[event] = {};
      for (const key of LIST_FILTERS) {
        const list = toList(config?.[key]);
        if (list) events[event][key] = list;
      }
    }
  }
  return { name: data.name ?? null, events };
}
