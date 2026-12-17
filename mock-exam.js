'use strict';

// Keep unsubmitted answers separate from the practice history and cloud uploads.
const MOCK_KEY=KEY+'-mock-exams-v1';
const MOCK_SCHEDULE_URL='https://wwwc.moex.gov.tw/main/controls/wHandEditorExtend_File.ashx?Fun=Property&file_id=19980&item_id=7689&menu_id=335';
const MOCK_SUBJECTS=[
  {subject:'國文',count:10,raw:20,weight:.1,minutes:120,practiceMinutes:20},
  {subject:'行政法',count:25,raw:50,weight:.2,minutes:120,practiceMinutes:50},
  {subject:'入出國及移民法規',count:25,raw:50,weight:.2,minutes:120,practiceMinutes:50},
  {subject:'移民執法與刑事法',count:25,raw:50,weight:.2,minutes:120,practiceMinutes:50},
  {subject:'法學知識與英文',count:50,raw:100,weight:.1,minutes:60,practiceMinutes:60},
  {subject:'外國文（英文）',count:20,raw:25,weight:.2,minutes:120,practiceMinutes:30}
];
let mockStore=loadMockStore(),mockReviewSection=0,mockReviewFilter='wrong',mockHistoryId=null,mockStorageError='';
function loadMockStore(){
  try{const x=JSON.parse(localStorage.getItem(MOCK_KEY));if(x?.version===1&&Array.isArray(x.history))return x}catch{}
  return {version:1,active:null,history:[]};
}
function saveMockStore(){
  try{localStorage.setItem(MOCK_KEY,JSON.stringify(mockStore));mockStorageError='';return true}
  catch{mockStorageError='模考暫時無法儲存，請先匯出備份，避免關閉頁面後遺失進度。';return false}
}
function mockPaperChoices(spec,examYear='random'){
  return bank.papers.filter(p=>p.grade==='三等'&&p.rocYear>=105&&(examYear==='random'||p.rocYear===Number(examYear)))
    .map(p=>({paper:p,questions:bank.questions.filter(q=>q.paperId===p.id&&q.subject===spec.subject).sort((a,b)=>a.number-b.number)}))
    .filter(p=>p.questions.length===spec.count);
}
function mockYears(){return yearOptions().filter(y=>MOCK_SUBJECTS.every(s=>mockPaperChoices(s,String(y)).length))}
function mockOrder(q){
  const original=q.choices.map((_,i)=>i);
  if(/(?:選項|答案)\s*[（(]?[A-DＡ-Ｄ]|[（(][A-DＡ-Ｄ][）)]|以上皆|上述皆|all of the above|both [a-d] and [a-d]/i.test(q.question+' '+q.choices.join(' ')+' '+(q.passage||'')))return original;
  const previous=data.attempts.filter(a=>a.id===q.id).at(-1)?.choiceOrder||original;
  const order=shuffle(original);if(order.every((v,i)=>v===previous[i]))order.push(order.shift());return order;
}
function startMockExam(examYear,timing){
  if(mockStore.active){alert('請先完成或提前交卷目前的模擬考。');return}
  if(!['official','practice'].includes(timing))return;
  const sections=[];
  for(const spec of MOCK_SUBJECTS){
    const papers=mockPaperChoices(spec,examYear);
    if(!papers.length){alert(spec.subject+'沒有符合完整題數的三等試卷，請選其他年度。');return}
    const chosen=shuffle(papers)[0];
    sections.push({subject:spec.subject,year:chosen.paper.rocYear,ids:chosen.questions.map(q=>q.id),orders:Object.fromEntries(chosen.questions.map(q=>[q.id,mockOrder(q)])),answers:{},flags:[],position:0,status:'ready',started:null,deadline:null,submitted:null,automatic:false});
  }
  const exam={id:'mock-'+Date.now()+'-'+Math.random().toString(36).slice(2,9),created:new Date().toISOString(),timing,sourceYear:examYear,index:0,sections,ended:null,early:false};
  mockStore.active=exam;mockHistoryId=null;
  if(!saveMockStore()){mockStore.active=null;alert(mockStorageError);return}
  go('mock');
}
function mockActiveSection(){return mockStore.active?.sections[mockStore.active.index]}
function mockSectionMinutes(exam,s){const spec=MOCK_SUBJECTS.find(x=>x.subject===s.subject);return s.minutes??(exam.timing==='official'?spec.minutes:spec.practiceMinutes)}
function mockRemaining(section=mockActiveSection()){return section?.deadline?Math.max(0,Math.ceil((section.deadline-Date.now())/1000)):0}
function mockClock(seconds){return `${Math.floor(seconds/3600).toString().padStart(2,'0')}:${Math.floor(seconds%3600/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`}
function mockStartSection(){
  const exam=mockStore.active,s=mockActiveSection();if(!s||s.status!=='ready')return;
  s.started=new Date().toISOString();s.deadline=Date.now()+mockSectionMinutes(exam,s)*60000;s.status='running';
  saveMockStore();renderMockExam();
}
function mockPick(originalIndex){
  const s=mockActiveSection();if(!s||s.status!=='running')return;
  if(mockRemaining(s)===0){mockSubmitSection(true);return}
  const id=s.ids[s.position],q=bank.questions.find(q=>q.id===id);
  if(!q||!Number.isInteger(originalIndex)||!q.choices[originalIndex])return;
  s.answers[id]={selected:originalIndex,time:new Date().toISOString()};saveMockStore();renderMockExam();
}
function mockClearAnswer(){const s=mockActiveSection();if(!s||s.status!=='running')return;if(!mockRemaining(s)){mockSubmitSection(true);return}delete s.answers[s.ids[s.position]];saveMockStore();renderMockExam()}
function mockMove(position){const s=mockActiveSection();if(!s||s.status!=='running')return;if(!mockRemaining(s)){mockSubmitSection(true);return}if(!Number.isInteger(position)||position<0||position>=s.ids.length)return;s.position=position;saveMockStore();renderMockExam();if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>document.querySelector('#mock-question')?.scrollIntoView({block:'start'}))}
function mockFlag(){const s=mockActiveSection();if(!s||s.status!=='running')return;const id=s.ids[s.position];s.flags=s.flags.includes(id)?s.flags.filter(x=>x!==id):[...s.flags,id];saveMockStore();renderMockExam()}
function mockSectionResult(s){
  let correct=0,answered=0;
  for(const id of s.ids){const q=bank.questions.find(q=>q.id===id),a=s.answers[id];if(a){answered++;if(q?.acceptedAnswers.includes(a.selected))correct++}}
  const spec=MOCK_SUBJECTS.find(x=>x.subject===s.subject),points=correct/s.ids.length*spec.raw;
  return {subject:s.subject,total:s.ids.length,answered,correct,wrong:answered-correct,blank:s.ids.length-answered,points,max:spec.raw,weighted:points*spec.weight,weightedMax:spec.raw*spec.weight};
}
function mockCommitSection(exam,s){
  if(s.status!=='submitted')return;
  const roundId=exam.id+':'+s.subject;let changed=false;
  for(const id of s.ids){
    const a=s.answers[id],q=bank.questions.find(q=>q.id===id);
    if(!a||!q||data.attempts.some(x=>x.roundId===roundId&&x.id===id))continue;
    data.attempts.push({id,selected:a.selected,correct:q.acceptedAnswers.includes(a.selected),time:a.time,roundId,choiceOrder:[...s.orders[id]],source:'mock-exam',examId:exam.id});changed=true;
  }
  if(changed){data.attempts.sort((a,b)=>(Date.parse(a.time)||0)-(Date.parse(b.time)||0));save()}
}
function mockSubmitSection(automatic=false,quiet=false){
  const exam=mockStore.active,s=mockActiveSection();if(!exam||!s||s.status!=='running')return;
  const blanks=s.ids.length-Object.keys(s.answers).length;
  if(!automatic&&!confirm(`確定交卷「${s.subject}」？${blanks?`還有 ${blanks} 題未作答，未作答以 0 分計算。`:'交卷後不能改答案。'}`))return;
  s.status='submitted';s.automatic=automatic;s.submitted=new Date().toISOString();saveMockStore();mockCommitSection(exam,s);
  if(!quiet&&tab==='mock')renderMockExam();
}
function mockNextSection(){
  const exam=mockStore.active,s=mockActiveSection();if(!exam||s?.status!=='submitted')return;
  if(exam.index===exam.sections.length-1){mockFinishExam(false);return}
  exam.index++;saveMockStore();renderMockExam();
}
function mockFinishExam(early=true){
  const exam=mockStore.active;if(!exam)return;
  if(early&&!confirm('確定提前結束整場模考？已選答案會交卷，尚未考的科目及空白題以 0 分計算。'))return;
  for(const s of exam.sections){if(s.status!=='submitted'){s.status='submitted';s.submitted=new Date().toISOString()}mockCommitSection(exam,s)}
  exam.ended=new Date().toISOString();exam.early=early;
  if(!mockStore.history.some(x=>x.id===exam.id))mockStore.history.unshift(exam);
  mockStore.active=null;mockHistoryId=exam.id;saveMockStore();renderMockExam();
}
function mockTick(){
  const s=mockActiveSection();if(s?.status!=='running')return;
  const remaining=mockRemaining(s),clock=document.querySelector('#mock-clock');if(clock)clock.textContent=mockClock(remaining);
  if(!remaining)mockSubmitSection(true);
}
function mockShowHistory(id){mockHistoryId=id;mockReviewSection=0;mockReviewFilter='wrong';go('mock')}
function mockReviewSelect(index,filter=mockReviewFilter){mockReviewSection=index;mockReviewFilter=filter;renderMockExam()}
function mockBackup(){download('immigration-mock-exams-backup.json',{format:MOCK_KEY,...mockStore})}
function mockHubHtml(){
  const years=mockYears();
  return `<section class="panel mock-intro"><h2>三等移民行政 · 六科模擬考</h2><p>六科共 <strong>155 題</strong>正式歷屆選擇題；按實際科目順序逐科作答，交卷前可改答案、標記待檢查，交卷後才看答案與解析。</p><p class="notice">目前模擬<strong>選擇題部分</strong>，不含作文、申論與翻譯。六科選擇題對筆試加權總分最多貢獻 <strong>47 分</strong>，不能將本次正確率當作完整筆試分數。</p><div class="controls"><label>出卷方式 <select id="mock-year" aria-label="模考出卷方式"><option value="random">隨機年度組卷（每科一份完整三等卷）</option>${years.map(y=>`<option value="${y}">${y} 年六科原卷</option>`).join('')}</select></label><label>計時方式 <select id="mock-timing" aria-label="模考計時方式"><option value="official">正式整科時限（原卷含非選擇題的時間）</option><option value="practice">選擇題訓練時限（本站自訂）</option></select></label></div><button class="primary" onclick="startMockExam(document.querySelector('#mock-year').value,document.querySelector('#mock-timing').value)">建立六科模擬考</button><p class="muted">隨機模式只使用三等完整原卷，保留題號、題組順序與完整閱讀文章；選項會在不影響題意時重新排列。每科之間可休息；一科開始後，離開頁面或關閉瀏覽器也不會暫停倒數。</p>${mockSpecsHtml()}<p class="muted">正式整科時限依 <a href="${MOCK_SCHEDULE_URL}" target="_blank" rel="noopener">115 年考選部移民三等日程</a>；不表示選擇題單獨需要用完該時間。舊題答案依原年度法規。</p></section>`;
}
function mockSpecsHtml(){return `<div class="mock-table-wrap"><table class="mock-table"><caption>六科選擇題題數、配分與計時（分鐘）</caption><thead><tr><th>科目</th><th>題數</th><th>選擇滿分</th><th>正式整科／訓練</th></tr></thead><tbody>${MOCK_SUBJECTS.map(s=>`<tr><th>${s.subject}</th><td>${s.count}</td><td>${s.raw}</td><td>${s.minutes}／${s.practiceMinutes}</td></tr>`).join('')}</tbody></table></div>`}
function mockOverviewHtml(exam){
  const s=exam.sections[exam.index],done=exam.sections.filter(x=>x.status==='submitted').length;
  return `<section class="panel"><h2>六科模擬考 · 已交卷 ${done}／6 科</h2><p>${exam.timing==='official'?'正式整科時限':'本站選擇題訓練時限'}｜${exam.sourceYear==='random'?'各科隨機年度原卷':escapeHtml(exam.sourceYear)+' 年原卷'}</p><div class="mock-stages">${exam.sections.map((x,i)=>`<span class="tag ${i===exam.index?'mock-current':''}">${i+1}. ${escapeHtml(x.subject)} · ${x.status==='submitted'?'已交卷':x.status==='running'?'作答中':'未開始'}</span>`).join('')}</div>${s.status==='ready'?`<h3>準備開始：${escapeHtml(s.subject)}</h3><p>${s.year} 年三等原卷 · ${s.ids.length} 題。按下開始後才開始計時。</p><button class="primary" onclick="mockStartSection()">開始本科 · ${exam.timing==='official'?MOCK_SUBJECTS[exam.index].minutes:MOCK_SUBJECTS[exam.index].practiceMinutes} 分鐘</button>`:''}<div class="actions"><button onclick="mockBackup()">匯出模考備份</button><button onclick="mockFinishExam()">提前結束整場並評分</button></div><p class="muted">模考進度、標記及成績單保存在本機；已交卷的作答會納入每日／各科練習紀錄，並沿用既有帳號同步作答。空白題不增加已練題數。</p></section>`;
}
function mockQuestionHtml(exam,s){
  const q=bank.questions.find(q=>q.id===s.ids[s.position]);if(!q)return '<section class="panel notice">題庫已變動，無法顯示本題。請先匯出模考備份。</section>';
  const a=s.answers[q.id],order=s.orders[q.id];
  return `<section class="panel mock-timer" aria-label="本科模考進度"><strong>${escapeHtml(s.subject)} · 第 ${s.position+1}／${s.ids.length} 題</strong><span>剩餘 <b id="mock-clock" role="timer">${mockClock(mockRemaining(s))}</b></span><small>已答 ${Object.keys(s.answers).length}／${s.ids.length} · 待檢查 ${s.flags.length}</small></section><section class="panel mock-question" id="mock-question"><div class="actions"><button aria-pressed="${s.flags.includes(q.id)}" onclick="mockFlag()">${s.flags.includes(q.id)?'已標記待檢查':'標記待檢查'}</button><button ${!a?'disabled':''} onclick="mockClearAnswer()">清除此題答案</button></div>${q.passage?`<section class="reading-passage"><div class="reading-tools"><strong>完整共用文章</strong><a href="#mock-options">跳至選項</a></div><details open><summary>展開／收合文章</summary><div class="reading-text" tabindex="0" role="region" aria-label="模考閱讀文章">${escapeHtml(q.passage)}</div></details></section>`:''}<div class="question" id="mock-options">${escapeHtml(q.question||`請依共用文章選出第 ${q.number} 題空格的答案。`)}</div><p class="question-source">原題出處：【${escapeHtml(label(q))}】</p>${order.map((i,n)=>`<button class="choice ${a?.selected===i?'chosen':''}" aria-pressed="${a?.selected===i}" aria-label="模考選項 ${'ABCD'[n]}：${escapeHtml(q.choices[i])}" onclick="mockPick(${i})"><span class="choice-letter">${'ABCD'[n]}.</span> ${escapeHtml(q.choices[i])}</button>`).join('')}<div class="mock-answer-actions"><button ${s.position===0?'disabled':''} onclick="mockMove(${s.position-1})">上一題</button><button class="primary" ${s.position===s.ids.length-1?'disabled':''} onclick="mockMove(${s.position+1})">下一題</button><button onclick="mockSubmitSection()">交卷本科</button></div></section><section class="panel"><details><summary>答題卡 · 選題／檢查空白與標記</summary><p class="muted">● 已作答　? 待檢查　空白為未作答</p><div class="mock-answer-grid">${s.ids.map((id,i)=>`<button class="${i===s.position?'active':''}" aria-label="跳至第${i+1}題${s.answers[id]?'已作答':'未作答'}${s.flags.includes(id)?'待檢查':''}" onclick="mockMove(${i})">${i+1}${s.answers[id]?' ●':''}${s.flags.includes(id)?' ?':''}</button>`).join('')}</div></details></section>`;
}
function mockResultTableHtml(sections){
  return mockResultRowsHtml(sections.map(mockSectionResult));
}
function mockResultRowsHtml(rows,caption='本次模考選擇題成績（未作答以 0 分計）'){
  const weighted=rows.reduce((n,r)=>n+r.weighted,0),max=rows.reduce((n,r)=>n+r.weightedMax,0);
  return `<div class="mock-table-wrap"><table class="mock-table"><caption>${escapeHtml(caption)}</caption><thead><tr><th>科目</th><th>對／錯／空白</th><th>正確率</th><th>選擇得分</th><th>筆試加權貢獻</th></tr></thead><tbody>${rows.map(r=>`<tr><th>${escapeHtml(r.subject)}</th><td>${r.correct}／${r.wrong}／${r.blank}</td><td>${(r.correct/r.total*100).toFixed(1)}%</td><td>${r.points.toFixed(1)}／${r.max}</td><td>${r.weighted.toFixed(2)}／${r.weightedMax}</td></tr>`).join('')}</tbody></table></div><p><strong>選擇題加權得分：${weighted.toFixed(2)}／${max} 分</strong></p><p class="muted">此為已交卷科目的選擇題貢獻，尚不含作文、申論與翻譯；不判定完整筆試及格或錄取。</p>`;
}
function mockExplanationHtml(q,order){
  const e=typeof EXPLANATIONS!=='undefined'?EXPLANATIONS[q.id]:null;
  if(!e)return '<p class="muted">逐項解析載入中，稍後重新開啟此頁即可查看。</p>';
  return `<section class="keypoint"><h3>題目要點與逐項解析</h3>${e.warning?`<p class="explanation-warning">${escapeHtml(e.warning)}</p>`:''}<p>${escapeHtml(e.summary)}</p>${order.map((i,n)=>`<div class="option-reason"><b>${'ABCD'[n]}${q.acceptedAnswers.includes(i)?' · 官方答案':''}</b><p>${escapeHtml(e.options[i])}</p></div>`).join('')}<p class="muted">整理依據：${escapeHtml(e.basis)}。本站整理，非官方解析；依原考年版本。</p></section>`;
}
function mockReviewHtml(exam,sections){
  const index=Math.min(mockReviewSection,sections.length-1),s=sections[index];if(!s)return '';
  const qs=s.ids.map(id=>bank.questions.find(q=>q.id===id)).filter(Boolean).filter(q=>mockReviewFilter==='all'||!s.answers[q.id]||!q.acceptedAnswers.includes(s.answers[q.id].selected));
  return `<section class="panel"><h2>交卷後檢討</h2><div class="controls"><label>科目 <select aria-label="模考檢討科目" onchange="mockReviewSelect(Number(this.value))">${sections.map((x,i)=>`<option value="${i}" ${i===index?'selected':''}>${escapeHtml(x.subject)}</option>`).join('')}</select></label><label>題目 <select aria-label="模考檢討範圍" onchange="mockReviewSelect(${index},this.value)"><option value="wrong" ${mockReviewFilter==='wrong'?'selected':''}>錯題與空白</option><option value="all" ${mockReviewFilter==='all'?'selected':''}>全部題目</option></select></label></div>${qs.length?qs.map(q=>{const a=s.answers[q.id],order=s.orders[q.id],letter=i=>'ABCD'[order.indexOf(i)];return `<details class="mock-review-item"><summary>原題第 ${q.number} 題 · ${!a?'未作答':q.acceptedAnswers.includes(a.selected)?'答對':'答錯'}${s.flags.includes(q.id)?' · 曾標記待檢查':''}</summary>${q.passage?`<details><summary>完整共用文章</summary><div class="reading-passage">${escapeHtml(q.passage)}</div></details>`:''}<p class="question">${escapeHtml(q.question)}</p><p class="question-source">${escapeHtml(label(q))}</p>${order.map((i,n)=>`<p>${'ABCD'[n]}. ${escapeHtml(q.choices[i])}</p>`).join('')}<p class="feedback">你的答案：${a?letter(a.selected):'空白'}；官方答案：${q.allCredit?'一律給分':q.acceptedAnswers.map(letter).join(' 或 ')}</p>${mockExplanationHtml(q,order)}<button onclick="toggleFavorite('${q.id}')">${data.favorites?.includes(q.id)?'★ 已收藏':'☆ 收藏這題'}</button></details>`}).join(''):'<p>本科全部答對，可切換「全部題目」查看解析。</p>'}</section>`;
}
function renderMockExam(){
  const exam=mockStore.active;
  if(exam){
    for(const s of exam.sections)mockCommitSection(exam,s);
    const s=mockActiveSection();
    if(s.status==='running'&&!mockRemaining(s)){mockSubmitSection(true,true)}
    const submitted=exam.sections.filter(x=>x.status==='submitted');
    root(s.status==='running'?mockQuestionHtml(exam,s)+`<details class="panel"><summary>六科進度、備份與提前交卷</summary>${mockOverviewHtml(exam)}</details>`:mockOverviewHtml(exam)+(s.status==='submitted'?`<section class="panel"><h2>${escapeHtml(s.subject)} 已交卷${s.automatic?' · 時間到自動交卷':''}</h2>${mockResultTableHtml([s])}<button class="primary" onclick="mockNextSection()">${exam.index===5?'完成六科，查看成績單':'前往下一科（尚不計時）'}</button></section>`:'')+(submitted.length?mockReviewHtml(exam,submitted):''));
  }else{
    const result=mockStore.history.find(x=>x.id===mockHistoryId);
    if(result)for(const s of result.sections)mockCommitSection(result,s);
    root((result?`<section class="panel"><h2>六科模擬考成績單${result.early?' · 提前交卷':''}</h2><p>${escapeHtml(practiceDateFormat.format(new Date(result.ended)))}｜${result.timing==='official'?'正式整科時限':'自訂選擇題時限'}</p>${mockResultTableHtml(result.sections)}<div class="actions"><button onclick="mockHistoryId=null;renderMockExam()">返回模考入口</button><button onclick="mockBackup()">匯出模考紀錄</button></div></section>${mockReviewHtml(result,result.sections)}`:mockHubHtml())+mockHistoryHtml());
  }
  if(mockStorageError)content.insertAdjacentHTML('afterbegin',`<p class="notice" role="alert">${escapeHtml(mockStorageError)}</p>`);
}
function mockHistoryHtml(){return mockStore.history.length?`<section class="panel"><h2>歷次模考</h2>${mockStore.history.map(x=>{const score=x.sections.reduce((n,s)=>n+mockSectionResult(s).weighted,0);return `<div class="listitem"><p>${escapeHtml(practiceDateFormat.format(new Date(x.ended)))} · 選擇題 ${score.toFixed(2)}／47 分${x.early?' · 提前交卷':''}</p><button onclick="mockShowHistory('${escapeHtml(x.id)}')">查看六科成績與解析</button></div>`}).join('')}</section>`:''}
const practiceGoBeforeMock=go;
go=function(destination){if(destination==='mock'){tab='mock';renderMockExam()}else practiceGoBeforeMock(destination)};
const homeBeforeMock=home;
home=function(){homeBeforeMock();const target=content.querySelector?.('.quest-main')||content;target.insertAdjacentHTML('afterbegin',`<section class="panel mock-entry"><h2>六科模擬考</h2><p>六科約50題 · 三次合併成績 · 保留完整155題</p><button class="primary" onclick="go('mock')">${mockStore.active?'繼續六科模擬考':'進入六科模擬考'}</button></section>`)};
if(typeof window!=='undefined'){window.addEventListener('focus',mockTick);document.addEventListener('visibilitychange',()=>{if(!document.hidden)mockTick()});if(typeof setInterval==='function')setInterval(mockTick,1000)}
if(bank.questions.length)go(tab);
