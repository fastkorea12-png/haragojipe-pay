// Local only: no network, production data, or dependencies. 이름과 금액은 모두 가상이다.
// closing[월].calc가 없는 달은 수정 전 커밋과 글자까지 같고, 있는 달만 세전 기준으로 계산되는지 확인한다.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),cp=require('node:child_process');
const BASE='3b4421e';
function app(html){
  const source=html.split('<script>')[1].split('/* ---------- 시작 ---------- */')[0];
  const context=vm.createContext({document:{querySelectorAll:()=>[],getElementById:()=>({addEventListener(){}})},localStorage:{getItem:()=>null},console,setTimeout:()=>0,clearTimeout(){},structuredClone});
  vm.runInContext(source+'globalThis.qa={state,computeMonth,clCompute,clMonth,clSave,closingHTML,...(typeof clUndo==="undefined"?{}:{clUndo,clEdit,clUndoLast,clClearUndo}),...(typeof recEdit==="undefined"?{}:{recUndo,recEdit,recUndoLast,recDropChanged})};})();',context);
  return context.qa;
}
const current=app(fs.readFileSync('index.html','utf8')),original=app(cp.execFileSync('git',['show',BASE+':index.html'],{encoding:'utf8'}));
const clean=x=>JSON.parse(JSON.stringify(x));
const month=()=>({material:{amt:300000,payer:'1'},liquor:[{name:'가상 수입사',amt:400000,payer:''}],
  fixed:[{name:'월세',amt:500000,payer:''},{name:'코스트코',amt:100000,payer:'0'},{name:'차량',amt:70000,payer:'0'}],
  other:[{name:'부가세',amt:1000000,payer:''},{name:'가상 <비품>',amt:20000,payer:'1'}],menuSales:4000000,liquorSales:6000000,labor:{m:12345}});
const settings=()=>({shop:'예시 상점',minWage:10000,payDay:10,night:false,holiday:false,breakDeduct:false,rates:{pension:4,health:3,care:10,employ:1},
  sales:{'2026-10':7000000,'2026-11':8000000,'2026-12':10000000,'2027-01':9000000},
  staff:[{id:'o',name:'가상 사장',role:'owner',wage:10000,deduct:'none'},{id:'m',name:'가상 매니저',role:'staff',wage:10000,deduct:'3.3'},{id:'h',name:'가상 직원',role:'staff',wage:10000,deduct:'4'},{id:'z',name:'가상 무근무',role:'staff',wage:10000,deduct:'3.3'}],
  closingCfg:{feeRate:2,taxRate:3.3,partners:[{name:'가상 동업자A',pct:50},{name:'가상 동업자B',pct:40}]},
  closing:{'2026-10':month(),'2026-12':month()}});
function shift(a,date,who,extra={}){const d=new Date(date+'T12:00:00'),s=new Date(d);s.setDate(d.getDate()-d.getDay());const key=s.toISOString().slice(0,10);
  const w=a.state.weeks[key]||={start:key,days:Array.from({length:7},()=>({shifts:[],note:''}))};w.days[d.getDay()].shifts.push({who,t:'18-22',chk:'done',...extra});}
for(const a of [current,original]){a.state.settings=settings();a.state.weeks={};
  for(const mk of ['2026-10','2026-11','2026-12','2027-01']){for(const who of ['o','m','h'])for(const d of ['05','06','07'])shift(a,mk+'-'+d,who);
    shift(a,mk+'-08','m',{chk:'changed',at:'18-19:30'});shift(a,mk+'-09','m',{chk:'absent'});shift(a,mk+'-10','m',{chk:''});}}

// (a) 선택 항목이 없는 달: 저장된 달, 저장 전인 달, 첫 달 이전, 2027 새 급여 구조, 동업자 없음
function same(label){for(const mk of ['2026-09','2026-10','2026-11','2026-12','2027-01']){
  const K=current.clCompute(mk),O=original.clCompute(mk);
  assert.equal(JSON.stringify(K),JSON.stringify(O),label+mk);
  for(const edit of [true,false])assert.equal(current.closingHTML(K,mk,edit),original.closingHTML(O,mk,edit),label+mk+edit);}}
