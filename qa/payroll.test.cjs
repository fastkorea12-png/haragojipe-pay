// Local only: no network, production data, or dependencies.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),cp=require('node:child_process');
function app(html){
  const source=html.split('<script>')[1].split('/* ---------- 시작 ---------- */')[0];
  const context=vm.createContext({document:{querySelectorAll:()=>[],getElementById:()=>({addEventListener(){}})},localStorage:{getItem:()=>null},console});
  vm.runInContext(source+'globalThis.qa={state,computeMonth,monthRecords,slipText,slipHTML,clCompute,monthDays,parseYmd,dayCost,...(typeof dailyShare==="function"?{dailyShare,allocatedWeek,newWeek}:{})};})();',context);
  return context.qa;
}
const current=app(fs.readFileSync('index.html','utf8'));
const original=app(cp.execFileSync('git',['show','e1c2ba3bccb279fa85124606a525297ec753796b:index.html'],{encoding:'utf8'}));
const clean=x=>JSON.parse(JSON.stringify(x));
const historical=rows=>clean(rows).map(({fixed,...r})=>{delete r.p.payFrom;return r;});
const fixture={shop:'예시 상점',minWage:10000,payDay:10,night:false,holiday:true,breakDeduct:false,rates:{pension:4,health:3,care:10,employ:1},sales:{},staff:[{id:'o',name:'가상 사장',role:'owner',wage:10000,deduct:'none'},{id:'m',name:'가상 매니저',role:'staff',wage:10000,deduct:'3.3'},{id:'h',name:'가상 직원',role:'staff',wage:10000,deduct:'4'}]};
function setup(a){a.state.settings=clean(fixture);a.state.weeks={};}
function shift(a,date,who,extra={}){const d=new Date(date+'T12:00:00'),start=new Date(d);start.setDate(d.getDate()-d.getDay());const key=start.toISOString().slice(0,10);const w=a.state.weeks[key]||={start:key,days:Array.from({length:7},()=>({shifts:[],note:''}))};const sh={who,t:'18-22',chk:'done',...extra};w.days[d.getDay()].shifts.push(sh);return sh;}
setup(current);setup(original);
for(const a of [current,original])for(const date of ['2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-31'])for(const who of ['o','m','h'])shift(a,date,who);
current.state.settings.staff[1].payFrom={'2027-01':{mode:'fixed',amount:900000}};
current.state.settings.laborLimit={from:'2027-01',amount:2000000};
for(const project of [false,true])for(const confirmed of [false,true])assert.deepEqual(historical(current.computeMonth('2026-12',project,confirmed).rows),historical(original.computeMonth('2026-12',project,confirmed).rows));
console.log('PASS December unchanged (projection / confirmed, holiday and deductions)');
let h=shift(current,'2027-01-02','h'),o=shift(current,'2027-01-02','o');
shift(current,'2027-01-02','m',{chk:'absent'});
for(const date of ['2027-01-03','2027-01-04','2027-01-05','2027-01-06'])shift(current,date,'m');
const get=(id,R=current.computeMonth('2027-01',false,true))=>R.rows.find(r=>r.p.id===id);
let R=current.computeMonth('2027-01',false,true);
assert.equal(R.rows.reduce((a,r)=>a+r.gross,0),2000000);assert.equal(get('m').base,900000);assert.equal(get('m').hours,16);assert.equal(get('m').hol,0);
const before=get('o').gross;h.t='18-23';assert.equal(get('o').gross,before-10000);
const stable=get('o').gross;o.t='12-23';assert.equal(get('o').gross,stable);
h.chk='changed';h.at='18-20';assert.equal(get('h').hours,2);assert.equal(get('h').base,20000);
h.chk='absent';assert.equal(get('o').gross,1100000);
h.chk='done';assert.ok(get('h').ded.total>0);assert.ok(get('m').ded.total>0);
assert.equal(current.clCompute('2027-01').laborSum,current.computeMonth('2027-01',false,true).rows.reduce((a,r)=>a+r.net,0));
current.state.settings.closing={'2027-01':{material:{amt:0},liquor:[],fixed:[],other:[],labor:{o:1}}};assert.equal(current.clCompute('2027-01').labor.find(l=>l.p.id==='o').amt,get('o').net);
assert.match(current.slipText(get('m')),/월 고정급 · 주휴 포함/);assert.match(current.slipHTML(get('m')),/월 고정급/);
current.state.settings.laborLimit.amount=100;R=current.computeMonth('2027-01',false,true);assert.equal(get('o',R).gross,0);assert.equal(R.over,R.rows.filter(r=>!r.owner).reduce((a,r)=>a+r.gross,0)-100);
current.state.settings.laborLimit.amount=2000000;
for(const mk of ['2027-01','2027-02']){const ds=current.monthDays(mk);for(const amount of [1,900001,2000000])assert.equal(ds.reduce((a,d)=>a+current.dailyShare(amount,d),0),amount);}
const W=current.allocatedWeek(current.parseYmd('2027-01-31'));assert.equal(Object.keys(W.months).length,2);assert.equal(W.budget,Math.round(2000000/31)+Math.round(2000000*6/28));
const boundary=current.allocatedWeek(current.parseYmd('2026-12-27'));assert.equal(Object.keys(boundary.months).length,2);assert.ok(current.newWeek(current.parseYmd('2026-12-27')));
current.state.settings.laborLimit.amount='';assert.equal(current.computeMonth('2027-01',false).limit,null);
current.state.settings.laborLimit.amount=2000000;
current.state.weeks={};assert.equal(get('m').base,900000);assert.equal(get('o').gross,1100000);
current.state.settings.staff[1].payFrom['2027-02']={mode:'hourly',amount:0};assert.equal(current.computeMonth('2027-02',false).rows.some(r=>r.p.id==='m'),false);assert.equal(get('m').base,900000);
const excluded=clean(current.computeMonth('2027-01',false).rows);current.state.settings.laborLimit.includeEmployer=true;assert.deepEqual(clean(current.computeMonth('2027-01',false).rows),excluded);
current.state.settings.laborLimit.amount=0;assert.equal(get('o').gross,0);assert.equal(current.computeMonth('2027-01',false).over,900000);
console.log('PASS limit, owner residual, hours, absence/changed, fixed, deductions, slips, closing, overflow, calendar allocation, cross-month, blank limit');
// Existing QA mock, frozen date matches qa/README.md.
const mock=fs.readFileSync('qa/head.html','utf8').replace('<script>','').replace('</script>','');
const ctx=vm.createContext({window:{},location:{href:'http://localhost/'},Response,Date});vm.runInContext(mock,ctx);
for(const a of [current,original]){a.state.settings=clean(ctx.window.__store['app/settings']);a.state.weeks=Object.fromEntries(Object.entries(clean(ctx.window.__store)).filter(([k])=>k.startsWith('weeks/')).map(([k,v])=>[k.slice(6),v]));a.state.month='2026-10';}
const row=current.computeMonth('2026-10',false,true).rows.find(r=>r.p.id==='staffA');assert.equal(row.hours,7);assert.equal(row.net,72240);assert.equal(row.log.length,2);
assert.equal(current.computeMonth('2026-10',false).rows.find(r=>r.p.id==='staffA').hours,25);
for(const confirmed of [false,true])assert.deepEqual(historical(current.computeMonth('2026-10',false,confirmed).rows),historical(original.computeMonth('2026-10',false,confirmed).rows));
current.state.weeks['2026-10-11'].days[2].shifts[0].chk='done';assert.equal(current.computeMonth('2026-10',false).rows.find(r=>r.p.id==='staffA').hours,29);
current.state.settings.allowances={'2026-10':{staffA:[{name:'가상 수당',amt:50000}]}};assert.equal(current.computeMonth('2026-10',false,true).rows.find(r=>r.p.id==='staffA').extra,50000);
// Existing closing worksheet formulas with entirely virtual QA-only amounts.
for(const a of [current,original]){
  a.state.settings=clean(ctx.window.__store['app/settings']);
  a.state.weeks=clean(original.state.weeks);
  a.state.settings.sales={'2026-10':1000000};
  a.state.settings.closingCfg={feeRate:2,taxRate:3.3,partners:[{name:'가상 동업자A',pct:50},{name:'가상 동업자B',pct:40}]};
  a.state.settings.closing={'2026-10':{material:{amt:50000,payer:'1'},liquor:[],fixed:[{name:'가상 지출A',amt:20000,payer:'0'},{name:'가상 지출B',amt:10000,payer:'1'},{name:'가상 지출C',amt:100000,payer:''}],other:[],labor:{owner:100000,staffA:0,staffB:0,staffC:0}}};
}
const C=current.clCompute('2026-10');assert.equal(C.laborSum,100000);assert.equal(C.fee,20000);assert.equal(C.tax,3300);assert.equal(C.expense,303300);assert.equal(C.net,696700);assert.equal(C.partners[0].share,348350);assert.equal(C.partners[0].total,368350);assert.equal(C.partners[1].share,278680);assert.equal(C.partners[1].total,338680);assert.equal(C.reservePct,10);
assert.deepEqual(clean(C),clean(original.clCompute('2026-10')));
console.log('PASS existing mock: 25→29 hours, confirmed 7h / 72,240 / 2 entries, historical parity, allowance');
