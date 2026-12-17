'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),bank=JSON.parse(fs.readFileSync(path.join(root,'data/bank.json'),'utf8'));
const storage=new Map();
function context(){
  const content={innerHTML:'',querySelector:()=>null,insertAdjacentHTML(position,html){this.innerHTML=position==='afterbegin'?html+this.innerHTML:this.innerHTML+html}};
  const ctx=vm.createContext({console,__now:Date.parse('2026-12-17T01:00:00Z'),document:{querySelector:s=>s==='#content'?content:{textContent:''},querySelectorAll:()=>[]},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},fetch:async()=>({ok:true,json:async()=>bank}),confirm:()=>true,alert:()=>{}});
  vm.runInContext('const RealDate=Date;Date=class extends RealDate{constructor(...args){super(...(args.length?args:[__now]))}static now(){return __now}}',ctx);
  for(const file of ['app-v2.js','practice.js','mock-exam.js','mock-compact.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  return ctx;
}
function run(ctx,source){return vm.runInContext(source,ctx)}
(async()=>{
  let ctx=context();await run(ctx,'init()');
  run(ctx,`
    ensureProgress();
    data.attempts=[{id:bank.questions[0].id,selected:0,correct:false,time:'2026-12-16T01:00:00Z'}];
    data.favorites=[bank.questions[0].id];data.notes={[bank.questions[0].id]:'保留舊筆記'};
    data.activeRound={id:'ordinary-round',subject:'國文',queue:[bank.questions[0].id],index:0};save();
    globalThis.originalProgress=JSON.stringify(data);
    startMockExam('115','official');
    if(mockStore.active.sections.length!==6||mockStore.active.sections.reduce((n,s)=>n+s.ids.length,0)!==155)throw Error('Six-paper construction');
    if(JSON.stringify(data)!==originalProgress)throw Error('Creating exam changed practice records');
    for(const s of mockStore.active.sections){
      const qs=s.ids.map(id=>bank.questions.find(q=>q.id===id));
      if(new Set(qs.map(q=>q.paperId)).size!==1||qs.some(q=>q.grade!=='三等'||q.rocYear!==115)||qs.some((q,i)=>i&&q.number<=qs[i-1].number))throw Error('Paper integrity, grade or reading order');
    }
    mockStartSection();
    if(mockRemaining()!==7200)throw Error('Official timer');
    const s=mockActiveSection(),q=bank.questions.find(q=>q.id===s.ids[0]);
    globalThis.firstMockId=q.id;
    mockPick(q.acceptedAnswers[0]);
    if(data.attempts.length!==1||content.innerHTML.includes('官方答案')||content.innerHTML.includes('逐項解析'))throw Error('Answer leaked or draft counted');
    const order=JSON.stringify(s.orders[q.id]);
    mockPick(q.choices.findIndex((_,i)=>!q.acceptedAnswers.includes(i)));
    mockFlag();mockMove(1);mockMove(0);
    if(JSON.stringify(s.orders[q.id])!==order||s.flags.length!==1)throw Error('Order unstable or flag lost');
    const kept=JSON.parse(localStorage.getItem(MOCK_KEY));
    if(kept.active.sections[0].answers[q.id].selected!==s.answers[q.id].selected)throw Error('Draft not saved');
  `);
  ctx=context();await run(ctx,'init()');
  run(ctx,`
    const s=mockActiveSection(),first=s.ids[0],before=s.answers[first].selected;
    if(!s.flags.includes(first)||s.status!=='running'||s.position!==0)throw Error('Reload did not resume draft');
    __now=s.deadline+1;mockPick(bank.questions.find(q=>q.id===first).acceptedAnswers[0]);
    if(s.status!=='submitted'||!s.automatic||s.answers[first].selected!==before)throw Error('Expired answer was accepted');
    if(data.attempts.length!==2||data.attempts.at(-1).correct!==false)throw Error('Timed auto-submit did not count final choice');
    renderMockExam();mockSubmitSection(true);renderMockExam();
    if(data.attempts.length!==2)throw Error('Resubmission counted twice');
    const result=mockSectionResult(s);
    if(result.wrong!==1||result.blank!==9||result.points!==0)throw Error('Wrong and blank grading');
    mockNextSection();__now+=24*3600000;mockTick();
    if(mockActiveSection().status!=='ready'||mockActiveSection().deadline!==null)throw Error('Break started next timer');
    mockFinishExam(true);
    if(mockStore.history.length!==1||mockStore.active||data.attempts.length!==2)throw Error('Early submission or blanks inflated practice');
    if(data.activeRound.id!=='ordinary-round'||data.favorites.length!==1||!Object.values(data.notes).includes('保留舊筆記'))throw Error('Existing progress changed');
    startMockExam('random','practice');
    if(mockStore.active.sections.some(s=>s.ids.length!==MOCK_SUBJECTS.find(x=>x.subject===s.subject).count))throw Error('Random full-paper counts');
    for(let subjectIndex=0;subjectIndex<6;subjectIndex++){
      mockStartSection();const section=mockActiveSection(),spec=MOCK_SUBJECTS[subjectIndex];
      if(mockRemaining()!==spec.practiceMinutes*60)throw Error('Training timer');
      for(let i=0;i<section.ids.length;i++){
        mockMove(i);const q=bank.questions.find(q=>q.id===section.ids[i]);mockPick(q.acceptedAnswers.at(-1));
      }
      mockSubmitSection();mockSubmitSection();
      const result=mockSectionResult(section);
      if(result.correct!==spec.count||result.blank||result.points!==spec.raw)throw Error('Multiple accepted answers or full-score grading');
      mockNextSection();
    }
    if(mockStore.active||mockStore.history.length!==2||data.attempts.length!==157)throw Error('Six-subject completion or duplicate attempt');
    const full=mockStore.history[0];
    if(full.sections.reduce((n,s)=>n+mockSectionResult(s).weighted,0)!==47)throw Error('Weighted maximum must be 47, not 100');
    if(!content.innerHTML.includes('47.00／47')||!content.innerHTML.includes('六科模擬考成績單'))throw Error('Result presentation');
    globalThis.completedId=full.id;
    mockShowHistory(full.id);mockShowHistory(full.id);
    if(data.attempts.length!==157||data.notes[bank.questions[0].id]!=='保留舊筆記')throw Error('History read inflated attempts or lost notes');
    const reference={question:'選項 (A) 或以上皆是',choices:['a','b','c','d'],passage:'',id:'meta'};
    if(mockOrder(reference).join()!=='0,1,2,3')throw Error('Referenced options shuffled unsafely');
    const daily=dailyPractice();
    if([...daily.values()].reduce((n,d)=>n+d.total,0)!==157)throw Error('Mock answers missing from daily progress');
  `);
  ctx=context();await run(ctx,'init()');
  run(ctx,`
    if(mockStore.history.length!==2||mockStore.active||data.attempts.length!==157)throw Error('Completed records lost on reload');
    const result=mockStore.history[0];mockShowHistory(result.id);
    if(!content.innerHTML.includes('47.00／47')||data.attempts.length!==157)throw Error('Reloaded result or idempotence');
  `);
  const index=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert(index.includes('data-tab="mock"')&&index.includes('mock-exam.js')&&index.includes('mock-exam.css'));
  console.log('PASS: six complete third-grade papers, 155 questions, stable reading groups/options, hidden feedback, editable persisted drafts, countdown across reload, timeout lock/auto-submit, between-subject breaks, early hand-in, 47-point weighted maximum, history, daily progress and existing-record preservation.');
})().catch(error=>{console.error(error);process.exitCode=1});