same('기본 ');
for(const a of [current,original])a.state.settings.closingCfg=undefined;same('설정 없음 ');
for(const a of [current,original]){a.state.settings=settings();a.state.settings.laborLimit={from:'2027-01',amount:2000000};a.state.settings.staff[1].payFrom={'2027-01':{mode:'fixed',amount:900000}};}same('새 급여 구조 ');
for(const a of [current,original])a.state.settings=settings();
console.log('PASS (a) calc 없는 달: clCompute와 closingHTML(입력·저장본)이 수정 전과 글자까지 같음');

// (b) 12월만 켬
// set은 설정 전체라 12월 값까지 들어 있으므로 빼고 비교
const noSet=mk=>{const {set,...k}=current.clCompute(mk);return JSON.stringify(k);};
const oct=noSet('2026-10'),cfg=JSON.stringify(current.state.settings.closingCfg);
const dec=month();dec.calc={feeRate:1.5};dec.other[0].note='적립 10%';dec.other[1].note='가상 <메모>';
current.state.settings.closing['2026-12']=dec;
const K=current.clCompute('2026-12'),rows=current.computeMonth('2026-12',false,true).rows;
assert.deepEqual(clean(K.labor.map(l=>[l.p.id,l.amt,l.hours])),[['o',120000,12],['m',135000,13.5],['h',120000,12]]);
assert.equal(K.laborSum,375000);assert.equal(K.fee,150000);
assert.equal(K.tax,rows.reduce((a,r)=>a+r.ded.total,0));assert.ok(K.tax>0);
assert.equal(K.expense,300000+375000+150000+400000+670000+1020000);assert.equal(K.net,10000000-K.expense);assert.equal(K.foodCost,400000);
assert.equal(K.partners[0].share,Math.round(K.net*.5));assert.equal(K.partners[0].paid,170000);assert.equal(K.partners[1].share,Math.round(K.net*.4));assert.equal(K.reserve,Math.round(K.net*.1));
const img=current.closingHTML(K,'2026-12',false),input=current.closingHTML(K,'2026-12',true),won=n=>'₩'+n.toLocaleString('ko-KR');
for(const t of ['>13.5시간</td>','>1.5%</td>',`(${won(K.tax)})`,'인건비에 포함','코스트코 포함','부가세 적립 포함','급여 (세전)','원천징수 (급여에 포함)','>수익금</td>','>적립 10%</td>','가상 &lt;메모&gt;',won(K.net),won(400000)+'</td><td class="c">10.00%'])assert.ok(img.includes(t),t);
for(const t of ['순수익','잔액','3.3% 원천','로 계산','<input','<select','<button'])assert.ok(!img.includes(t),t);
assert.ok(img.includes('>재료비</td><td class="r">₩300,000'));assert.ok(img.includes('>코스트코</td><td class="r">₩100,000'));
assert.ok(input.includes('data-cln="other.0.note" value="적립 10%"'));assert.ok(input.includes('data-clp="other.0.payer"'));assert.ok(input.includes('data-cldel="other.0"'));assert.ok(!input.includes('data-cll='));
assert.equal(noSet('2026-10'),oct);assert.equal(JSON.stringify(current.state.settings.closingCfg),cfg);
// 적립금 줄만 빠지고 부가세 비고와 분배금은 남는다. 낸 사람이 없으면 아래 글 묶음도 통째로 없다
for(const h of [img,input]){assert.ok(!h.includes('적립금'));assert.ok(h.includes('* 기타비용 *'));assert.ok(h.includes('적립 10%'));for(const p of K.partners)assert.ok(h.includes(won(p.share)));}
assert.ok(current.closingHTML(current.clCompute('2026-10'),'2026-10',false).includes('<div>적립금(10%) : ₩'));
const unpaid=clean(K);unpaid.partners.forEach(p=>{p.what=[];});for(const edit of [true,false])assert.ok(!current.closingHTML(unpaid,'2026-12',edit).includes('cl-notes'));
console.log('PASS (b) calc 있는 달: 세전 인건비, 1.5% 수수료, 원천징수 합계 제외, 코스트코 합산, 비고와 이름, 분배 비율 유지, 적립금 줄 없음');

