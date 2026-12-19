'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(x,n=2)=>x==null?'—':Number(x).toFixed(n), pad=n=>String(n).padStart(2,'0');
const paths={
 book:'M12 6C9 4 6 3 2 4v15q5-1 10 2 5-3 10-2V4q-5-1-10 2v15',
 code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16', flask:'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15q2-2 5 0t5 0',
 history:'M3 4v5h5M3 9a9 9 0 1 1 0 7M12 7v5l3 2',
 right:'M4 12h16m-6-6 6 6-6 6',left:'M20 12H4m6-6-6 6 6 6',up:'M12 17V3m-6 6 6-6 6 6M3 15v5h18v-5',
 down:'M12 3v13m-6-6 6 6 6-6M3 16v5h18v-5', drop:'M6 9l6 6 6-6',close:'M5 5l14 14M5 19 19 5',
 hint:'M9 21h6m-6-4q0-2-2-4a7 7 0 1 1 10 0q-2 2-2 4zM12 17v-6',
 check:'M4 12l5 5L20 6',reset:'M3 4v6h6M4 10a8.5 8.5 0 1 1 1 8',
 chart:'M3 3v18h18M6 15l5-6 4 3 6-8',table:'M3 4h18v16H3zM3 10h18M10 10v10M3 15h18',
 run:'M6 4l13 8-13 8z',target:'M21 11a9 9 0 1 1-8-8m3 8a4.1 4.1 0 1 1-3-3m-1 4 7-7m-2 2V4l3-2v3h3l-3 2z',
 copy:'M8 8h12v13H8zM4 16H3V3h12v1',info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.5',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',save:'M4 3h13l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',
 screen:'M2 4h20v13H2zM12 17v4M8 21h8',menu:'M3 6h18M3 12h18M3 18h18',arrow:'M7 17 17 7M7 7h10v10'
};
function ic(k,s=17){return `<svg width="${s}" height="${s}" aria-hidden="true" viewBox="0 0 24 24" fill="${k==='run'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`}
const logo=`<svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="11" fill="#087f73"/><path d="M8 28 16 15 22 23 32 9" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="31" cy="10" r="3.7" fill="#faba67"/><path d="M18 30h13" stroke="#7cdbbf" stroke-width="2.5" stroke-linecap="round"/></svg>`;
const btn=(id,title,ico='',cls='ghost',attrs='')=>`<button type="button" class="${cls}" data-act="${id}" ${attrs}>${ico?ic(ico):''}${title}</button>`;
const tool=(a,i,t)=>btn(a,'',i,'ico',`title="${t}" aria-label="${t}"`);
function format(s){return String(s).split(/([A-Za-z_][A-Za-z_0-9]*(?:\(\))?)/g).map((part,i)=>i%2?'<code>'+esc(part)+'</code>':esc(part)).join('')}
const now=()=>new Date(Date.now()+28800000).toISOString().slice(0,19).replace('T',' ')+' +08:00';
const saveFile=(name,blob)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)};
async function download(payload,name){saveFile(name+'.zip',await api('export',payload,true));toast('复现包已生成，请在浏览器下载中查看。')}
let to;
function toast(text){const n=$('#notice');n.textContent=text;n.className='on';clearTimeout(to);to=setTimeout(()=>n.className='',3600)}
function dialog(title,body){
 const d=$('#dialog');d.innerHTML=`<div class="dlghead"><h2>${esc(title)}</h2>${tool('close','close','关闭')}</div><div class="dlgbody">${body}</div>`;
 if(!d.open)d.showModal();d.scrollTop=0;
}
const tablesHTML=(headers,rows)=>`<div class="scroll"><table><thead><tr>${headers.map(x=>'<th>'+esc(x)+'</th>').join('')}</tr></thead><tbody>${rows.map(a=>'<tr>'+a.map(x=>'<td>'+esc(x??'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
let state={lesson:0,done:[],drafts:{},history:[],lab:[]};
try{Object.assign(state,JSON.parse(localStorage.getItem('zx.v5')||'{}'))}catch{}
function save(){try{localStorage.setItem('zx.v5',JSON.stringify(state))}catch{toast('浏览器没有保存空间，本次进度暂时只在当前页面保留。')}}
let page='class',slot=state.lesson,live=null,view='plot',busy=false,serial=0,hint=0;
const current=()=>slot===-1?freeBlocks:lessons[slot], lessonRound=id=>state.lessonRounds?.[id]??0, hist=()=>state.history.filter(h=>h.id===slot&&(h.round??0)===lessonRound(slot));
let firstRoute=true;
function setRoute(hash,replace=false){
 const path=location.pathname+location.search;
 if(location.hash!==hash){
  // 课内积木是临时视图。离开课堂后，从其他页面后退应看到课程目录。
  const transient=location.hash==='#class/build';
  if(transient&&hash==='#class'&&history.state?.inLesson){history.back();return}
  const inLesson=location.hash==='#class'&&hash==='#class/build';
  history[replace||firstRoute||transient?'replaceState':'pushState']({inLesson},'',path+hash)
 }
 firstRoute=false;
}
function returnClass(){
 if(state.preferWriting && page!=='class' || state.preferWriting && slot===-1){Writing.open();return}
 if(page==='class'&&slot>=0&&$('.lessonMain')){
  if(isKit())toggleBlockMode();
  window.scrollTo(0,0);return
 }
 go()
}
function renderHeader(build=false){
 const tabId=page==='class'&&slot===-1?'blocks':page;
 setRoute(page==='write'?'#write/'+(slot+1):build===true?'#class/build':'#'+tabId);
 $('#top').innerHTML=`<button class="brand" data-act="class">${logo}<b>知行 <span>ML</span></b></button><nav>${[['class','跟练课堂','code'],['blocks','积木编程','pieces'],['lab','参数实验室','flask'],['project','独立项目','target'],['records','实验记录','history']].map(([id,t,i])=>btn(id,t,i,(tabId===id||page==='write'&&id==='class')?'active':'')).join('')}</nav><div class="tools"><span class="online"><i></i>云端计算</span>${btn('manual','学习手册','book','outline')}</div>`;
}
function sidebar(){
 return `<div class="courseHead"><div class="row"><b>学习路线</b><span>${state.done.length} / ${lessons.length}</span></div><div class="blankTotal">空白复验 <b id="passCount">${TransferTest.count()}</b> / 19</div><div class="progress"><div style="width:${100*state.done.length/lessons.length}%"></div></div></div>${stages.map((name,j)=>`<div class="chapter"><h3>${name}</h3>${lessons.map((l,i)=>l.g===j?`<button data-act="go-${i}" class="lesson ${i===slot?'selected':''} ${state.done.includes(i)?'done':''}"><span>${state.done.includes(i)?ic('check',14):pad(i+1)}</span>${l.nav}<small class="stepCount">${Drill.done(i)?'':Drill.count(i)+'项'}</small>${i===slot?'<i></i>':''}</button>`:'').join('')}</div>`).join('')}`;
}
function go(i=state.lesson,build=false){
 if(i===-1){blockHome();return}
 state.preferWriting=false;page='class';slot=state.lesson=i;
 if(lessons[i].challenge||i===lessons.length-1){state.solo??={};state.solo[i]??=true}
 save();view='plot';hint=0;live=null;serial++;busy=false;renderHeader(build);
 const l=current(),code=state.drafts[i]??l.code;
 $('#page').innerHTML=`<aside>${sidebar()}</aside><main class="lessonMain"><div class="crumb"><div>${btn('route','学习路线','menu','mobileRoute')}<span>第 ${pad(i+1)} 课</span><em>/</em>${stages[l.g]}</div><div class="lessonTools">${btn('source','共水热液化 · 模拟数据','layers','source')}${btn('reset','初始化本课','reset','lessonReset')}</div></div><div id="resetNote" role="status" hidden></div>
 <h1>${l.title}</h1>${guideMarkup(i)}
 <div class="mission"><div class="missionLabel">${ic('target',19)}${missionName(i)}</div><div class="missionText">${format(taskInfo().task)}</div>${btn('help','看提示','hint','link')}</div>
 <section id="guidance" aria-label="下一步" aria-live="polite"></section>
 <section id="hints" hidden></section>
 <div class="duo">
 <section class="editor card">
 <div class="bar"><div class="codefile">${ic('code',19)}${l.file} </div><div class="icons">${btn('proEditor','全参数','layers','proEntry','title="调整代码中的模型参数"')}${btn('blockMode','积木拼搭','pieces','openPieces')}${btn('syntax','Python','info','syntaxBtn','title="课堂语法说明"')}${tool('copy','copy','复制代码')}</div></div>
 <div class="pad"><pre class="lines" aria-hidden="true"></pre><div class="layer"><pre id="paint" aria-hidden="true"></pre><textarea id="editor" aria-label="Python 代码编辑器" wrap="off" maxlength="6000" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea></div></div>
 <div class="runbar">${btn('run','运行代码','run','primary')}<span>Ctrl + Enter</span>${codeHelpLabel()}${btn('walk','逐行读代码','book','link')}</div>
 <div id="output" aria-live="polite"></div></section>
 <section class="card result"><div class="bar" id="resultbar"></div><div id="result"></div></section>
 </div>
 <div id="feedback" aria-live="polite"></div>
 <section class="card notes"><div class="tabrow">${btn('theory','原理说明','book','chosen')}${btn('trials','本课记录 ('+hist().length+')','history','') }${btn('zip','下载复现包','down','link')}</div><div id="below"></div></section>
 <footer>${btn('prev','上一课','left','outline',i===0?'disabled':'')}<span>课堂使用受限 Python 语法 · 本浏览器保存进度</span>${btn('next',(i===lessons.length-1?'去独立项目':'下一课')+ic('right'),'','outline')}</footer>
 </main>`;
 if($('aside .selected'))$('aside .selected').scrollIntoView({block:'nearest'});
 const ed=$('#editor');ed.value=code;ed.addEventListener ('input',changed);ed.addEventListener('scroll',sync);
 ed.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();runLesson()}if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();ed.setRangeText('    ',ed.selectionStart,ed.selectionEnd,'end');changed()}});
 paint();below();$('#below').hidden=true;output();result();window.scrollTo(0,0);
 kitState=null;Drill.header();Directions.start();if(build===true)connectBlocks(false);
 if((i===0&&code===l.code)||hist().some(r=>r.code===code))runLesson(true);
}
function hi(s){
 return s.split('\n').map(line=>{const reg=/#.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b\d*\.?\d+\b|[a-zA-Z_]\w*(?=\s*\()|\b(?:train_X|train_y|valid_X|valid_y|guess|cols|model|pred|actual|error)\b|[=+*/-]/g;
 let text='',n=0;for(const m of line.matchAll(reg)){const t=m[0];const cl=t[0]==='#'?'comment':/["']/.test(t)?'str':/^\d/.test(t)?'digit':/^[=+*/-]$/.test(t)?'op':line.slice(m.index+t.length).trimStart().startsWith('(')?'func':'var';text+=esc(line.slice(n,m.index))+`<span class="${cl}">${esc(t)}</span>`;n=m.index+t.length}return text+esc(line.slice(n))}).join('\n');
}
function sync(){const e=$('#editor');syncOverflow(e);$('.lines').style.transform=`translateY(-${e.scrollTop}px)`;$('#paint').style.transform=`translate(-${e.scrollLeft}px,-${e.scrollTop}px)`}
function paint(){const ed=$('#editor'),lines=ed.value.split('\n');$('.lines').textContent=lines.map((_,i)=>i+1).join('\n');$('#paint').innerHTML=hi(ed.value)+'\n ';$('.pad').style.setProperty('--n',Math.max(7,Math.min(14,lines.length)));sync()}
function changed(){
 clearLessonUndo();
 paint();state.drafts[slot]=$('#editor').value;save();serial++;busy=false;
 updateBlocksFromCode();
 const b=$('[data-act="run"]');b.disabled=false;b.innerHTML=ic('run')+'运行代码';
 $('#feedback').innerHTML='';output();Directions.change();if(live&&live.code!==$('#editor').value){$('#result').classList.add('stale');$('#resultbar .resultBadge').textContent='修改后请运行'}else result();
}
function output(error=''){
 const fresh=live&&live.code===$('#editor').value;
 $('#output').innerHTML=`<div class="outlabel"><i class="terminal">›_</i> ${error?'需要修正':fresh?'控制台输出':'控制台'} <small>${fresh&&!error?(live.demo?'初始示例':slot<0?'运行成功':live.passed?'本课完成':'已执行'):''}</small></div><pre class="${error?'error':''}">${esc(error||(fresh?(live.stdout||'运行成功。用 print(...) 可以显示数值。'):'点击「运行代码」查看输出'))}</pre>${fresh&&live.notes?.length?'<details class="fitNotes" open><summary>本轮训练提示 · '+live.notes.length+'</summary>'+live.notes.map(x=>'<div>'+esc(x)+'</div>').join('')+'</details>':''}`;
}
function delta(r,prev){
 const d=r.mae-prev.mae;
 return Math.abs(d)<1e-7?'与上次持平':`比上次${d>0?'多':'少'} ${num(Math.abs(d),3)}`;
}
async function runLesson(auto=false){
 if(busy)return;if(!auto)clearLessonUndo();const code=$('#editor').value,id=++serial,i=slot,b=$('[data-act="run"]');
 busy=true;b.disabled=true;b.textContent='运行中…';
 try{
 const trial_seed=auto?hist().findLast(a=>a.code===code)?.trial_seed:undefined;
 const data=await api('class',{code,trial_seed});if(id!==serial||page!=='class')return;
 const last=hist().at(-1),demo=auto&&!hist().some(a=>a.code===code);
 const r=live={...data,code,id:i,stamp:now(),demo};view='plot';
 const note=RunCompare.distanceNote(r);if(note)r.notes=[...(r.notes||[]),note];
 if(!auto){
  const {points,trace,wordValues,selected_inputs,proof,...item}=r;item.round=lessonRound(i);if(i>=6){item.scored=proof?.filter(p=>['r2_score','mean_absolute_error'].includes(p.kind)).map(p=>p.kind)||[]}if(i>=6&&state.solo?.[i])item.stepsHidden=true;state.history.push(item);if(i>=6)RunCompare.remember(item,r);state.history=state.history.slice(-240);
  if(i===-1){save();freeFeedback(r)}
  else{
  const wasExtra=isExtra(i),wasDeep=!!Drill.doc(i),before=Drill.progress(i,hist().slice(0,-1));
  const pass=Drill.grade(i,r,hist()),ok=pass===true;
  const basePass=r.basicPassed=item.basicPassed=!wasDeep&&!!Drill.doc(i);
  r.usedAssist=item.usedAssist=!wasDeep&&!!state.guided?.[i+'-'+Number(wasExtra)];
  r.passed=item.passed=ok;r.advanced=item.advanced=basePass||!wasExtra&&isExtra(i)||wasDeep&&Drill.progress(i)>before;
  if(r.advanced||ok){hint=0;$('#hints').hidden=true}
  if(ok&&!state.done.includes(slot))state.done.push(slot);save();$('aside').innerHTML=sidebar();$('aside .selected')?.scrollIntoView({block:'nearest'});
  Drill.header();
  let msg=ok?Drill.summary(i,r):pass;
  if(ok&&state.shown?.[slot])msg+=' 本课看过参考写法，可再从空白练一次。';
  if(i===20&&!ok&&r.r2<0)msg+=' 验证 R² 仍为负。';
  if(i===1&&basePass)msg='第 2 条实际值是 '+num(r.one_error.actual,3)+'，猜测是 40，相差 '+num(r.one_error.delta,3)+' 个百分点。';
  if(i===5&&basePass)msg+=compare(r);if(i===2&&basePass)msg+='均值只用训练答案算出，留出的答案用来评估。';
  if(r.usedAssist&&(basePass||r.advanced))msg+=' 这一步用过快捷填入，可以换一个值再试。';
  if(i>=6&&r.r2!=null&&last?.r2!=null&&last.model===r.model){
   const diff=otherChanges(last,r);
   if(diff.length>1)msg+=' 同时改变了 '+diff.join('、')+'，不能把分数变化归因于单个条件。';
   else if(varyingSeed(last)||varyingSeed(r))msg+=' 两轮未固定随机状态。';
   else{
    msg+=Math.abs(r.r2-last.r2)<1e-10?' 验证 R² 持平。':' 验证 R² 变化 '+signed(r.r2-last.r2)+'。';
    if(Math.abs(r.r2-last.r2)>=1e-10&&Math.abs(r.mae-last.mae)>=1e-10&&(r.r2-last.r2)*(r.mae-last.mae)>0)msg+=' 这次 MAE '+(r.mae<last.mae?'降低，R² 也降低':'升高，R² 也升高')+'。R² 对大误差更敏感，可对照各条记录的偏差。'
   }
  }else if(i!==1&&r.mae!=null&&last?.mae!=null&&last.mode===r.mode)msg+=' 验证 MAE '+delta(r,last)+(Math.abs(r.mae-last.mae)<1e-7?'。':' 个百分点。');
  $('#feedback').innerHTML=`<div class="feedback ${ok?'good':basePass?'basic':r.advanced?'progressed':''}">${ic(ok?'check':'info',20)}<div>${esc(msg)}</div>${r.model&&lessonModels.includes(r.model)&&!current().challenge&&(ok||basePass)?repeatForModel(r):''}${ok?btn('next',(i===lessons.length-1?'去独立项目':'下一课')+ic('right'),'','primary'):''}</div>`;
  $('[data-act="trials"]').innerHTML=ic('history')+'本课记录 ('+hist().length+')';
  if(current().param||current().g===6||isExtra(i)&&(ok||basePass)||!$('#below').hidden&&$('[data-act="trials"]').classList.contains('chosen'))below(true);
  }
 }
 if(i>=0&&auto){const prior=hist().findLast(a=>a.code===code);r.usedAssist=prior?.usedAssist;r.passed=Drill.done(i)&&!!prior?.passed;r.advanced=!!prior?.advanced;r.basicPassed=!!prior?.basicPassed}
 output();result();blockRunStatus();Directions.after('',auto);
 if(!auto&&$('#editor').scrollLeft){$('#editor').scrollLeft=0;sync()}
 }catch(e){if(id!==serial)return;live=null;output(e.message);result();blockRunStatus(e.message);$('#feedback').innerHTML='';Directions.after(e.message,auto);const pos=/第 (\d+) 行/.exec(e.message);if(pos&&!auto&&i===-1){const ed=$('#editor'),s=ed.value.split('\n'),line=Number(pos[1])-1,start=s.slice(0,line).reduce((a,c)=>a+c.length+1,0);ed.focus();ed.setSelectionRange(start,start+(s[line]?.length||0))}}
 finally{if(id===serial){busy=false;b.disabled=false;b.innerHTML=ic('run')+'运行代码'}}
}
function compare(r){const d=r.mae-r.baseline;return Math.abs(d)<1e-7?'和训练均值基准一样。':`比只猜训练均值平均${d>0?'多':'少'}偏 ${num(Math.abs(d))} 个百分点。`}
function plot(points,kind='line',constant=false){
 const W=484,H=226,L=39,R=18,B=31,T=15,w=W-L-R,h=H-B-T;
 const data=points.map((a,i)=>({...a,x:kind==='line'?i+1:a.y,z:kind==='resid'?a.pred-a.y:a.pred}));
 const ys=data.flatMap(a=>kind==='line'||kind==='pair'?[a.z,a.y]:[a.z,0]);
 let lo=Math.min(...ys),hi=Math.max(...ys);
 if(kind==='line'){lo=Math.min(lo,20);hi=Math.max(hi,60)}const raw=(hi-lo||2)/4,base=10**Math.floor(Math.log10(raw)),tick=[1,2,2.5,5,10].find(a=>a*base>=raw)*base;
 lo=Math.floor(lo/tick)*tick;hi=Math.ceil(hi/tick)*tick;if(hi===lo)hi+=tick;
 if(kind==='line'&&lo===hi)hi+=tick;
 let xmin=kind==='line'?1:kind==='pair'?lo:Math.min(...data.map(a=>a.x)),xmax=kind==='line'?data.length:kind==='pair'?hi:Math.max(...data.map(a=>a.x));
 const x=v=>L+(v-xmin)/(xmax-xmin||1)*w,y=v=>T+h-(v-lo)*h/(hi-lo||1);
 const label=v=>+v.toPrecision(4);
 let svg='';
 for(let i=0;i<=Math.round((hi-lo)/tick);i++){
   let v=lo+i*tick;svg+=`<path d="M${L} ${y(v)}h${w}" stroke="#dbe5ea" stroke-dasharray="4 4"/><text text-anchor="end" x="${L-8}" y="${y(v)+4}">${label(v)}</text>`;
 }
 const ticks=kind==='line'?[1,12,24,36,48,60,72]:xmin===xmax?[xmin]:Array.from({length:5},(_,i)=>xmin+(xmax-xmin)*i/4);
 for(const v of ticks)svg+=`<text x="${x(v)}" y="${H-9}" text-anchor="middle">${label(v)}</text>`;
 const dash=kind==='line'?(constant?`M${L} ${y(data[0].z)}H${W-R}`:'M'+data.map(a=>x(a.x)+','+y(a.z)).join(' L')):kind==='pair'?`M${L} ${y(lo)}L${W-R} ${y(hi)}`:`M${L} ${y(0)}H${W-R}`;
 svg+=`<path d="${dash}" stroke="#e78937" stroke-width="2.3" stroke-linejoin="round" fill="none" stroke-dasharray="${constant||kind!=='line'?'7 5':'0'}"/>`;
 for(const a of data){
  svg+=`<circle cx="${x(a.x)}" cy="${y(kind==='line'?a.y:a.z)}" r="${data.length>500?2.2:3.6}" fill="#119889" fill-opacity="${data.length>500?.47:.83}" stroke="white" stroke-width=".65"><title>${esc(a.row)} · ${esc(a.group)}&#10;记录 ${num(a.y,3)}　预测 ${num(a.pred,3)}&#10;绝对误差 ${num(Math.abs(a.y-a.pred),3)}</title></circle>`;
 }
 return `<svg class="plot" role="img" aria-label="${kind==='line'?'各条验证记录的答案与预测油产率':kind==='pair'?'记录值与预测值':'记录值与残差'}" viewBox="0 0 ${W} ${H}">${svg}</svg>`;
}
function result(){
 if(slot===1&&Directions.single())return;
 const r=live,line=r?.points.length,bar=$('#resultbar');
 const byTemp=(slot===4||slot===5)&&line&&isLin(r);
 if(view==='sequence'&&!byTemp)view='plot';
 const tempView=byTemp&&view==='plot'?temperatureLessonPlot(r):'';
 bar.innerHTML=`<div class="tabs">${btn('plot',byTemp?'按温度':'预测图','chart',view==='plot'?'chosen':'')}${byTemp?btn('sequence','按序号','',view==='sequence'?'chosen':''):''}${btn('points','数据表','table',view==='points'?'chosen':'')}${line?btn('trace','预测拆解','layers',''):''}</div><span class="resultBadge">${r?.demo?'示例预览':line?'验证集 · 72 行':'课堂数据'}</span>`;
 const cont=$('#result');cont.className='';
 if(!line){cont.innerHTML=`<div class="placeholder"><b>训练与验证怎样分开？</b><p>每一格代表一个模拟来源，共 24 条记录。同一来源的记录放在一起。</p>${splitGrid()}<p>${r?'上面的数字来自当前划分。':'运行预测代码后，这里会显示 72 条验证记录的预测图。'}</p>${btn('source','查看数据示例','table','link')}</div>`;if(view==='points')cont.innerHTML=sampleTable();return}
 if(view==='points'){
  const series=r.selected_inputs;
  const cols=series?r.features.map(f=>fieldNames[f]||f):['温度 ℃'];
  cont.innerHTML=tablesHTML(['记录',...cols,'答案','预测','绝对误差'],r.points.map((p,i)=>[p.row,...(series?series[i]:[p.temp]),num(p.y,3),num(p.pred,3),num(Math.abs(p.y-p.pred),3)]))+(slot>=6||slot===-1?inputGlossary():'');return
 }
 const simple=r.mode==='constant';
 const showR=(slot>=6||slot===-1)&&!simple; cont.innerHTML=`<div class="plotbox"><div class="legend"><span>油产率（wt%）</span><span><i></i>模拟记录</span><span><i class="dash" ${simple?'':'style="border-top-style:solid"'}></i>${simple?'你的猜测':'模型预测'}</span></div>${tempView||(plot(r.points,'line',simple)+'<div class="axis">验证记录序号</div>')} </div>
 ${showR?`<div class="scores"><div><small>训练 R²</small><strong>${num(r.train_r2,3)}</strong></div><div><small>验证 R²</small><strong>${num(r.r2,3)}</strong> ${btn('rHelp','','info','micro','aria-label="R² 怎么看"')}</div></div>`:`<div class="scores"><div><small>${simple?'预测值':'训练 MAE'}</small><strong>${simple?num(r.values.guess):num(r.train)}</strong> ${simple?'wt%':'百分点'}</div><div><small>72 条平均绝对误差 MAE</small><strong>${num(r.mae)}</strong> 百分点</div></div>`}`;
 if(showR&&slot>=6)cont.insertAdjacentHTML('beforeend',RunCompare.badge());
}
function expLabel(r){
 if(r.one_error)return '第 '+(r.one_error.index+1)+' 条 · 误差 '+num(r.one_error.delta,3)+(r.one_error.printed?'':'（未打印）');
 if(r.mode==='constant')return '猜测 '+num(r.values.guess);
 if(r.mode==='number')return '控制台计算';
 return lessonName(r)+(r.model==='Ridge'?' · α '+r.params.alpha:r.model==='KNeighborsRegressor'?' · k '+r.params.n_neighbors+' / '+valText(r.params.weights)+' / p '+r.params.p:'')+(r.params.max_depth?` · 深 ${r.params.max_depth} / 叶 ${r.params.min_samples_leaf}`:'')+(r.params.n_estimators?' / 树 '+r.params.n_estimators:'')+' · '+r.features.length+' 列';
}
function below(trials=false){
 const el=$('#below'),l=current(),hh=hist();el.hidden=false;
 $('[data-act="theory"]').className=trials?'':'chosen';$('[data-act="trials"]').className=trials?'chosen':'';
 if(trials&&slot===1){el.innerHTML=Directions.historyTable(hh);return}
 if(trials){
 const prev=hh.at(-2),last=hh.at(-1),bad=prev?.params&&last?.params&&[...new Set([...Object.keys(prev.params),...Object.keys(last.params)])].filter(k=>prev.params[k]!==last.params[k]);
 el.innerHTML=labRowSet(l,hh)+sweepInsight(l,hh)+(hh.length?`<p>${slot>=6?'':last.mae!=null?compare(last):'查看每次运行的代码和输出。'} ${historyChanges(prev,last)}</p>`+tablesHTML(['顺序','方案','训练 R²','验证 R²','训练 MAE','验证 MAE','均值基准 MAE','时间'],hh.map((a,i)=>[i+1,expLabel(a),num(a.train_r2,l.param||slot>=18?5:3),num(a.r2,l.param||slot>=18?5:3),num(a.train,3),num(a.mae,3),num(a.baseline,3),a.stamp.slice(11,19)]).reverse()):'<p>运行一次代码，结果就会记在这里。示例预览不计入记录。</p>');
 }else el.innerHTML=`<p>${esc(l.sub)} ${esc(l.idea)}</p>${slot===0?'<div class="explain"><span><code>#</code> 写给人看的注释</span><span><code>guess</code> 存放猜测的变量</span><span><code>print()</code> 显示括号里的值</span></div>':''}`;
}
function showHint(){
 if(Drill.hintForStep())return;
 hint=Math.min(3,hint+1);if(hint===3){state.shown??={};state.shown[slot]=true;save()}let area=$('#hints');area.hidden=false;Directions.revealHelp(area);
 area.innerHTML=`<div class="row"><b>${hint===3?'一种可运行的写法':'提示 '+hint+' / 2'}</b>${tool('hideHint','close','收起提示')}</div>${hint===3?'<pre>'+esc(taskInfo().answer)+'</pre>':'<p>'+esc(taskInfo().tips[hint-1])+'</p>'+btn('help',hint===1?'再给一点提示':'查看参考写法','hint','link')}`;
}
function splitGrid(){return `<div class="splitgrid">${['稻秆 / PP','微藻 / PE','木屑 / PS'].map(s=>`<div>${s}</div><b>训练 1</b><b>训练 2</b><b>训练 3</b><b class="val">验证 4</b>`).join('')}</div><div class="center">216 行训练　·　72 行验证　·　来源交集为 0</div>`}
function sampleTable(){return tablesHTML(['来源','温度 ℃','停留 min','生物质占比','产率 wt%'],[['S1-P1',280,15,'25%',30.107],['S1-P1',300,30,'25%',34.745],['S1-P1',320,45,'25%',37.488],['S1-P4',280,15,'25%',35.798]])+inputGlossary()}
function sourceInfo(){return `<p>课堂用 288 行共水热液化模拟记录。每一行都是一次虚构的实验，不能用来证明工艺效果。第一行用稻秆和 PP 共同进料。反应温度为 280 ℃，停留 15 分钟，回收油产率为 30.107 wt%。</p>${sampleTable()}<h3>哪一列是答案？</h3><p>油产率 = 去除分离溶剂后回收油质量 ÷ 共同投入的干原料总质量 × 100%。水不计入分母。温度等预测前已知的量可以作输入，油产率是答案，来源编号用来分组。</p>${splitGrid()}<p>时间列有 7 处缺失。课堂选它时只用训练行中位数填补。实验室另用整张 A 表做分组交叉验证，B 表 48 行来自 3 个新模拟来源，仅在确定方案后检验。B 的工况和生成规则有变化。</p>`}
function manual(syntax=false){
 const terms=[['特征 X','用来预测的条件，例如反应温度。'],['目标 y','你希望模型给出的答案，此处为干进料基油产率。'],['回归','从已知条件预测一个数。这里不涉及类别判定。'],['训练 / 验证 / 测试','用训练数据学规律，用验证挑方案，最后拿此前没看过的新数据检验。'],['参数与超参数','直线斜率是模型学到的参数。树深是你在训练前选的超参数。'],['过拟合','在训练表上越做越好，遇到没见过的来源反而更差。'],['MAE','所有绝对误差的平均值。例：偏低 3、偏高 5，MAE 是 4。'],['RMSE','误差先平方、取平均、再开方，比 MAE 更受大错误影响。'],['R²','和用本批答案平均数作参照相比，模型解释了多少波动。可为负，与训练均值基准的 MAE 是不同概念。'],['残差','本页统一用预测值减记录值。大于零是高估，小于零是低估。'],['泄漏','训练时用到了预测时拿不到的信息，例如油品分析结果，或验证来源的答案。']];
 dialog(syntax?'课堂 Python 语法':'学习手册',`${syntax?'':'<h3>第一天先练什么？</h3><p>打开「带我写」。第 1 课先学存数、显示和加减，再连写三行。点中文步骤能定位到输入框。「怎么起笔？」解释这一行从哪里写起。「只核对到这行」会试跑已经写好的部分。最后运行整段，去本课跟练。第 3 课起可以换条件做空白复验。看过示范、完成带写和独立通过分开记录。</p>'}
 <details><summary>积木和 Python 怎么配合？</summary><p>「积木拼搭」编辑本课代码，点「返回课堂」即可恢复课程目录。「积木编程」用独立草稿，点「跟练课堂」回到上次的课。左侧搜名称、库名或参数，把积木拖进中间或右侧代码区。点击也能添加。导入自动放在开头，其他积木按顺序运行。浅色小框可改值，点击行或双击打开编辑器，右侧同步显示 Python。</p><p>课堂内置 216 条训练和 72 条验证记录。导出复现包后在云端计算 reproduce.py，训练数据准备和标准化已经包含在内。直接复制的课堂代码依赖这些数据变量。</p></details>
 <details ${syntax?'open':''}><summary>代码能写什么？</summary><p>课堂使用 Python 语法的受限子集。网页按语法树逐条执行允许的运算，模型由服务器上的 scikit-learn 真实拟合。课堂已准备好特征表和常用模型，支持积木库列出的 NumPy、pandas 与 scikit-learn 导入。可用英文括号、引号、逗号。Ctrl + Enter 运行。</p>
 <pre># 变量、索引、切片、运算
x = train_y[0]
print(x, train_y[:3])
print(abs(x - 30), len(valid_y))
print(round(train_y.mean(), 2))
# 训练、预测、评估
${linear}
${score}
print(r2_score(valid_y, pred))</pre>
 <p>可用 train_X、valid_X（温度一列），train_y、valid_y（产率），或用 train_data 和 valid_data 选择相同列。</p><pre>${tree(3)}</pre>
 <p>可选列有 temperature_C 温度、biomass_fraction 生物质干质量分数、solids_wt_pct 固含率、time_min 停留时间、mix_C_dry_pct、mix_H_dry_pct、mix_N_dry_pct 和 mix_ash_dry_pct 四个混料干基表征。时间缺失按训练中位数填补。</p><p>基础直线用 LinearRegression。五种模型都能用 fit 训练、predict 预测。把示例的模型定义换成下面任意一行，再单独改参数。</p><pre>model = Ridge(alpha=1.0)
model = KNeighborsRegressor(n_neighbors=5, weights="uniform", p=2)
model = DecisionTreeRegressor(max_depth=3, random_state=42)
model = RandomForestRegressor(n_estimators=50, max_depth=5, random_state=42)</pre><p>在「全参数」里查看每项的含义、可选范围和默认值。个人默认按模型单独保存，新建模型时生效。课堂起始代码和完整示例保留原值。岭回归和近邻回归会先用训练集统一量纲。课堂只允许积木库列出的导入，不支持任意库、循环、文件读写或自定义函数。需要完整 Python 时，下载复现包，解压后在本机编辑和运行 reproduce.py。</p></details>
 <details><summary>从一行记录读懂训练集与验证集</summary>${sourceInfo()}</details>
 <details><summary>机器学习词典</summary>${tablesHTML(['遇到的词','怎么理解'],terms)}</details>
 <details><summary>自带表如何准备？</summary><p>每行一条记录，首行为唯一列名。 准备一个数值目标、一个真实来源标识、至少一个预测前已知的输入。不要给缺失答案或来源编数字。先将单位、产率分母、回收方法核对一致。重复转录与独立重复实验要区分。</p><p>举例，编号相同的论文有 6 个不同温度的实验，来源列重复 6 次同一个编号。若目标是预测新论文，就按论文分组。若按批次，可能仍有同论文的其他批次出现在训练里。</p><p>判断论文范围和判断数据行能否使用是两件事。核对水是否为主要介质、是否有两种以上可转化原料共同液化，再区分混料、单料对照、原料分析和产物。自动检查无法替你读原文。</p></details>
 <details><summary>进度和数据存在哪里？</summary><p>本机浏览器保存草稿、完成记录、最近 240 条课堂尝试和 80 条实验配置与指标，清除站点数据会清空这些信息。上传表在进程内存中使用，服务重启需重新选择文件。服务器仅在当前会话中记录表格摘要和首次用途。请勿上传保密或未经授权的数据。改值、增删列或换设备可能无法识别，请自行记录数据使用历史。下载包会包含建模表。</p></details>`)
}
