import assert from 'node:assert/strict';
import test from 'node:test';
import { searchRecords } from '../../assets/js/search.js';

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

test('results show the matching sentence or the matching tag', () => {
  const { matches, words } = searchRecords(records, 'network');
  assert.equal(matches[2].description, '네트워크 연결을 확인합니다.');
  assert.ok(words.includes('네트워크'));
  assert.equal(searchRecords(records, '백업').matches[0].description, '#backup');
});
