'use strict';

// Older full exams retain their original shape and storage key.
const MOCK_COMPACT_COUNTS={'國文':3,'行政法':8,'入出國及移民法規':8,'移民執法與刑事法':8,'法學知識與英文':16,'外國文（英文）':7};
function mockQuestionSignature(q){return [q.question||'blank:'+q.number,q.passage||'',[...q.choices].sort().join('\n')].join('\n').normalize('NFKC').replace(/\s+/g,'').toLowerCase()}
function mockCompactCycle(cycleId=null){
  const compact=mockStore.history.filter(x=>x.format==='compact'&&x.cycleId);
  const latest=compact[0],id=cycleId||latest?.cycleId;
  const exams=compact.filter(x=>x.cycleId===id);
  const completed=exams.filter(x=>x.ended&&!x.early&&x.sections.length===6&&x.sections.every(s=>s.status==='submitted'));
  const fresh=!cycleId&&completed.length>=3;
  const used=new Set();
  if(!fresh)for(const exam of exams)for(const s of exam.sections)for(const qid of s.ids){const q=bank.questions.find(q=>q.id===qid);if(q)used.add(mockQuestionSignature(q))}
  return {id:fresh?null:id,exams:fresh?[]:exams,completed:fresh?[]:completed,used};
}
function mockCompactGroups(spec,predicate=()=>true){
  const groups=new Map();
  for(const {questions} of mockPaperChoices(spec))for(const q of questions.filter(predicate)){
    const key=q.passage?q.paperId+'|'+q.passage:q.id;
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push(q);
  }
  return [...groups.values()];
}
function mockCompactSelect(groups,target,used,requireReading=false){
  const seen=new Set(data.attempts.map(a=>a.id));
  const ranked=shuffle(groups).map(qs=>({qs,repeats:qs.filter(q=>used.has(mockQuestionSignature(q))).length,seen:qs.filter(q=>seen.has(q.id)).length,reading:qs.some(q=>q.passage)}));
  const max=target+Math.max(...ranked.map(g=>g.qs.length),1),states=new Map([['0:0',{size:0,reading:false,repeats:0,seen:0,groups:[],keys:new Set()}]]);
  // Bounded subset sum: a passage is always selected whole, never split to meet a quota.
  for(const group of ranked){
    for(const state of [...states.values()]){
      const size=state.size+group.qs.length;if(size>max)continue;
      const keys=group.qs.map(mockQuestionSignature);if(keys.some(key=>state.keys.has(key)))continue;
      const reading=state.reading||group.reading,key=size+':'+Number(reading);
      const next={size,reading,repeats:state.repeats+group.repeats,seen:state.seen+group.seen,groups:[...state.groups,group],keys:new Set([...state.keys,...keys])};
      const old=states.get(key);
      if(!old||next.repeats<old.repeats||next.repeats===old.repeats&&next.seen<old.seen)states.set(key,next);
    }
  }
  let choices=[...states.values()].filter(s=>s.size>0&&(!requireReading||s.reading));
  const near=choices.filter(s=>Math.abs(s.size-target)<=2);
  if(near.length)choices=near;
  choices.sort((a,b)=>a.repeats-b.repeats||Math.abs(a.size-target)-Math.abs(b.size-target)||a.seen-b.seen||a.size-b.size);
  if(!choices.length)throw Error('沒有足夠的完整題組可出卷，請改選完整模考。');
  return shuffle(choices[0].groups).flatMap(g=>g.qs);
}
const startFullMockExam=startMockExam;
startMockExam=function(examYear,timing,format='full'){
  if(format==='full'){startFullMockExam(examYear,timing);return}
  if(format!=='compact')return;
  if(mockStore.active){alert('請先完成或提前交卷目前的模擬考。');return}
  try{
    const cycle=mockCompactCycle(),id='mock-'+Date.now()+'-'+Math.random().toString(36).slice(2,9),sections=[],selectionUsed=new Set(cycle.used);
    for(const spec of MOCK_SUBJECTS){
      let qs;
      if(spec.subject==='法學知識與英文'){
        const law=mockCompactSelect(mockCompactGroups(spec,q=>q.number<=30),10,selectionUsed);
        const english=mockCompactSelect(mockCompactGroups(spec,q=>q.number>30),6,selectionUsed,true);
        qs=[...law,...english];
      }else qs=mockCompactSelect(mockCompactGroups(spec),MOCK_COMPACT_COUNTS[spec.subject],selectionUsed,spec.subject==='外國文（英文）');
      for(const q of qs)selectionUsed.add(mockQuestionSignature(q));
      const minutes=Math.max(3,Math.ceil(spec.practiceMinutes*qs.length/spec.count));
      sections.push({subject:spec.subject,year:null,ids:qs.map(q=>q.id),orders:Object.fromEntries(qs.map(q=>[q.id,mockOrder(q)])),answers:{},flags:[],position:0,status:'ready',started:null,deadline:null,submitted:null,automatic:false,minutes});
    }
    const repeated=sections.flatMap(s=>s.ids).filter(qid=>cycle.used.has(mockQuestionSignature(bank.questions.find(q=>q.id===qid)))).length;
    const exam={id,format:'compact',cycleId:cycle.id||id,cycleNumber:cycle.completed.length+1,created:new Date().toISOString(),timing:'practice',sourceYear:'random',index:0,sections,ended:null,early:false,repeated};
    mockStore.active=exam;mockHistoryId=null;
    if(!saveMockStore()){mockStore.active=null;alert(mockStorageError);return}
    go('mock');
  }catch(error){alert(error.message)}
};
function mockCompactAggregate(exams){
  return MOCK_SUBJECTS.map(spec=>{
    const results=exams.map(x=>x.sections.find(s=>s.subject===spec.subject)).filter(Boolean).map(mockSectionResult);
    const total=results.reduce((n,r)=>n+r.total,0),correct=results.reduce((n,r)=>n+r.correct,0),wrong=results.reduce((n,r)=>n+r.wrong,0),blank=results.reduce((n,r)=>n+r.blank,0),points=total?correct/total*spec.raw:0;
    return {subject:spec.subject,total,correct,wrong,blank,answered:correct+wrong,points,max:spec.raw,weighted:points*spec.weight,weightedMax:spec.raw*spec.weight};
  });
}
function mockCompactCycleHtml(exam){
  const cycle=mockCompactCycle(exam?.cycleId||null),done=cycle.completed.length;
  if(!exam&&done===0)return '';
  const count=Math.min(done,3),total=cycle.completed.reduce((n,e)=>n+e.sections.reduce((n,s)=>n+s.ids.length,0),0);
  return `<section class="panel mock-cycle"><h2>三次精簡模考 · 已完成 ${count}／3 次</h2><p>本組已累積 ${total} 題；每次都包含六科。完整155題模考另外保留，不混入本組平均。</p>${done>=3?mockResultRowsHtml(mockCompactAggregate(cycle.completed.slice(0,3)),'三次合併成績：各科平均正確率與換算分數')+'<p class="muted">各科平均＝三次答對題數合計 ÷ 三次實際題數合計（含空白），再乘本科選擇題滿分與原筆試權重；題組數不同時不直接平均百分比。此結果反映本組練習表現，不等於真實考試預測。</p>':'<p class="muted">完成第三次後，自動顯示六科平均正確率、各科選擇題換算分數及總加權貢獻。提前結束的場次保留，但不算完成一次。</p>'}</section>`;
}
function mockFormatChanged(format){
  const compact=format==='compact',year=document.querySelector('#mock-year'),timing=document.querySelector('#mock-timing');
  year.disabled=compact;timing.disabled=compact;timing.value=compact?'practice':'official';
}
mockHubHtml=function(){
  const years=mockYears();
  return `<section class="panel mock-intro"><h2>三等移民行政 · 六科模擬考</h2><p>平日選「六科約50題」，每次練到全部科目；同一組三次盡量不重複，第三次完成後看六科合併成績。</p><p class="notice">目前模擬選擇題，不含作文、申論與翻譯。依原配分換算，選擇題對筆試加權總分最多貢獻47分。</p><div class="controls"><label>模考模式 <select id="mock-format" aria-label="模考模式" onchange="mockFormatChanged(this.value)"><option value="compact">六科約50題 · 三次合併評量</option><option value="full">完整155題 · 六科原卷</option></select></label><label>完整卷出卷方式 <select id="mock-year" aria-label="模考出卷方式" disabled><option value="random">隨機年度組卷（每科一份完整三等卷）</option>${years.map(y=>`<option value="${y}">${y} 年六科原卷</option>`).join('')}</select></label><label>計時方式 <select id="mock-timing" aria-label="模考計時方式" disabled><option value="official">正式整科時限（原卷含非選擇題的時間）</option><option value="practice" selected>選擇題訓練時限（精簡版依題數縮放）</option></select></label></div><button class="primary" onclick="startMockExam(document.querySelector('#mock-year').value,document.querySelector('#mock-timing').value,document.querySelector('#mock-format').value)">建立六科模擬考</button><p class="muted">精簡目標：國文3題、行政法8題、入出國及移民法規8題、移民執法與刑事法8題、法學知識與英文16題、外國文7題。完整閱讀題組不拆散，實際題數可稍增減。法學知識與英文兼顧法學與英文；外國文保留閱讀題組。只抽三等歷屆題，保留各題年份與原題號。</p><p class="muted">每三次為一組，優先避開同組曾出題目，題數與完整題組無法兼顧時才少量重複，並顯示實際重複題數；未考過的題目優先。每科之間可休息；一科開始後離開頁面不暫停倒數。</p>${mockSpecsHtml()}<p class="muted">精簡版採本站自訂時限，依實際題數縮放；完整卷可選 <a href="${MOCK_SCHEDULE_URL}" target="_blank" rel="noopener">115 年正式整科時限</a>或本站訓練時限。舊題答案依原考年法規。</p></section>`;
};
const fullOverviewHtml=mockOverviewHtml;
mockOverviewHtml=function(exam){
  let html=fullOverviewHtml(exam),s=exam.sections[exam.index];
  const oldMinutes=exam.timing==='official'?MOCK_SUBJECTS[exam.index].minutes:MOCK_SUBJECTS[exam.index].practiceMinutes;
  html=html.replace(`開始本科 · ${oldMinutes} 分鐘`,`開始本科 · ${mockSectionMinutes(exam,s)} 分鐘`);
  if(exam.format==='compact')html=html.replace('六科模擬考 · 已交卷',`六科精簡模考 · 第 ${exam.cycleNumber}／3 次 · 已交卷`).replace('各科隨機年度原卷',`跨年度完整題組 · 本次 ${exam.sections.reduce((n,s)=>n+s.ids.length,0)} 題 · 與同組已出題重複 ${exam.repeated} 題`).replace('null 年三等原卷','跨年度三等題組');
  return html;
};
mockHistoryHtml=function(){
  return mockStore.history.length?`<section class="panel"><h2>歷次模考</h2>${mockStore.history.map(exam=>`<div class="listitem"><p>${escapeHtml(practiceDateFormat.format(new Date(exam.ended)))} · ${exam.format==='compact'?'精簡約50題 · 第'+exam.cycleNumber+'／3次':'完整155題'} · 選擇題 ${exam.sections.reduce((n,s)=>n+mockSectionResult(s).weighted,0).toFixed(2)}／47 分${exam.early?' · 提前交卷':''}</p><button onclick="mockShowHistory('${escapeHtml(exam.id)}')">查看六科成績與解析</button></div>`).join('')}</section>`:'';
};
const renderBeforeCompact=renderMockExam;
let mockCompactLastView='';
renderMockExam=function(){
  renderBeforeCompact();
  const exam=mockStore.active||mockStore.history.find(x=>x.id===mockHistoryId)||mockStore.history.find(x=>x.format==='compact');
  if(exam?.format!=='compact'||mockActiveSection()?.status==='running')return;
  const panel=mockCompactCycleHtml(exam),target=content.querySelector?.('.quest-main')||content;
  target.insertAdjacentHTML('afterbegin',panel);
  const view=exam.id+':'+(mockStore.active?exam.index+':'+mockActiveSection().status:'result');
  if(view!==mockCompactLastView&&typeof window!=='undefined'&&typeof requestAnimationFrame==='function')requestAnimationFrame(()=>window.scrollTo({top:0,behavior:'auto'}));
  mockCompactLastView=view;
};
if(bank.questions.length)go(tab);
