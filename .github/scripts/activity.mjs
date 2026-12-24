// Only public daily counts are read. Abort before changing files on incomplete data.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ACCOUNT = 'MaximIgitov';
const FIRST_YEAR = 2023;
const DAY = 86400000;
const a = n => Math.round(n * 10) / 10;
const dateISO = ms => new Date(ms).toISOString().slice(0,10);

export function parseCalendar(html, from, to) {
  const heading = html.match(/<h2\b[^>]*id="js-contribution-activity-description"[^>]*>\s*([\d,]+)/);
  assert(heading, 'Calendar heading not found');
  const daily = new Map();
  const pattern = /data-date="(\d{4}-\d\d-\d\d)"[^>]*><\/td>\s*<tool-tip[^>]*>(No|[\d,]+) contributions? on /g;
  for (const [, day, value] of html.matchAll(pattern)) {
    if (day < from || day > to) continue;
    assert(!daily.has(day), 'Duplicate day ' + day);
    daily.set(day, value === 'No' ? 0 : Number(value.replaceAll(',','')));
  }
  const ordered = [];
  for (let ms = Date.parse(from); ms <= Date.parse(to); ms += DAY) {
    const count = daily.get(dateISO(ms));
    assert(Number.isSafeInteger(count) && count >= 0, 'Missing count on ' + dateISO(ms));
    ordered.push(count);
  }
  assert.equal(ordered.reduce((n,x) => n + x, 0), Number(heading[1].replaceAll(',','')), 'Calendar sum mismatch');
  return ordered;
}

function readYear(from, to) {
  const url = 'https://github.com/users/' + ACCOUNT + '/contributions?from=' + from + '&to=' + to;
  const html = execFileSync('curl', ['-fsSL','--retry','3','--max-time','30',
    '-H','Accept-Language: en-US',url], {encoding:'utf8', maxBuffer: 4*1024*1024});
  return parseCalendar(html,from,to);
}

