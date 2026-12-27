// A typed term can match either spelling. Separate terms must all match.
const aliases = [
  ['network', '네트워크'], ['security', '보안'], ['homelab', '홈랩'],
  ['virtualization', '가상화'], ['backup', '백업'], ['restore', '복원', '복구'],
  ['hugo', '휴고'], ['velog', '벨로그'], ['github', '깃허브'], ['git', '깃'],
];

export const normalise = value => String(value || '').normalize('NFKC').toLowerCase();

function excerpt(content, terms) {
  // Keep headings, separate paragraphs and the preceding sentence out of the preview.
  for (const block of content.normalize('NFKC').split(/\n+/)) {
    const text = block.replace(/\s+/g, ' ').trim();
    const lower = normalise(text);
    const hits = terms.map(word => lower.indexOf(word)).filter(index => index >= 0);
    if (!hits.length) continue;
    const index = Math.min(...hits);
    const before = text.slice(0, index);
    const sentence = Math.max(before.lastIndexOf('. '), before.lastIndexOf('? '), before.lastIndexOf('! '));
    let start = sentence < 0 ? 0 : sentence + 2;
    const cut = index - start > 36;
    if (cut) start = Math.max(start, before.lastIndexOf(' ', index - 24) + 1, index - 36);
    const stop = text.slice(index).search(/[.!?](?: |$)/);
    const end = index + (stop < 0 ? 56 : Math.min(56, stop + 1));
    return (cut ? '…' : '') + text.slice(start, end).trim() + (end < text.length && (stop < 0 || stop >= 56) ? '…' : '');
  }
  return '';
}

export function searchRecords(records, query) {
  const terms = normalise(query).trim().split(/\s+/).filter(Boolean);
  const groups = terms.map(term => aliases.find(group => group.includes(term)) || [term]);
  const words = [...new Set(groups.flat())];
  const matches = [];
  if (!words.length) return { matches, words };

  for (const record of records) {
    const title = normalise(record.title);
    const summary = record.summary || '';
    const tags = (record.tags || []).map(tag => '#' + tag).join(' ');
    const heading = title + ' ' + normalise(summary);
    const indexed = heading + ' ' + normalise(tags);
    const body = record.content || '';
    const haystack = indexed + ' ' + normalise(body);
    const covers = text => groups.every(group => group.some(word => text.includes(word)));
    if (!covers(haystack)) continue;

    // A body-only hit should explain why this record appeared.
    const missing = groups.filter(group => !group.some(word => heading.includes(word)));
    const description = missing.length ? excerpt(body, missing.flat()) || tags : summary;
    const rank = covers(title) ? 3 : covers(heading) ? 2 : covers(indexed) ? 1 : 0;
    matches.push({ record, description, rank });
  }
  matches.sort((a, b) => b.rank - a.rank);
  return { matches, words };
}
