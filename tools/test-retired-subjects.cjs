const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..'),bank=JSON.parse(fs.readFileSync(path.join(root,'data/bank.json'),'utf8'));
const retired=['moex-111-631-0602-001','moex-101-501-0308-001'];
assert(retired.every(id=>!bank.questions.some(q=>q.id===id)));
assert.deepEqual([...new Set(bank.questions.map(q=>q.subject))].sort(),['國文','法學知識與英文','外國文（英文）','行政法','入出國及移民法規','移民執法與刑事法'].sort());
const kept=bank.questions.slice(0,2).map(q=>q.id),storage=new Map(),content={innerHTML:'',insertAdjacentHTML:(p,h)=>content.innerHTML+=h};
const ctx=vm.createContext({document:{querySelector:s=>s==='#content'?content:{textContent:''},querySelectorAll:()=>[]},fetch:async()=>({ok:true,json:async()=>bank}),localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},confirm:()=>true,alert:m=>{throw Error(m)},console});
ctx.fixture={retired,kept};
for(const file of ['app-v2.js','practice.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
(async()=>{
 await vm.runInContext('init()',ctx);
 vm.runInContext(`
 data={attempts:[{id:fixture.retired[0],roundId:'saved',selected:0,correct:false},{id:fixture.kept[0],roundId:'saved',selected:0,correct:true}],notes:{[fixture.retired[0]]:'舊筆記',[fixture.kept[0]]:'保留筆記'},favorites:[fixture.retired[0],fixture.kept[0]],sessions:[],profile:{},activeRound:{id:'saved',subject:'全題庫智慧練習',queue:[fixture.retired[0],fixture.kept[0],fixture.retired[1],fixture.kept[1]],index:2}};
 const before=JSON.stringify({attempts:data.attempts,notes:data.notes,favorites:data.favorites});
 quiz();
 if(current.id!==fixture.kept[1]||data.activeRound.queue.length!==2||data.activeRound.index!==1)throw Error('Mixed saved round did not continue at the next retained question');
 if(bankProgress().done!==1)throw Error('Retired attempt included in current progress');
 if(JSON.stringify({attempts:data.attempts,notes:data.notes,favorites:data.favorites})!==before)throw Error('Saved practice records changed');
 pick(current.acceptedAnswers[0]);submitAnswer();nextQuestion();quiz();
 if(data.activeRound||bankProgress().done!==2)throw Error('Pruned round did not finish');
 data.activeRound={id:'all-retired',subject:'國土安全與移民政策',queue:fixture.retired,index:0};
 quiz();
 if(data.activeRound||content.innerHTML.includes('NaN')||!content.innerHTML.includes('原有作答紀錄已保留'))throw Error('All-retired round failed to close safely');
 if(data.attempts.length!==3||data.notes[fixture.retired[0]]!=='舊筆記'||!data.favorites.includes(fixture.retired[0]))throw Error('Archived records not preserved');
 home();library();
 if(content.innerHTML.includes('國土安全與移民政策')||content.innerHTML.includes('國際公法與移民政策'))throw Error('Retired subject still offered');
 `,ctx);
 console.log('PASS: retired subjects excluded; mixed and fully retired saved rounds recover; attempts, notes and favorites remain intact.');
})().catch(error=>{console.error(error);process.exit(1)});
