import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCalendar, snapshot, altText, draw, updateAlt } from './activity.mjs';

test('Read by date, including zero days, and reject partial responses',()=>{
  const html='<h2 id="js-contribution-activity-description">1,001 contributions</h2>'+
    '<td data-date="2026-01-03"></td><tool-tip>1,000 contributions on January 3rd.</tool-tip>'+
    '<td data-date="2026-01-01"></td><tool-tip>1 contribution on January 1st.</tool-tip>'+
    '<td data-date="2026-01-02"></td><tool-tip>No contributions on January 2nd.</tool-tip>';
  const read=text=>parseCalendar(text,'2026-01-01','2026-01-03');
  assert.deepEqual(read(html),[1,0,1000]);
  assert.throws(()=>read(''));
  assert.throws(()=>read(html.replace('1,001','1,021')));
  assert.throws(()=>read(html.replace('01-02','01-04')));
});

test('Streak crosses New Year but totals reset and the first week renders',()=>{
  const stats=snapshot('2026-01-01',from=>from.startsWith('2025')?[0,1,2]:[3],2025);
  assert.equal(stats.streak.len,3);
  assert.deepEqual(stats.weekly,[3]);
  assert.match(altText(stats,true),/3 вклада.*3 дня/);
  for(const weekly of [[3],[0],[0,0]]) {
    const svg=draw({...stats,weekly},true,false,true);
    assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
  }
  const later=snapshot('2026-01-09',()=>[3,4,0,1,1,1,0,0,1],2026);
  assert.deepEqual(later.weekly,[7,4]);
  assert.equal(later.streak.len,3);
});

test('Edit only the activity description and remain idempotent',()=>{
  const md='Keep this.\n<img src="assets/ru-activity.svg" alt="previous" width="100%">\nAnd this.';
  const changed=updateAlt(md,'ru','новое');
  assert.equal(changed,md.replace('previous','новое'));
  assert.equal(changed,updateAlt(changed,'ru','новое'));
  assert.throws(()=>updateAlt(md,'en','other'));
  assert.throws(()=>updateAlt(md+md,'ru','other'));
});