export function snapshot(today, getYear=readYear, firstYear=FIRST_YEAR) {
  const year = Number(today.slice(0,4));
  const from = year + '-01-01';
  let longest = 0, run = 0, current;
  for (let y = firstYear; y <= year; y++) {
    current = getYear(y+'-01-01', y === year ? today : y+'-12-31');
    for (const n of current) {
      run = n ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
  }
  // Seven-day buckets end on the snapshot date. Only the first can be partial.
  const weekly = [];
  for(let i=current.length; i>0; i-=7) {
    weekly.unshift(current.slice(Math.max(0,i-7),i).reduce((s,x)=>s+x,0));
  }
  return {from, to:today, weekly, streak:{len:longest}};
}

function plural(n, one, few, many) {
  if (n%100 >= 11 && n%100 <= 14) return many;
  if (n%10 === 1) return one;
  return n%10 >= 2 && n%10 <= 4 ? few : many;
}
const dayUnit = (n,ru) => ru ? plural(n,'день','дня','дней') : (n===1?'day':'days');

export function altText({weekly,streak,to}, ru) {
  const end=new Date(to+'T00:00:00Z');
  const total=weekly.reduce((x,y)=>x+y,0);
  const len=streak.len;
  const month=end.toLocaleDateString('en-US',{month:'long',timeZone:'UTC'});
  const yr=end.getUTCFullYear();
  if (!ru) return total.toLocaleString('en-US')+' contributions from January 1 to '+month+' '+end.getUTCDate()+', '+yr+'. Longest streak of '+len+' '+dayUnit(len,false)+'.';
  const date=end.toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
  return 'С 1 января по '+date+' '+yr+' года — '+total.toLocaleString('en-US').replaceAll(',',' ')+' '+plural(total,'вклад','вклада','вкладов')+'. Рекордная серия — '+len+' '+dayUnit(len,true)+'.';
}

export function draw({weekly,streak,to,from}, ru, night, mobile) {
  const cutoff=new Date(to+'T00:00:00Z');
  const year=cutoff.getUTCFullYear(), day=cutoff.getUTCDate(), month=cutoff.getUTCMonth();
  const ruDate=day+' '+'янв фев мар апр май июн июл авг сен окт ноя дек'.split(' ')[month];
  const enDate='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[month]+' '+day;
  const total=weekly.reduce((x,y)=>x+y,0);

  const fg=night?'#f0f6fc':'#1f2328', secondary=night?'#a2acb7':'#59636e';
  const green=night?'#56d49a':'#11865d', border=night?'#30363d':'#d8dee4';
  const W=mobile?720:1120, H=mobile?263:140;
  const main=ru?total.toLocaleString('ru-RU'):total.toLocaleString('en-US');
  const len=streak.len;
  const unit=dayUnit(len,ru);
  const detail=ru?('Вклады по неделям, '+from+' — '+to+'. Всего '+main+'. Рекордная серия — '+len+' '+unit+' подряд.'):(main+' contributions by week, '+from+' to '+to+'. Longest streak: '+len+' days.');
  let s='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" role="img" aria-labelledby="title"><title id="title">'+detail+'</title>';
  function type(x,y,str,size,weight,tracking,color=fg,anchor='start'){
    s+='<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif" font-size="'+size+'" font-weight="'+weight+'" letter-spacing="'+tracking+'" fill="'+color+'">'+str+'</text>';
  }
  const second=mobile?384:245, top=mobile?66:65, label=mobile?108:106, size=mobile?70:57;
  type(0,top,main,size,600,mobile?-3.4:-2.6);
  type(second,top,String(len),size,600,mobile?-3.4:-2.6);
  type(second+Math.round(size*(String(len).length*.535+.20)),top,unit,mobile?41:32,450,-1.1);
  type(1,label,ru?'Вклады за '+year+' год':'Contributions in '+year,mobile?27:20,450,-.3,secondary);
  type(second+1,label,ru?'Рекордная серия':'Longest streak',mobile?27:20,450,-.3,secondary);
  const x0=mobile?2:503,x1=W-9,baseline=mobile?213:75,peak=mobile?76:65, labelY=mobile?254:106;
  const max=Math.max(1,...weekly);
  let pts=weekly.map((v,i)=>[x0+(x1-x0)*(weekly.length===1?1:i/(weekly.length-1)),baseline-peak*v/max]);
  let d='M'+a(pts[0][0])+','+a(pts[0][1]);
  for(let i=1;i<pts.length;i++){
   const [x,y]=pts[i], [lastX,lastY]=pts[i-1];
   const left=weekly[i-2],right=weekly[i+1];
   const prevTangent=left===undefined||((weekly[i-1]-left)*(weekly[i]-weekly[i-1])<=0)?0:(pts[i][1]-pts[i-2][1])/6;
   const nextTangent=right===undefined||((weekly[i+1]-weekly[i])*(weekly[i]-weekly[i-1])<=0)?0:(pts[i+1][1]-pts[i-1][1])/6;
   const clip=v=>Math.sign(v)*Math.min(Math.abs(v),Math.abs(lastY-y)*.5);
   const dx=(x-lastX)/3;
   d+='C'+[lastX+dx,lastY+clip(prevTangent),x-dx,y-clip(nextTangent),x,y].map(a).join(' ');
  }
  s+=`<path d="M${x0} ${baseline}H${x1}" stroke="${border}" fill="none"/>`;
  s+='<path d="'+d+'" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke="'+green+'" stroke-width="'+(mobile?3.7:2.6)+'"/>';
  s+=`<circle cx="${x1}" cy="${a(pts.at(-1)[1])}" r="${mobile?7:5.3}" fill="${green}"/>`;
  if(day!==1||month!==0)type(x0,labelY,ru?'1 янв':'Jan 1',mobile?24:18,400,-.25,secondary);
  type((x0+x1)/2,labelY,ru?'По неделям':'Weekly contributions',mobile?24:18,400,-.25,secondary,'middle');
  type(W-1,labelY,ru?ruDate:enDate,mobile?24:18,400,-.25,secondary,'end');
  return s+'</svg>\n';
}

export function updateAlt(md, lang, description) {
  const target = 'src="assets/' + lang + '-activity.svg" alt="';
  assert.equal(md.split(target).length,2,'Expected exactly one activity image');
  const start = md.indexOf(target)+target.length;
  const end = md.indexOf('"', start);
  assert(end>start && !md.slice(start,end).includes('\n'),'Invalid alt text');
  return md.slice(0,start)+description+md.slice(end);
}

function main() {
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date());
  assert.match(today,/^\d{4}-\d{2}-\d{2}$/);
  const stats=snapshot(today);
  const files=new Map();
  for (const lang of ['en','ru']) {
    const ru=lang==='ru';
    const doc=resolve(ROOT, ru?'README.ru.md':'README.md');
    files.set(doc,updateAlt(readFileSync(doc,'utf8'),lang,altText(stats,ru)));
    for(const mobile of [false,true]) for(const night of [false,true]) {
      const file = lang+(mobile?'-narrow':'')+(night?'-night':'')+'-activity.svg';
      const svg=draw(stats,ru,night,mobile);
      assert(!/NaN|Infinity|undefined/.test(svg));
      files.set(resolve(ROOT,'assets',file),svg);
    }
  }
  for(const [file,text] of files) writeFileSync(file,text);
  console.log(today,altText(stats,false));
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) main();
