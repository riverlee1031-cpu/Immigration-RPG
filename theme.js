'use strict';
const plainRoot=root;
const progressHome=home;
function playerStats(){const valid=new Set(bank.questions.map(q=>q.id));const xp=data.attempts.reduce((n,a)=>n+(valid.has(a.id)?a.correct?12:4:0),0);return {level:1+Math.floor(xp/120),xp:xp%120}}
function subjectTabs(){const selectedSubject=data.activeRound?.subject||subject;return `<div class="subject-navigation"><span class="prep-badge">♛ 三等移民行政<span>115年起新制</span></span><div class="subject-links" aria-label="六科切換">${SUBJECTS.map(s=>`<button class="${selectedSubject===s?'active':''}" onclick="chooseSubject('${s}')">${s==='外國文（英文）'?'外國文':s}<span class="subject-progress-count">已練 ${subjectStats(s).practiced} / ${subjectStats(s).total}</span></button>`).join('')}</div></div>`}
function chooseSubject(s){if(data.activeRound){startRound(s);return}subject=s;go('quiz')}
function questSidebar(){ensureProgress();const player=playerStats(),r=data.activeRound;const attempts=r?data.attempts.filter(a=>a.roundId===r.id):[];const correct=attempts.filter(a=>a.correct).length;return `<aside class="quest-sidebar" aria-label="學習角色與本輪紀錄"><section class="panel player-panel"><h2><span class="panel-icon">♟</span>我的角色</h2><div class="player-profile"><img src="assets/officer.png" alt="拿著護照的像素移民官" width="150" height="190"><div><strong class="player-level">LV. ${player.level}</strong><h3>${player.level<5?'見習移民官':player.level<12?'實習移民官':'資深學習者'}</h3><div class="bar" role="progressbar" aria-label="升級經驗值" aria-valuemin="0" aria-valuemax="120" aria-valuenow="${player.xp}"><div class="fill" style="width:${player.xp/120*100}%"></div></div><p class="xp-value">${player.xp} / 120 EXP</p></div></div></section><section class="panel round-panel"><h2><span class="panel-icon">▥</span>本輪戰況</h2>${r?`<div class="round-cells">${r.queue.map((id,i)=>{const a=attempts.find(a=>a.id===id);return `<div class="round-cell"><span class="${a?a.correct?'done-good':'done-bad':i===r.index?'current':''}" aria-label="第${i+1}題${a?a.correct?'答對':'答錯':'尚未作答'}">${a?a.correct?'✓':'×':''}</span><small>${i+1}</small></div>`}).join('')}</div><div class="round-score"><span>答對 <strong>${correct}</strong> 題</span><span>答錯 <strong class="bad-score">${attempts.length-correct}</strong> 題</span></div>`:'<p class="empty-round">選擇科目，開始今天的<br>10 題挑戰。</p>'}</section><section class="panel collection-panel"><h2><span class="panel-icon gold">★</span>我的收藏</h2><button class="collection-link" onclick="reviewFilter='favorites';go('mistakes')"><span class="book-icon">★</span><span><strong>${data.favorites.length}</strong> 題重點複習</span><span>›</span></button><button class="quiet-link" onclick="reviewFilter='frequent';go('mistakes')">查看常錯題 →</button></section></aside>`}
root=function(html){ensureProgress();html=html.replace('✅ 答對！','✅ 答對！ <span class="earned-xp">+12 EXP</span>').replace('❌ 答錯 官方答案','❌ 答錯 <span class="earned-xp">+4 EXP</span> 官方答案');plainRoot(`${subjectTabs()}<div class="quest-layout"><div class="quest-main">${html}</div>${questSidebar()}</div>`);document.body.dataset.view=tab;document.body.dataset.round=data.activeRound?'active':'idle';};
home=function(){progressHome();const main=content.querySelector('.quest-main');if(main)for(const child of [...content.children])if(!child.classList.contains('subject-navigation')&&!child.classList.contains('quest-layout'))main.appendChild(child)};
if(bank.questions.length)go(tab);

let displayedQuestionId;
const mobileRoot=root;
root=function(html){
  mobileRoot(html);
  if(typeof window==='undefined'||!window.matchMedia('(max-width:700px)').matches)return;
  const id=tab==='quiz'&&data.activeRound?current?.id:undefined;
  if(id&&id!==displayedQuestionId){
    requestAnimationFrame(()=>document.querySelector('.question-panel')?.scrollIntoView({block:'start'}));
  }
  displayedQuestionId=id;
};
