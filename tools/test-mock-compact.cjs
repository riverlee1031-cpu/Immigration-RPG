'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),bank=JSON.parse(fs.readFileSync(path.join(root,'data/bank.json'),'utf8')),storage=new Map();
function makeContext(){
  const content={innerHTML:'',querySelector:()=>null,insertAdjacentHTML(position,html){this.innerHTML=position==='afterbegin'?html+this.innerHTML:this.innerHTML+html}};
  const ctx=vm.createContext({console,document:{querySelector:s=>s==='#content'?content:{textContent:''},querySelectorAll:()=>[]},fetch:async()=>({ok:true,json:async()=>bank}),localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},confirm:()=>true,alert:m=>{throw Error(m)}});
  for(const file of ['app-v2.js','practice.js','mock-exam.js','mock-compact.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  return ctx;
}
(async()=>{
  let ctx=makeContext();await vm.runInContext('init()',ctx);
  vm.runInContext(`
    ensureProgress();
    data.attempts=[{id:bank.questions[0].id,selected:0,correct:false,time:'2026-12-01T00:00:00Z'}];
    data.notes={[bank.questions[0].id]:'舊筆記'};data.favorites=[bank.questions[0].id];
    data.activeRound={id:'old-round',subject:'國文',queue:[bank.questions[0].id],index:0};save();
    // An existing full exam has no format/cycle metadata and must remain untouched.
    startMockExam('115','practice');mockFinishExam(true);
    globalThis.oldHistory=JSON.stringify(mockStore.history[0]);
    const gapIds=['moex-105-801-0407-040','moex-105-801-0407-041'];
    if(new Set(gapIds.map(id=>mockQuestionSignature(bank.questions.find(q=>q.id===id)))).size!==2)throw Error('Different cloze gaps treated as duplicate questions');
    const scarce=bank.questions[0];
    if(mockCompactSelect([[scarce]],1,new Set([mockQuestionSignature(scarce)])).length!==1)throw Error('Scarce pool cannot fall back to a repeat');
    globalThis.previousKeys=new Set();globalThis.cycleId=null;
    for(let round=1;round<=3;round++){
      startMockExam('random','practice','compact');const exam=mockStore.active;
      if(!exam||exam.sections.length!==6||exam.cycleNumber!==round)throw Error('Compact creation or cycle progression');
      if(cycleId&&cycleId!==exam.cycleId)throw Error('Three exams split across cycles');cycleId=exam.cycleId;
      const all=exam.sections.flatMap(s=>s.ids),keys=all.map(id=>mockQuestionSignature(bank.questions.find(q=>q.id===id)));
      if(all.length<46||all.length>54||new Set(keys).size!==keys.length||keys.some(key=>previousKeys.has(key))||exam.repeated!==0)throw Error('Approximate fifty or three-exam deduplication '+JSON.stringify({round,total:all.length,unique:new Set(keys).size,previous:keys.filter(key=>previousKeys.has(key)).length,repeated:exam.repeated,subjects:exam.sections.map(s=>[s.subject,s.ids.length])}));
      keys.forEach(key=>previousKeys.add(key));
      for(const s of exam.sections){
        if(!s.ids.length||s.ids.some(id=>bank.questions.find(q=>q.id===id).grade!=='三等'))throw Error('Missing subject or wrong grade');
        const picked=s.ids.map(id=>bank.questions.find(q=>q.id===id));
        for(const q of picked.filter(q=>q.passage)){
          const full=bank.questions.filter(z=>z.paperId===q.paperId&&z.subject===q.subject&&z.passage===q.passage);
          if(full.some(z=>!s.ids.includes(z.id)))throw Error('Reading group split');
        }
        if(s.subject==='外國文（英文）'&&!picked.some(q=>q.passage))throw Error('Foreign reading omitted');
        if(s.subject==='法學知識與英文'&&(!picked.some(q=>q.number<=30)||!picked.some(q=>q.number>30)))throw Error('Common law/English balance');
        mockStartSection();
        if(Math.abs(mockRemaining()-s.minutes*60)>1)throw Error('Scaled timer');
        // Each round has a different score: check aggregate by actual question counts.
        picked.forEach((q,i)=>{if(round!==3||i!==0){s.answers[q.id]={selected:i%round===0?q.acceptedAnswers[0]:q.choices.findIndex((_,j)=>!q.acceptedAnswers.includes(j)),time:new Date().toISOString()}}});
        mockSubmitSection();mockNextSection();
      }
      if(mockStore.active)throw Error('Exam did not finish');
      if(round<3&&content.innerHTML.includes('三次合併成績：各科平均正確率與換算分數'))throw Error('Incomplete group published as three exams');
    }
    const completed=mockCompactCycle(cycleId).completed;
    if(completed.length!==3||!content.innerHTML.includes('三次合併成績：各科平均正確率與換算分數'))throw Error('Three-exam report missing');
    for(const r of mockCompactAggregate(completed)){
      const sections=completed.map(e=>e.sections.find(s=>s.subject===r.subject));
      const total=sections.reduce((n,s)=>n+s.ids.length,0),correct=sections.reduce((n,s)=>n+mockSectionResult(s).correct,0);
      if(r.total!==total||r.correct!==correct||Math.abs(r.points-correct/total*r.max)>1e-9)throw Error('Pooled per-subject score');
    }
    const fixture=completed.slice(0,2).map(e=>JSON.parse(JSON.stringify(e)));
    fixture[0].sections[0].ids=fixture[0].sections[0].ids.slice(0,1);
    fixture[0].sections[0].answers={[fixture[0].sections[0].ids[0]]:{selected:bank.questions.find(q=>q.id===fixture[0].sections[0].ids[0]).acceptedAnswers[0]}};
    fixture[1].sections[0].answers={};
    const pooled=mockCompactAggregate(fixture)[0];
    if(Math.abs(pooled.points-20/(1+fixture[1].sections[0].ids.length))>1e-9)throw Error('Naive percentage averaging instead of weighted counts');
    if(JSON.stringify(mockStore.history.at(-1))!==oldHistory||data.notes[bank.questions[0].id]!=='舊筆記'||data.favorites.length!==1||data.activeRound.id!=='old-round')throw Error('Original records changed');
    const totalBefore=data.attempts.length;mockShowHistory(completed[0].id);mockShowHistory(completed[0].id);
    if(data.attempts.length!==totalBefore)throw Error('Aggregate review duplicated attempts');
    startMockExam('random','practice','compact');
    if(mockStore.active.cycleNumber!==1||mockStore.active.cycleId===cycleId)throw Error('Fourth exam did not start new group');
    globalThis.nextCycle=mockStore.active.cycleId;mockStartSection();
    const active=mockActiveSection();mockPick(bank.questions.find(q=>q.id===active.ids[0]).acceptedAnswers[0]);mockFlag();
  `,ctx);
  ctx=makeContext();await vm.runInContext('init()',ctx);
  vm.runInContext(`
    if(mockStore.active?.format!=='compact'||mockStore.active.cycleNumber!==1||!Object.keys(mockActiveSection().answers).length||!mockActiveSection().flags.length)throw Error('Compact draft lost on reload');
    const currentCycle=mockStore.active.cycleId;mockFinishExam(true);startMockExam('random','practice','compact');
    if(mockStore.active.cycleId!==currentCycle||mockStore.active.cycleNumber!==1)throw Error('Early exam advanced cycle');
    mockFinishExam(true);startMockExam('115','official','full');
    if(mockStore.active.sections.reduce((n,s)=>n+s.ids.length,0)!==155)throw Error('Full mode removed');
    if(mockStore.history.filter(x=>x.format==='compact'&&!x.early).length!==3)throw Error('Compact history lost');
  `,ctx);
  console.log('PASS: ~50 questions and all six subjects, complete reading groups, law/English coverage, no duplicates within/across three exams, scaled timers, pooled actual-count scores, three-exam report, new-cycle and early-exam rules, reload, original history and full 155-question mode.');
})().catch(e=>{console.error(e);process.exitCode=1});