// (b2) 일부만 낸 금액: 낸 비용과 내역에만 쓰고 지출·잔액·분배금은 그대로
const withPaid=(m,f,o)=>{const d=clean(dec);const set=(x,v)=>{if(v!==undefined)x.paid=v;};set(d.material,m);set(d.fixed[1],f);set(d.other[1],o);current.state.settings.closing['2026-12']=d;return current.clCompute('2026-12');};
for(const [m,f,o,a,b] of [[undefined,undefined,undefined,170000,320000],[120000,30000,5000,100000,125000],[999999999,undefined,undefined,170000,320000],[0,0,0,70000,0]]){
  const P=withPaid(m,f,o);assert.deepEqual(clean(P.partners.map(p=>p.paid)),[a,b]);P.partners.forEach((p,i)=>{assert.equal(p.total,p.share+p.paid);assert.equal(p.share,K.partners[i].share);});
  for(const k of ['expense','net','fixedSum','otherSum','material','foodCost','reserve'])assert.equal(P[k],K[k],k);}
assert.deepEqual(clean(current.clCompute('2026-12').partners.map(p=>p.what)),[['차량'],[]]);
{const P=withPaid(123456,0,undefined),inp=current.closingHTML(P,'2026-12',true),out=current.closingHTML(P,'2026-12',false);
  assert.ok(inp.includes('data-clpaid="material.paid" inputmode="numeric" value="₩123,456"'));assert.ok(inp.includes('data-clpaid="fixed.1.paid" inputmode="numeric" value="₩0"'));assert.ok(inp.includes('data-clpaid="other.1.paid" inputmode="numeric" value=""'));
  assert.equal(inp.split('data-clpaid').length-1,4);assert.ok(!inp.includes('data-clpaid="fixed.0'));assert.ok(!out.includes('낸 금액'));assert.ok(!out.includes('₩123,456'));}
// calc가 없는 달은 paid가 남아 있어도 수정 전과 같고, 다음 달로 넘어가지 않는다
for(const a of [current,original]){const d=month();d.material.paid=1;d.fixed[1].paid=0;a.state.settings.closing['2026-10']=d;}
assert.equal(JSON.stringify(current.clCompute('2026-10').partners),JSON.stringify(original.clCompute('2026-10').partners));
for(const edit of [true,false])assert.equal(current.closingHTML(current.clCompute('2026-10'),'2026-10',edit),original.closingHTML(original.clCompute('2026-10'),'2026-10',edit));
withPaid(120000,30000,5000);{const j=current.clMonth('2027-01');for(const x of [j.material,...j.fixed,...j.other])assert.ok(!('paid' in x));}
current.state.settings.closing['2026-12']=dec;
console.log('PASS (b2) 낸 금액: 일부·전액·초과·0, 지출과 분배금 유지, 저장본에 표시 없음, 다음 달로 옮기지 않음');

// (c) 저장 왕복, 다음 달로 옮기지 않음
current.clSave('2026-12',structuredClone(current.clMonth('2026-12')));
current.state.settings=clean(current.state.settings);
assert.deepEqual(clean(current.clMonth('2026-12')),clean(dec));assert.equal(JSON.stringify(current.clCompute('2026-12')),JSON.stringify(K));
const jan=current.clMonth('2027-01');assert.equal(jan.fresh,true);assert.ok(!('calc' in jan));assert.ok(jan.other.length===2&&jan.other.every(x=>!('note' in x)));
assert.ok(!('calc' in current.clCompute('2027-01')));
// 되돌리기: calc만 지우면 수정 전 계산으로 돌아간다(note가 남아도 영향 없음)
delete current.state.settings.closing['2026-12'].calc;
for(const edit of [true,false])assert.equal(current.closingHTML(current.clCompute('2026-12'),'2026-12',edit),original.closingHTML(original.clCompute('2026-12'),'2026-12',edit));
console.log('PASS (c) 저장 후 유지, 다음 달로 옮기지 않음, calc를 지우면 기존 계산으로 복귀');

