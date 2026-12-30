import assert from 'node:assert/strict';
import test from 'node:test';
import { normalise, searchRecords, validRecords } from '../../assets/js/search.js';

const records = [
  { title: '메모', content: '첫 문장. 네트워크 연결을 확인합니다. 다음 문장.', tags: ['backup'] },
  { title: '네트워크 점검', summary: '권한과 보안 확인' },
  { title: 'Network', content: '테스트', tags: ['security'] },
];
const titles = query => searchRecords(records, query).matches.map(hit => hit.record.title);

test('aliases work both ways and prefer matches in titles', () => {
  assert.deepEqual(titles(' ＮＥＴＷＯＲＫ '), ['네트워크 점검', 'Network', '메모']);
  assert.deepEqual(titles('NETWORK'), titles('네트워크'));
  assert.deepEqual(titles('SECURITY'), titles('보안'));
});

test('query terms match across fields, with AND between groups', () => {
  assert.deepEqual(titles('Network 보안'), ['네트워크 점검', 'Network']);
  assert.deepEqual(titles('backup 네트워크'), ['메모']);
  assert.deepEqual(titles('network 알수없음'), []);
  assert.deepEqual(titles('  '), []);
});

test('technical terms find the same work in Korean and English', () => {
  const work = [
    { title: '작업 배포', tags: ['python'] },
    { title: '파일 복구', content: 'Python 테스트' },
    { title: '모바일 입자', tags: ['webgl'] },
  ];
  const hits = query => searchRecords(work, query).matches.map(hit => hit.record.title);
  for (const query of ['ci-cd', 'ＣＩ／ＣＤ', 'Deploy', 'deployment', '배포 파이썬']) {
    assert.deepEqual(hits(query), ['작업 배포']);
  }
  assert.deepEqual(hits('restore test'), ['파일 복구']);
  assert.deepEqual(hits('복원 시험'), hits('restore test'));
  assert.deepEqual(hits('파티클'), ['모바일 입자']);
  assert.deepEqual(hits('PARTICLES'), hits('파티클'));
});

test('results show the matching sentence or the matching tag', () => {
  const { matches, words } = searchRecords(records, 'network');
  assert.equal(matches[2].description, '네트워크 연결을 확인합니다.');
  assert.ok(words.includes('네트워크'));
  assert.equal(searchRecords(records, '백업').matches[0].description, '#backup');
});

test('a damaged row cannot break the index or link outside this Pages site', () => {
  const index = 'https://example.org/homelab-notes/index.json';
  const bad = [null, {}, { title: ' ', url: 'notes/' },
    ...['', '/notes/', '../about/', 'https://other.org/homelab-notes/', 'javascript:void(0)']
      .map(url => ({ title: 'bad', url }))];
  assert.equal(validRecords({}, index), null);
  assert.equal(validRecords(bad, index), null);
  assert.deepEqual(validRecords([], index), []);
  const useful = { title: 'ㄱ', url: 'notes/test/', tags: [0, '한글'], content: {} };
  assert.deepEqual(validRecords([...bad, useful], index), [{
    title: 'ㄱ', url: 'https://example.org/homelab-notes/notes/test/', section: '',
    summary: '', content: '', tags: ['한글'],
  }]);
});

test('matching folds keyboard variants and keeps meaningful joiners', () => {
  const title = 'یک می\u200cشود 👩🏽‍💻 １２３ 備份';
  const { matches } = searchRecords([{ title }], 'يك می\u200cشود 👩🏽‍💻 123 備');
  assert.equal(matches[0].record.title, title);
  assert.notEqual(normalise('می\u200cشود'), normalise('میشود'));
  assert.equal(normalise('İ'), 'i');
});

test('preview boundaries preserve both halves of a Unicode character', () => {
  const content = '😀'.repeat(23) + 'x' + '찾기!' + '😀'.repeat(50);
  const { matches } = searchRecords([{ title: '기록', content }], '찾기');
  assert.match(matches[0].description, /찾기/);
  assert.doesNotMatch(matches[0].description, /[\uD800-\uDFFF]/u);
});

test('large indexes keep all matching records in stable order', () => {
  const many = Array.from({ length: 1007 }, (_, id) => ({ title: '항목 ' + id, tags: ['backup'] }));
  const { matches } = searchRecords(many, '항목 백업');
  assert.equal(matches.length, many.length);
  assert.equal(matches.at(-1).record, many.at(-1));
});
