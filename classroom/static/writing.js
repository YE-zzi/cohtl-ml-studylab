'use strict';
const Writing=(()=>{
 const kinds={read:'看示范',piece:'补片段',line:'写整行',build:'连起来写'},courses=WritingCourse;
 let n,course,q,at,step,record,root,focusBox,stamp=0,running=false;
 const saved=i=>state.writing?.[i];
 const complete=i=>courses[i-1].steps.every((s,j)=>saved(i)?.steps[j]?.passed);
 const lessonBtn=(i,t)=>btn('write-'+i,t,'','wLink');
 const action=(op,t,cls='wLink')=>`<button type="button" data-w="${op}" class="${cls}">${t}</button>`;
 function sidebar(){
  const count=courses.filter((c,i)=>complete(i+1)).length;
  return `<div class="courseHead"><div class="row"><b>带我写</b><span>${count} / 21 课</span></div><div class="progress"><div style="width:${100*count/21}%"></div></div></div>`+stages.map((name,g)=>`<div class="chapter"><h3>${name}</h3>${lessons.map((l,j)=>{
   const i=j+1,done=complete(i);
   return l.g===g?`<button type="button" data-act="write-${i}" class="lesson ${n===i?'selected':''} ${done?'done':''}"><span>${done?ic('check',14):pad(i)}</span>${l.nav}<small class="stepCount">${done?'':(saved(i)?.steps.filter(x=>x?.passed).length||0)+'/'+courses[j].steps.length}</small></button>`:''
  }).join('')}</div>`).join('')
 }
 function open(i=state.writeLast||1){
  n=Number.isInteger(i)&&courses[i-1]?i:1;
  state.preferWriting=true;state.writeLast=n;slot=state.lesson=n-1;page='write';serial++;busy=false;live=null;kitState=null;
  state.writing??={};course=courses[n-1];q=state.writing[n]??={at:0,steps:[]};
  renderHeader();show(q.at);
 }
 function notes(){
  const parts=step.notes.map((s,j)=>record.whole?`<li>${format(s)}</li>`:`<li><button type="button" data-jump="${j}">${format(s)}</button></li>`).join('');
  return `<ol class="wPlan">${parts}</ol>`
 }
 function readLines(s){
  return s.code.split('\n').map((l,j)=>`<button type="button" class="writeRead ${j===0?'isRow':''}" data-row="${j}"><span>${j+1}</span><code>${esc(l)}</code></button>`).join('')
 }
 function box(j,inline=false){
  const val=record.values[j]||'';
  return `<textarea class="writeBox ${inline?('isPiece'+(step.answers[j].length>=22?' wLong':'')):''}" data-index="${j}" rows="1" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="${step.kind==='build'?esc(step.notes[j]):'第 '+(j+1)+' 个空'}" placeholder="${inline?'填在这里':'写一行 Python'}">${esc(val)}</textarea>`
 }
 function editor(){
  if(step.kind==='read')return readLines(step)+`<div id="wNote"><b>第 1 行</b>　${format(step.notes[0])}</div>`;
  if(step.kind==='build'&&record.whole)return `<textarea class="writeBox isWhole" spellcheck="false" aria-label="完整程序" rows="${Math.max(6,step.answers.length)}">${esc(record.values.join('\n'))}</textarea>`;
  let index=0;
  const lines=step.kind==='build'?step.answers.map(()=>'«»'):step.source.split('\n');
  return lines.map((line,j)=>{
   const part=line.split(/«[^»]*»/),inline=part.some(Boolean);
   return `<div class="wRow"><span>${j+1}</span><div>${part.map((v,k)=>(k?box(index++,inline):'')+(v?'<code class="wFixed">'+esc(v)+'</code>':'')).join('')}</div></div>`
  }).join('')
 }
 function tokens(){
  const token=/[A-Za-z_]\w*|\d+(?:\.\d+)?|[^\s]/g;
  const words=[...new Set([...(step.code.match(token)||[]),...(n===1?['guess','print','+','-','=']:n<5?['guess','abs','valid_y','train_y']:['valid_X','train_X','train_y','valid_y','predict','fit'])])];
  return words.sort((a,b)=>Number(/\w/.test(a))-Number(/\w/.test(b))||a.localeCompare(b)).map(x=>`<button type="button" draggable="true" data-word="${esc(x)}">${esc(x)}</button>`).join('')
 }
 function guide(){
  const read=step.kind==='read',build=step.kind==='build';
  return `<article class="wGuide"><div class="wEyebrow">${kinds[step.kind]}　·　${at+1} / ${course.steps.length}</div><h2>${esc(step.title)}</h2>
   <p>${format(step.why)}</p><div class="wGoal">${format(step.task)}</div>
   ${build?notes():''}
   ${read?'':`<div class="wHelp">${action('hint',ic('hint',15)+' 给点提示')}${action('example',ic('book',15)+' 回看示范')}${step.pair?action('prev','回看 A 的代码'):''}</div><div id="wHint" hidden>${format(step.tip)}</div>`}
   ${course.from.length?`<div class="wBack">忘了怎么写？回去练一遍${course.from.map(([i,label])=>lessonBtn(i,'第 '+pad(i)+' 课 · '+esc(label))).join('')}</div>`:''}
   </article>`
 }
 function show(i){
  stamp++;running=false;focusBox=null;
  at=q.at=i;step=course.steps[at];
  record=q.steps[at]??={values:(step.answers||[]).map(()=>''),passed:false};save();
  const read=step.kind==='read',build=step.kind==='build';
  $('#page').innerHTML=`<aside>${sidebar()}</aside><main class="lessonMain" id="writing" data-phase="${at}" data-passed="${+record.passed}">
    <div class="crumb"><div>${btn('wroute','学习路线','menu','mobileRoute')}<span>第 ${pad(n)} 课</span><em>/</em>${stages[lessons[n-1].g]}</div>${action('reset',ic('reset',15)+' 初始化本课带写','lessonReset')}</div>
    <div class="wTop"><h1>${esc(course.title)}</h1><div class="wNav"><b>1　带我写</b>${btn('go-'+(n-1),'2　跟练课堂','','wLink')}${n>=3?btn('wtest-'+n,'3　空白复验','','wLink'):''}</div></div>
    <div class="wAim">${esc(course.aim)}</div>
    <div class="wSteps">${course.steps.map((s,j)=>`<button type="button" data-step="${j}" title="${esc(s.title)}" ${j===at?'aria-current="step"':''} ${j>0&&!q.steps[j-1]?.passed&&!q.steps[j]?'disabled':''}><span>${q.steps[j]?.passed?ic('check',16):j+1}</span>${s.pair?'对照复跑':kinds[s.kind]}</button>`).join('')}</div>
    <div class="wGrid">${guide()}<section class="wStudio"><div class="wPad"><div class="wHead"><b>${ic('code',18)} Python　·　${read?'示范':'自己写'}</b>${build?action('merge',record.whole?'分行写':'合并为编辑器','wLight'):''}<small>悬停查词</small></div>
      <div class="wEditor">${editor()}${build&&!record.whole?'<div id="wCoach"></div>':''}</div>
      ${read?'':`<details id="wBank" ${record.bank?'open':''}><summary>用词块拼写　<small>点选或拖到空格里</small></summary><div>${tokens()}</div></details>`}
      <div class="wActions"><button class="primary" id="writeRun">${ic('run')} ${read?'运行示范':'运行并核对'}</button><small>Ctrl + Enter</small>${read?'':action('back','退一格','wLight')+action('clear','清空本步','wLight')}</div>
      <div class="wOutput"><small>控制台输出</small><pre id="wOut"></pre></div></div>
      <div id="writeStatus" role="status"></div><div id="wPair"></div><div id="wNext"></div></section></div>
    <footer>${at?action('previous','上一步'):n>1?lessonBtn(n-1,'上一课带写'):'<span></span>'}<span>共水热液化 · 模拟数据　|　课堂限定 Python · 草稿保存在此浏览器</span>${build&&record.passed?action('download','下载复现包'):''}</footer>
   </main>`;
  root=$('#writing');root.onclick=click;
  root.addEventListener('focusin',e=>{if(e.target.matches('.writeBox')){focusBox=e.target;selectLine(+focusBox.dataset.index)}});
  root.oninput=e=>{if(e.target.matches('.wExtraCode')){record.extra=e.target.value;resize(e.target);delete record.extraOut;$('#wExtraOut').textContent='';save();return}if(e.target.matches('.writeBox')){resize(e.target);changed()}};
  root.onkeydown=e=>{
   if(e.ctrlKey&&e.key==='Enter'){e.preventDefault();if(e.target.matches('.wExtraCode'))tryExtra();else run()}
   else if(e.key==='Enter'&&!e.isComposing&&e.target.matches('.writeBox:not(.isWhole)')){
    e.preventDefault();const list=all('.writeBox'),next=list[list.indexOf(e.target)+1];(next||$('#writeRun')).focus()
   }
  };
  root.ondragstart=e=>{if(e.target.matches('[data-word]'))e.dataTransfer.setData('text/plain',e.target.dataset.word)};
  root.ondragover=e=>{if(e.target.matches('.writeBox'))e.preventDefault()};
  root.ondrop=e=>{if(e.target.matches('.writeBox')){e.preventDefault();insert(e.dataTransfer.getData('text/plain'),e.target)}};
  if(!read)$('#wBank').ontoggle=e=>{record.bank=e.target.open;if(record.bank)record.usedWords=true;save()};
  all('.writeBox').forEach(resize);sync();
  if(build&&!record.whole)selectLine(Math.max(0,record.values.findIndex(x=>!x.trim())));
  window.scrollTo(0,0);
  const active=$('aside .selected');if(active&&active.getBoundingClientRect().bottom>innerHeight)active.parentElement.parentElement.scrollTop=active.offsetTop-innerHeight/2;
 }


 function startHelp(j){
  const row=step.answers[j],lhs=row.split(' = ')[0];
  if(/^model = /.test(row)){
   const name=row.split(' = ')[1].split('(')[0];
   const key={
    LinearRegression:'这次不设参数，留一对空括号。',
    Ridge:n<9?'括号内写 alpha，用等号设定惩罚强度。':'alpha 写惩罚强度。需要截距开关时，再写 fit_intercept，开用 True，关用 False。',
    KNeighborsRegressor:'n_neighbors 写邻居数，weights 选 "uniform" 平分或 "distance" 按距离加权。p 控制距离的算法。',
    DecisionTreeRegressor:'max_depth 是树深，min_samples_leaf 是每叶下限，random_state 是种子。',
    RandomForestRegressor:'n_estimators 是树数，max_depth 是每棵树的深度，min_samples_leaf 是每叶下限，random_state 是种子。'
   };
   return '左边给模型起名，右边用 '+name+' 和一对圆括号。'+key[name]
  }
  if(row.startsWith('model.fit'))return '先写你刚取的模型名，加点号和 fit。圆括号里先放训练输入，再放训练答案。';
  if(lhs==='pred')return '先写接收预测的名字和等号。右边让模型调用 predict，括号里只放验证输入。';
  if(lhs==='cols')return '以 cols 和等号开头。方括号里每个列名各用一对英文引号，列名之间写逗号。';
  if(['X','V'].includes(lhs))return '用一个名字接收选出的列。等号右边先写 '+(lhs==='X'?'训练表 train_data':'验证表 valid_data')+'，方括号内放上面那份列清单的名字。';
  if(/len\(/.test(row))return '给条数取个名字，等号右边用 len，括号里是'+(lhs==='n'?'训练':'验证')+'答案列。';
  if(lhs==='actual')return '名字和等号后面写 valid_y，再写方括号。位置从 0 数，行号要减一。';
  if(lhs==='gap')return '取个新名字，用等号存一段减法。先写装有真实值的名字，再减去猜测。';
  if(lhs==='error')return '取个新名字，等号右边先写 abs，再把刚才的差值放进圆括号。';
  if(lhs==='guess'&&row.includes('mean'))return '以 guess 和等号开头。先在 train_y 后面切一段，再用点号接 mean 和空括号。';
  if(lhs==='guess')return row.includes('+')?'以 guess 和等号开头。右边要读第一行存的名字，用加号连接增量。':'先写 guess 和等号，把猜测的数写在等号右边。';
  if(lhs==='start')return '比如用 start 表示起点。先写这个名字，接着写英文等号，最右边才是数字。';
  if(row.includes('r2_score')||row.includes('mean_absolute_error'))return '从外层 print 起笔。里层用 '+(row.includes('r2_score')?'r2_score':'mean_absolute_error')+'，把真实值和预测值分别交给它。最后注意两层右括号。';
  if(row.includes('abs('))return row.includes('mean')?'外层是 print。里面用 abs 包住两个等长切片的差，再对绝对值调用 mean。':'先写 print 的左括号，再写 abs 的左括号。里面是两项相减，两层括号都要关上。';
  if(row.includes('_X['))return '用 print 显示两项。第一项用 [行, 列] 取温度，第二项只用 [行] 取对应答案。';
  if(row.includes('pred['))return '用 print 显示两项，以逗号分开。预测和答案取同一个下标，从 0 数。';
  if(row.includes('n +'))return '用 print 显示两段运算，先对两个数量做加法，再用逗号隔开写减法。';
  return '用 print 起笔。括号里放之前存好的名字，需要同时显示几项时，用英文逗号分开。'
 }
 function selectLine(j){
  if(step.kind!=='build'||record.whole)return;
  const el=all('.writeBox')[j];if(!el)return;
  focusBox=el;
  all('.wPlan li').forEach((li,k)=>li.classList.toggle('wSelected',k===j));
  all('.wRow').forEach((div,k)=>div.classList.toggle('wSelected',k===j));
  const coach=$('#wCoach');
  if(coach.dataset.j!==String(j)){
   coach.dataset.j=String(j);
   coach.innerHTML=`<div><b>第 ${j+1} 行</b>　${format(step.notes[j])}</div><div>${action('start','怎么起笔？','wLight')} ${action('checkRow','只核对到这行','wLight')}</div><div hidden id="wStart">${format(startHelp(j))}</div><div id="wChecked" role="status"></div>`
  }
  el.closest('.wRow').after(coach);
 }
 async function checkRow(){
  if(running||!focusBox)return;
  const j=Number(focusBox.dataset.index),out=$('#wChecked');
  const values=record.values.slice(0,j+1),gap=values.findIndex(v=>!v.trim());
  if(gap!==-1){out.textContent='第 '+(gap+1)+' 行还是空的。先选这一行，再点「怎么起笔？」。';return}
  const id=stamp;running=true;$('#writeRun').disabled=true;out.textContent='正在从第一行试跑…';
  try{
   const result=await api('class',{code:values.join('\n'),writing:{example:step.answers.slice(0,j+1).join('\n'),flexible:true}});
   const w=result.writing;
   if(id===stamp&&out.isConnected){
    out.textContent=w.ok?'前 '+(j+1)+' 行能连起来。'+(j===step.answers.length-1?'最后点「运行并核对」提交整段。':'继续写下一行。')+(result.stdout?'\n输出　'+result.stdout:''):'第 '+w.line+' 行　'+w.message;
    if(w.ok&&j+1<step.answers.length)out.insertAdjacentHTML('beforeend',action('nextLine','去下一行 →','wLight'))
   }
  }catch(e){if(id===stamp&&out.isConnected)out.textContent=e.message}
  finally{if(id===stamp&&root.isConnected){running=false;$('#writeRun').disabled=false}}
 }

 function resize(el){el.style.height='auto';el.style.height=(el.scrollHeight+3)+'px'}
 function message(s,mode=''){
  const out=$('#writeStatus');out.textContent=s;out.className=mode
 }
 function changed(){
  stamp++;running=false;
  if($('#wChecked'))$('#wChecked').textContent='';
  record.values=record.whole?$('.writeBox').value.split('\n'):all('.writeBox').map(el=>el.value);
  record.passed=false;delete record.result;delete record.msg;delete record.picked;delete record.extraOut;
  if(course.steps[at+1]?.pair)invalidate(q.steps[at+1]);
  save();sync()
 }
 function invalidate(x){if(x){x.passed=false;delete x.result;delete x.picked;delete x.extraOut}}
 function insert(word,el=focusBox||all('.writeBox').find(t=>!t.value)||$('.writeBox')){
  if(!el)return;
  el.focus();const a=el.selectionStart,b=el.selectionEnd;
  el.setRangeText(word,a,b,'end');resize(el);changed()
 }
 const grade=(x,k)=>Number(x[k]);

 const ranges={
  alpha:'可以先从两档之间挑一个正数。差距很大时，试试把较小的一档放大几倍，看看惩罚变强后有没有改善。',
  n_neighbors:'选一个不同的整数。比如在两档之间取值，看看少数邻居的偶然偏差和过度平均之间能否找到更好的平衡。',
  max_depth:'先选两档之间的整数。如果训练分升、验证分降，就回到浅一些的树附近再试。',
  min_samples_leaf:'先在两档之间选一个整数。下限越高，每个叶子能保留的样本越多，小组之间的差别也可能被抹掉。',
  n_estimators:'从两档之间选一个整数。看看增加树数带来的分数变化，是否值得多花训练时间。'
 };
 function extraView(){
  const key=step.pair?.change;
  if(!record.passed||!Object.hasOwn(ranges,key))return '';
  return `<div class="wExtra"><b>自己选第三档　·　选练</b><p>${esc(ranges[key])}</p>
   <label for="wExtraInput">沿用 A 的输入、模型和其他设置。只改变 ${esc(key)}，自己写出整条模型赋值语句。</label>
   <textarea spellcheck="false" rows="3" id="wExtraInput" class="wExtraCode" placeholder="从保存模型的名字开始写">${esc(record.extra||'')}</textarea>
   <button type="button" class="outline" id="wTry">运行方案 C</button>
   <div id="wExtraOut" role="status">${esc(record.extraOut||'')}</div></div>`
 }
 async function tryExtra(){
  const key=step.pair?.change;
  if(running||!record.passed||!Object.hasOwn(ranges,key))return;
  const a=q.steps[at-1].result,b=record.result,input=$('.wExtraCode'),out=$('#wExtraOut');
  const line=input.value.trim(),pat=new RegExp('\\b'+key+'\\s*=\\s*(\\d+(?:\\.\\d+)?)\\s*(?=[,)])');
  const match=line.match(pat),x=Number(match?.[1]);
  const source=course.steps[at-1].code;
  if(!match||!/^model\s*=/.test(line)||line.includes('\n')||!Number.isFinite(x)||x<=0||key!=='alpha'&&!Number.isInteger(x)){
   out.textContent='写完整的 model 赋值行。'+key+' 后填等号和'+(key==='alpha'?'正数':'正整数')+'。';return
  }
  if([source,step.code].some(s=>Number(s.match(pat)?.[1])===x)){
   out.textContent='这一档已经在 A 或 B 试过了，请自选一个不同的数。';return
  }
  const code=source.replace(/^model = .+$/m,()=>line);
  const example=source.replace(pat,()=>key+'='+match[1]);
  const id=++stamp;running=true;$('#wTry').disabled=input.disabled=true;out.textContent='正在用相同的训练数据和验证数据跑第三档…';
  try{
   const r=await api('class',{code,trial_seed:a.trial_seed,writing:{example,flexible:false}});
   if(id!==stamp||!out.isConnected)return;
   if(!r.writing.ok){out.textContent='只改 '+key+'。其余设置应与 A 相同。'+r.writing.message;return}
   const up=step.pair.metric==='r2',metric=step.pair.metric;
   const diff=r[metric]-(up?Math.max:Math.min)(a[metric],b[metric]);
   record.extraOut='方案 C　训练 R² '+num(r.train_r2,6)+'　验证 R² '+num(r.r2,6)+'　验证 MAE '+num(r.mae,6)+'\n'+
    '与 A、B 中较好的方案相比，验证 '+(up?'R²':'MAE')+(Math.abs(diff)<1e-10?' 持平。':(diff>0?' 提高 ':' 降低 ')+num(Math.abs(diff),6)+'，按本题指标，'+(up===(diff>0)?'C 更好。':'原来的方案更好。'))+'可以再选一档核对。';
   out.textContent=record.extraOut;save()
  }catch(e){if(id===stamp&&out.isConnected)out.textContent=e.message}
  finally{if(id===stamp&&root.isConnected){running=false;$('#wTry').disabled=input.disabled=false}}
 }
 function compareHTML(){
  const a=q.steps[at-1]?.result,b=record.result;
  if(!step.pair||!a||!b||!b.ok)return '';
  const key=step.pair.metric,measure=key==='mae'?'验证 MAE':'验证 R²';
  const delta=k=>{const d=grade(b,k)-grade(a,k);return Math.abs(d)<1e-10?'不变':(d>0?'上升 ':'下降 ')+Math.abs(d).toFixed(6)};
  return `<div class="wCompare"><b>只变动 ${esc(step.pair.change)}　·　按${measure}选回并复跑</b>
   <div class="wRuns">${[a,b].map((v,j)=>`<div><strong>方案 ${'AB'[j]}</strong>
    <code>${esc(v.code.split('\n').filter(l=>/^\s*(model|cols)\s*=/.test(l)).join('\n'))}</code>
    <div>训练 R²　${num(v.train_r2,6)}</div>
    <div>验证 R²　${num(v.r2,6)}</div>
    <div>验证 MAE　${num(v.mae,6)}</div>
    <small>本次请求用时 ${v.elapsed} ms</small>
    <button data-replay="${j}" class="outline" data-value="${v[key]}">${record.picked===j?'已复跑':'选回'} ${'AB'[j]}</button></div>`).join('')}</div>
    <p>从 A 到 B，训练 R² ${delta('train_r2')}，验证 R² ${delta('r2')}，验证 MAE ${delta('mae')}。${b.train_r2>a.train_r2&&b.r2<a.r2?'训练表现变好，验证反而变差，要警惕过拟合。':b.train_r2>a.train_r2&&b.r2>a.r2?'训练和验证 R² 都提高了。单凭模型变复杂，不能断定过拟合。':''}${(b.r2-a.r2)*(b.mae-a.mae)>0?'两项指标选出了不同的方案。R² 更在意大的误差，MAE 反映平均偏差。按事先确定的目标选择。':''}本次差值只说明这份数据和划分下的表现。</p>${extraView()}</div>`
 }
 function sync(){
  root.dataset.passed=String(+record.passed);
  const run=$('#writeRun');run.disabled=running;
  $('#wOut').textContent=record.result?.stdout|| (record.result?'运行完毕，没有打印内容。':'运行后在这里看结果。');
  $('#wPair').innerHTML=compareHTML();
  if($('.wExtraCode'))resize($('.wExtraCode'));
  const end=at===course.steps.length-1;
  const progress=complete(n);
  const info=step.kind==='read'?'示范已运行，不计入练习。':step.pair?'选回 '+('AB'[record.picked])+' 后两项成绩与原记录一致。':end?'已连写完整程序。换一组条件，试试能否独立写出来。':'这一段写对了。';
  message(record.passed?info:record.msg||(step.pair&&record.result?.ok?'代码正确。还差一步，比较下面的两组实测成绩。':step.kind==='read'?'点一行代码读解释，然后运行示范。':'可直接输入，或打开词块逐个拼写。'),record.passed?'pass':record.msg?'miss':'');
  $('#wNext').innerHTML=record.passed?(end?
    (progress?'':action('firstGap','回到没完成的一步','outline'))+btn('go-'+(n-1),'去做本课跟练','right','primary')+
     (n>=3?btn('wtest-'+n,'换条件空白复验','code','outline'):'')+(n<21?lessonBtn(n+1,'下一课带写'):btn('project','独立项目','target','outline')):
    `<button class="primary" id="writeNext">下一步 · ${esc(course.steps[at+1].title)} ${ic('right')}</button>`):'';
  all('#writing [data-step]').forEach((b,j)=>{
   const done=q.steps[j]?.passed;
   b.firstElementChild.innerHTML=done?ic('check',16):String(j+1);
   b.disabled=!!(j>0&&!q.steps[j-1]?.passed&&!q.steps[j]);
  });
  const aside=$('#page > aside'),scroll=aside.scrollTop;aside.innerHTML=sidebar();aside.scrollTop=scroll;
  const footer=$('#writing footer');if(end&&!footer.querySelector('[data-w="download"]')&&record.passed)footer.insertAdjacentHTML('beforeend',action('download','下载复现包'));
  if(!record.passed)footer.querySelector('[data-w="download"]')?.remove()
 }
 function program(){
  if(step.kind==='read')return step.code;
  if(step.kind==='build')return record.values.join('\n');
  let i=0;return step.source.replace(/«[^»]*»/g,()=>record.values[i++]||'')
 }
 async function run(pick){
  if(running)return;
  const replay=Number.isInteger(pick);
  if(!replay&&!record.whole){
   const empty=all('.writeBox').find(t=>!t.value.trim());
   if(empty){empty.focus();message('还有空没写完。光标已经移到第一个空。','miss');return}
  }
  if(step.pair&&!q.steps[at-1].passed){message('先回上一步运行方案 A，才能做同条件对照。','miss');return}
  let target;
  if(replay){
   const key=step.pair.metric,up=key==='r2',runs=[q.steps[at-1].result,record.result];
   target=runs[pick];const gain=(grade(target,key)-grade(runs[1-pick],key))*(up?1:-1);
   if(gain< -1e-10){
    message((up?'验证 R² 越高越好。':'验证 MAE 越低越好。')+'这次选的方案在指定指标上较差。只比较两张卡片的同一行，再试一次。','miss');return
   }
  }
  const code=target?.code??program();
  if(!replay&&/[，（）。‘’“”：；【】＝]/.test(code)){message('发现中文标点。请切到英文输入，或展开词块选用英文符号。','miss');return}
  const id=++stamp,start=performance.now();running=true;$('#writeRun').disabled=true;message(replay?'正在用原设置复跑…':'正在运行…');
  const valid=()=>id===stamp&&root.isConnected;
  try{
   const result=await api('class',replay?{code,trial_seed:target.trial_seed}:{code,writing:{example:step.code,flexible:step.kind==='build'}});
   if(!valid())return;
   if(replay){
    if(['mae','r2'].some(k=>Math.abs(result[k]-target[k])>1e-10))throw Error('复跑的分数没有还原。请再核对输入列和随机种子。');
    record.picked=pick;record.passed=true
   }else{
    const {stdout,model,params,features,train_r2,r2,mae,trial_seed,writing}=result;
    const ok=writing.ok;
    record.result={code,stdout,model,params,features,train_r2,r2,mae,trial_seed,ok,elapsed:Math.round(performance.now()-start)};
    record.passed=ok&&!step.pair;delete record.picked;
    record.msg=ok?'':(writing.line?'第 '+writing.line+' 行　':'')+writing.message;
    if(ok&&step.kind!=='read')record.attempts=(record.attempts||0)+1
   }
  }catch(e){
   if(valid()){record.msg=e.message;record.passed=false;if(!replay)delete record.result}
  }finally{
   if(valid()){
    running=false;save();sync();
    const visible=record.passed?$('#wNext'):$('#writeStatus');
    if(visible.getBoundingClientRect().bottom>innerHeight-12)visible.scrollIntoView({block:'center'})
   }
  }
 }
 function click(e){
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const d=b.dataset;
  if(d.jump!==undefined){const el=all('.writeBox')[+d.jump];el.focus();el.scrollIntoView({block:'center'});return}
  if(b.id==='wTry')return tryExtra();
  if(b.id==='writeRun')return run();
  if(b.id==='writeNext')return show(at+1);
  if(d.step!==undefined)return show(+d.step);
  if(d.replay!==undefined)return run(+d.replay);
  if(d.word!==undefined)return insert(d.word);
  if(d.row!==undefined){
   all('.writeRead').forEach(el=>el.classList.toggle('isRow',el===b));
   $('#wNote').innerHTML=`<b>第 ${+d.row+1} 行</b>　${format(step.notes[+d.row])}`;return
  }
  switch(d.w){
   case 'reset':
    if(confirm('只清除第 '+n+' 课带写的草稿和进度。跟练、复验和其他课保留。要重新开始吗？')){delete state.writing[n];open(n)}break;
   case 'previous':show(at-1);break;
   case 'firstGap':show(course.steps.findIndex((s,i)=>!q.steps[i]?.passed));break;
   case 'back':{
    const el=focusBox||$('.writeBox');if(!el)return;
    if(el.selectionStart===el.selectionEnd)el.selectionStart=Math.max(0,el.selectionStart-1);
    insert('',el);break}
   case 'merge':
    if(record.whole){
     if(record.values.length!==step.answers.length){message('当前程序有 '+record.values.length+' 行，分行区有 '+step.answers.length+' 行。可以直接在这里运行，或先整理成对应行数。');return}
    }
    record.whole=!record.whole;show(at);break;
   case 'clear':
    if(!record.values.some(Boolean)||confirm('清空这一步，重新写一遍？')){
     record.values=step.answers.map(()=>'');invalidate(record);delete record.msg;
     if(course.steps[at+1]?.pair)invalidate(q.steps[at+1]);show(at)
    }break;
   case 'start':record.startHelp=true;save();$('#wStart').hidden=!$('#wStart').hidden;break;
   case 'checkRow':checkRow();break;
   case 'nextLine':all('.writeBox')[Number(focusBox.dataset.index)+1]?.focus();break;
   case 'hint':record.hint=true;save();$('#wHint').hidden=!$('#wHint').hidden;break;
   case 'prev':dialog('你写的方案 A',`<pre>${esc(q.steps[at-1]?.result?.code||'先回到上一步运行 A。')}</pre>`);break;
   case 'example':{
    record.example=true;save();
    const examples=course.steps.slice(0,at).filter(s=>s.kind==='read').reverse();
    dialog('回看本课示范',examples.map(s=>`<h3>${esc(s.title)}</h3><pre>${esc(s.code)}</pre><ol>${s.notes.map(t=>'<li>'+format(t)+'</li>').join('')}</ol>`).join(''));break}
   case 'download':if(record.passed)download({code:record.result.code,trial_seed:record.result.trial_seed},'write-'+pad(n)).catch(e=>toast(e.message));break
  }
 }
 window.addEventListener('resize',()=>{if(page==='write')all('.writeBox,.wExtraCode').forEach(resize)});
 return {open,sidebar}
})();