// (d) 되돌리기: 최근 수정부터 한 단계씩, 바꾼 자리만 되살린다
{const a=current,S=()=>clean(a.state.settings);a.state.settings=settings();a.clClearUndo();
const steps=[S()],weeks=JSON.stringify(a.state.weeks);
const edit=(mk,f,text)=>{const c=structuredClone(a.clMonth(mk));f(c);a.clSave(mk,c,text);steps.push(S());};
edit('2026-10',c=>{c.material.amt=1;},'금액 수정');
edit('2026-10',c=>{c.fixed.splice(1,1);},'코스트코 항목 삭제');
edit('2026-12',c=>{c.calc={feeRate:1.5};c.other[0].note='가상 메모';c.fixed[1].paid=0;});
edit('2026-12',c=>{c.fixed[1].payer='';delete c.fixed[1].paid;});
edit('2026-11',c=>{c.other.push({name:'',amt:0,payer:''});}); // 저장 전이던 달
a.clEdit('sales','2026-10',5,'매출 수정');steps.push(S());
a.clEdit('sales','2026-09',7,'매출 수정');steps.push(S()); // 매출이 없던 달
a.clEdit('closingCfg',null,{feeRate:3,taxRate:3.3,partners:[]},'분배 설정 변경');steps.push(S());
a.clSave('2026-10',structuredClone(a.clMonth('2026-10')));assert.equal(a.clUndo.length,steps.length-1,'바뀐 것이 없으면 기록하지 않음');
// 사이에 바뀐 직원 설정은 그대로 남는다
a.state.settings.minWage=99;
for(let i=steps.length-2;i>=0;i--){assert.equal(a.clUndoLast().ok,true);assert.deepEqual(S(),{...steps[i],minWage:99});}
assert.equal(a.clUndoLast(),null);assert.equal(a.clMonth('2026-11').fresh,true);assert.ok(!('2026-09' in a.state.settings.sales));assert.equal(JSON.stringify(a.state.weeks),weeks);
// 그 뒤 다른 탭에서 바뀐 매출은 덮어쓰지 않는다
a.clEdit('sales','2026-10',5,'매출 수정');a.state.settings.sales={...a.state.settings.sales,'2026-10':6};assert.equal(a.clUndoLast().ok,false);assert.equal(a.state.settings.sales['2026-10'],6);
a.clEdit('sales','2026-10',8,'매출 수정');a.clClearUndo();assert.equal(a.clUndoLast(),null);assert.equal(a.state.settings.sales['2026-10'],8);}
console.log('PASS (d) 되돌리기: 여러 단계, 바꾼 자리만, 저장 전이던 달 복귀, 다른 탭의 변경 보호, 비우기');

// (e) 주석: calc가 있는 달에만, 내용이 있을 때만, HTML로 해석하지 않음
{const a=current;a.state.settings=settings();a.clClearUndo();const d=clean(dec);a.state.settings.closing['2026-12']=d;
const html=(mk,e)=>a.closingHTML(a.clCompute(mk),mk,e);const none=html('2026-12',false),sums=k=>JSON.stringify(['expense','net','tax','fee','partners'].map(x=>k[x]));const base=sums(a.clCompute('2026-12'));
assert.ok(!none.includes('주석'));assert.ok(html('2026-12',true).includes('data-clmemo'));
const memo='첫 줄 <b>굵게</b>\n\n셋째 줄 & "따옴표"';const c=structuredClone(a.clMonth('2026-12'));c.memo=memo;a.clSave('2026-12',c,'주석 수정');
const out=html('2026-12',false),block='  <div class="cl-note"><b>주석</b><div>첫 줄 &lt;b&gt;굵게&lt;/b&gt;<br><br>셋째 줄 &amp; &quot;따옴표&quot;</div></div>\n';
assert.ok(out.includes(block));assert.equal(out.replace(block,''),none);assert.equal(sums(a.clCompute('2026-12')),base);
assert.ok(!('memo' in a.clMonth('2027-01')));assert.ok(a.clUndoLast().ok);assert.ok(!('memo' in a.clMonth('2026-12')));
for(const x of [current,original]){x.state.settings=settings();x.state.settings.closing['2026-10'].memo=memo;}
for(const e of [true,false])assert.equal(html('2026-10',e),original.closingHTML(original.clCompute('2026-10'),'2026-10',e));}
console.log('PASS (e) 주석: 표시 조건, 줄바꿈, HTML 막기, 계산과 다음 달에 영향 없음, 되돌리기, calc 없는 달 그대로');
// (f) 스케줄·근무 기록 되돌리기
{const a=current,W=()=>clean(a.state.weeks);a.state.settings=settings();a.clClearUndo();a.state.weeks={};
for(const [k,d] of [['2026-12-06',0],['2026-12-13',1]]){a.state.weeks[k]={start:k,days:Array.from({length:7},()=>({shifts:[{who:'m',t:'6.5-10'},{who:'h',t:'8-10',chk:'done'}],note:'가상'})),memo:'공지'};}
const k='2026-12-06',steps=[W()],ed=(key,f,tag)=>{a.recEdit(key,'수정',f,tag);if(!tag)steps.push(W());},set=JSON.stringify(a.state.settings);
ed(k,w=>w.days[1].shifts.splice(0,1));ed(k,w=>{w.days[2].shifts[0].chk='changed';w.days[2].shifts[0].at='7-10';});ed('2026-12-13',w=>{w.days[0].note='';w.memo='새 공지';});
ed(k,w=>w.days[3].shifts.push({who:'o',t:'6-9'}));ed(k,w=>{w.budget=5;});
const tag={};for(const t of ['7','7-','7-9'])a.recEdit(k,'시간 수정',w=>{w.days[4].shifts[0].t=t;},tag);steps.push(W());
ed(k,w=>{for(const x of Object.keys(w))delete w[x];Object.assign(w,{start:k,days:Array.from({length:7},()=>({shifts:[],note:''}))});});
assert.equal(a.recUndo.length,steps.length-1);a.recEdit(k,'같은 값',w=>{w.start=k;});assert.equal(a.recUndo.length,steps.length-1);assert.equal(a.clUndo.length,0);
for(let i=steps.length-2;i>=0;i--){assert.equal(a.recUndoLast().ok,true);assert.deepEqual(W(),steps[i],'단계 '+i);}
assert.equal(a.recUndoLast(),null);assert.equal(JSON.stringify(a.state.settings),set);
// 같은 주의 다른 날이 바뀌어도 그날만 되살리고, 그날이 바뀌었으면 건드리지 않는다
a.recEdit(k,'삭제',w=>w.days[1].shifts.splice(0,1));a.state.weeks[k].days[5].note='그 뒤 변경';assert.ok(a.recUndoLast().ok);assert.equal(a.state.weeks[k].days[5].note,'그 뒤 변경');assert.equal(a.state.weeks[k].days[1].shifts.length,2);
a.recEdit(k,'삭제',w=>w.days[1].shifts.splice(0,1));a.state.weeks[k].days[1].shifts[0].t='9-11';const now=W();assert.equal(a.recUndoLast().ok,false);assert.deepEqual(W(),now);
// 다른 기기에서 바뀐 주의 기록만 버린다
a.recEdit(k,'가',w=>{w.memo='1';});a.recEdit('2026-12-13','나',w=>{w.memo='2';});const before=a.state.weeks;a.state.weeks=structuredClone(before);a.recDropChanged(before);assert.equal(a.recUndo.length,2);
const b2=a.state.weeks;a.state.weeks=structuredClone(b2);a.state.weeks[k].memo='원격';a.recDropChanged(b2);assert.deepEqual(a.recUndo.map(u=>u.key).join(),'2026-12-13');a.recUndo.length=0;}
console.log('PASS (f) 스케줄·근무 기록 되돌리기: 고친 칸만, 이어 쓴 글은 한 단계, 그 뒤 변경 보호, 바뀐 주만 비우기, 결산 기록과 분리');
