'use strict';
// 只生成选区和解释，是否过关仍由实际执行结果决定。
const Directions=(()=>{
 let targets=[],previous=null,problem='',source='',picked=-1;
 const field=()=>$('#editor'), inClass=()=>page==='class'&&slot>=0&&!!$('#guidance');
 const mask=s=>s.replace(/#[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g,v=>' '.repeat(v.length));
 const range=(m,n=0)=>m?{start:m.indices[n][0],end:m.indices[n][1]}:null;
 const atEnd=src=>({start:src.length,end:src.length});
 function early(i,src,r){
  const s=mask(src),extra=isExtra(i),out=[];
  const find=re=>Array.from(s.matchAll(re)).at(-1);
  const guess=find(/^[ \t]*guess\s*=[ \t]*([^\n;#]+)/dgm);
  const g=guess&&guess[1].trim(),value=g&&Number(g),gr=guess?{start:guess.indices[1][0],end:guess.indices[1][0]+g.length}:null;
  const actuals=Array.from(s.matchAll(/\bvalid_y\s*\[\s*(-?\d+)\s*\]/dg));
  const active=actuals.findLast(a=>Number(a[1])===r?.one_error?.index)||actuals.at(-1);
  const printed=/\bprint\s*\(/.test(s),aCall=/\babs\s*\(/.test(s);
  const add=(where,title,why,example='',put)=>out.push({...(where||atEnd(src)),title,why,example,put});
  const append=(title,why,example)=>add(null,title,why,example,(src&&!src.endsWith('\n')?'\n':'')+example);
  const guessLine=i===2?'guess = train_y.mean()':'guess = 40';
  if(i<=2&&!guess){
   const point=s.search(/^[ \t]*[a-zA-Z_]/m),p=point<0?src.length:point;
   add({start:p,end:p},'先写猜测值 guess','等号左边是变量名，右边是它要保存的值。',guessLine,
     (p>0&&src[p-1]!=='\n'?'\n':'')+guessLine+'\n');return out
  }
  if(i===0){
   if(!extra&&value!==40)add(gr,'把 '+g+' 改成 40','只改等号右边的数，保留 guess。','guess = 40','40');
   if(extra&&(!Number.isInteger(value)||value===40||r&&r.mae>=4)){
    add(gr,'换一个整数试试','绿色点是记录值。让橙线穿过点群中间，看看平均误差能否低于 4。','先试 41，之后自己选一个整数。')
   }
   if(!printed)append('显示你的猜测','print 会把变量的值送到下方控制台。','print(guess)');
   return out
  }
  if(i===1){
   const target=extra?1:0;
   if((g!==''&&Number.isFinite(value)?value:r?.values?.guess)!==40){
    add(gr,'把 '+g+' 改成 40','这次固定猜测值。只换记录，才能比较前后两次误差。','guess = 40','40')
   }
   const assignment=find(/^[ \t]*actual\s*=[ \t]*([^\n;]+)/dgm);
   const ref='valid_y['+target+']';
   if(!active){
    const malformed=find(/\bvalid_y\s*\[([^\]\n]*)\]/dg);
    if(malformed)add(range(malformed,1),'填入 '+target,'方括号里填编号。第 1 条的编号是 0，第 2 条是 1。',ref,String(target));
    else if(assignment)add(range(assignment,1),'取第 '+(target+1)+' 条实际值','valid_y 是验证答案。用方括号选择一条记录。',ref,ref);
    else{
     const pos=src.indexOf('\n',gr.end),p=pos<0?src.length:pos;
     add({start:p,end:p},'在猜测下面读取一条记录','valid_y 是验证答案，方括号里的编号从 0 开始。','actual = '+ref,'\nactual = '+ref)
    }
    return out
   }
   const idx=Number(active[1]);
   if(idx!==target){
    add(range(active,1),'选中 '+active[1]+'，输入 '+target,'保留方括号。编号从 0 开始，[1] 取第 2 条。',ref,String(target))
   }
   const diff=find(/((?:\bactual\b|\bvalid_y\s*\[\s*-?\d+\s*\]|\bguess\b)\s*-\s*(?:\bactual\b|\bvalid_y\s*\[\s*-?\d+\s*\]|\bguess\b))/dg);
   const exp=find(/^[ \t]*error[ \t]*=[ \t]*([^\n;]+)/dgm);
   if(!aCall||r&&!r.one_error){
    if(diff&&!aCall){
     add(range(diff),'给减法套上 abs( )','差值可能为负。abs 只保留相差多少。','abs('+diff[0]+')','abs('+diff[0]+')')
    }else if(exp){
     add(range(exp,1),'用这条记录和猜测算绝对差','先相减，再用 abs 去掉正负号。','abs(actual - guess)',assignment?'abs(actual - guess)':undefined)
    }else if(!out.length){
     append('计算并显示绝对差','用实际值减猜测值，abs 保留差距的大小。','print(abs('+(assignment?'actual':ref)+' - guess))')
    }
   }else if(!printed||r?.one_error&&!r.one_error.printed){
    const p=find(/\bprint\([ \t]*([^)\n]*)\)/dg);
    if(exp&&p)add(range(p,1),'把要打印的值换成 error','你已经算出了差值，最后把它显示出来。','print(error)','error');
    else append('打印算出的误差','print 的括号里要放计算结果。',exp?'print(error)':'print(abs('+ref+' - guess))')
   }
   return out
  }
  if(i===2){
   if(!/train_y\s*\.\s*mean\s*\(/.test(s)){
    add(gr,'用训练答案求平均值','train_y 包含 216 条训练答案。用它们的均值代替手填的猜测。','train_y.mean()','train_y.mean()')
   }else if(extra){
    if(!aCall||!active||active[1]!=='0'||!printed||r&&!r.passed)
     append('再打印第 1 条的绝对误差','沿用刚算出的 guess。第 1 条验证答案是 valid_y[0]。','print(abs(valid_y[0] - guess))')
   }else if(!printed)append('把均值显示出来','print 接收前面算出的结果。','print(guess)');
   return out
  }
  if(i===3){
   if(extra){
    if(!/valid_X\s*\[\s*-1\s*,\s*0\s*\]/.test(s)||!/valid_y\s*\[\s*-1\s*\]/.test(s)||!printed)
     append('追加最后一条记录','-1 表示最后一行。温度在第 0 列，答案只用行号。','print(valid_X[-1, 0], valid_y[-1])')
   }else{
    const a=Array.from(s.matchAll(/\blen\s*\(\s*(train_y|valid_y)\s*\)/dg));
    if(a.length>=2&&a.at(-1)[1]!=='valid_y')add(range(a.at(-1),1),'把最后一处 train_y 换成 valid_y','train 是训练集，valid 是验证集。前一行已经数过训练记录了。','len(valid_y)','valid_y');
    else if(!a.length)append('先数训练集的行数','len 可以数出数组里有多少条记录。','print(len(train_y))');
    else if(a.length===1)append('再数验证记录','换成验证答案，和训练行数比较。','print(len(valid_y))')
   }
   return out
  }
  const fit=find(/(\w+)\s*\.\s*fit\s*\(([^)]*)\)/dg),pred=find(/(\w+)\s*\.\s*predict\s*\(([^)]*)\)/dg);
  if(!/LinearRegression\s*\(/.test(s))add({start:0,end:0},'先建一个线性回归模型','这一课只用温度学习一条直线。','model = LinearRegression()','model = LinearRegression()\n');
  else if(!fit)append('先用训练数据拟合直线','给出温度和对应产率，顺序是 X 在前、y 在后。','model.fit(train_X, train_y)');
  else if(!pred)append('把预测存进 pred','只给验证温度，让模型预测答案。','pred = '+fit[1]+'.predict(valid_X)');
  else if(pred[2].trim()!=='valid_X')add(range(pred,2),'在 predict 括号里填 valid_X','模型用验证温度预测油产率。不要把答案 valid_y 交给它。','predict(valid_X)','valid_X');
  else if(i===4){
   if(!extra&&!printed)append('显示前 3 条预测','切片 [:3] 取最前面的 3 条。','print(pred[:3])');
   else if(extra&&(!aCall||!active||!/pred\s*\[/.test(s)||!printed||r&&!r.passed))append('追加第一条预测的误差','pred[0] 和 valid_y[0] 是同一条记录的预测和答案。','print(abs(pred[0] - valid_y[0]))')
  }else{
   const mae='mean_absolute_error(valid_y, pred)',p=find(/print\s*\(\s*(pred\s*\[\s*:\s*3\s*\])\s*\)/dg);
   if(!/mean_absolute_error\s*\(/.test(s)){
    if(!extra&&p)add(range(p,1),'把前三条预测换成 MAE','给函数传入真实答案和预测值。外面的 print 保留。',mae,mae);
    else append('打印函数算出的 MAE','要比较同一批验证记录。','print('+mae+')')
   }else if(extra&&(!aCall||!s.includes('mean(')||r&&!r.passed))append('自己再算一次 MAE','逐条相减，取绝对值，再对 72 个误差求平均。','print(abs(valid_y - pred).mean())')
  }
  return out
 }

 const lineAt=(s,p)=>s.slice(0,p).split('\n').length;
 function errorHint(src,err,steps){
  const match=err.match(/第\s*(\d+)\s*行/);
  if(!match)return steps;
  const lines=src.split('\n'),i=Math.min(+match[1],lines.length)-1;
  const line=lines[i]||'',at=lines.slice(0,i).reduce((n,s)=>n+s.length+1,0);
  const existing=steps.find(t=>lineAt(src,t.start)<=i+1&&lineAt(src,t.end)>=i+1);
  if(existing&&(/max_dept\b/.test(line)||/predict\(\s*\)/.test(line)))return [existing];
  if(slot===1){
   const malformed=line.match(/\b\d+\s*\[\s*-?\d+\s*\]/);
   if(malformed)return [{start:at+malformed.index,end:at+malformed.index+malformed[0].length,title:'恢复验证答案的变量名',why:'写成 valid_y[下标]，只替换方括号里的数字。'}]
  }
  const comma=err.match(/第 (\d+) 个字符后缺少英文逗号/);
  if(comma){
   const pos=at+Array.from(line).slice(0,Number(comma[1])).join('').length;
   return [{start:pos,end:pos,title:'这里缺少英文逗号',why:'即使分两行写，两个参数之间也要用逗号隔开。',put:','}]
  }
  const pred=line.match(/\.predict\s*\(\s*valid_X\s*$/),next=lines[i+1]||'';
  if(pred&&/^\s*print\s*\(/.test(next)){
   const moved=(next.match(/\)/g)||[]).length-(next.match(/\(/g)||[]).length===1&&next.trimEnd().endsWith(')');
   const tail=moved?'\n'+next.trimEnd().slice(0,-1):'';
   return [{start:at+line.length,end:at+line.length+(moved?1+next.length:0),title:moved?'把多出来的右括号移回上一行':'给 predict 补上右括号',why:'在 valid_X 后面用 ) 结束预测，下一行的 print 才能单独运行。',put:')'+tail}]
  }
  const near=line.match(/[，。；：（）“”‘’【】]/);
  const errText=err.replace(/^第\s*\d+\s*行[，：: ]*/,'');
  if(near){
   const put=',.;:()""\'\'[]'['，。；：（）“”‘’【】'.indexOf(near[0])];
   return [{start:at+near.index,end:at+near.index+1,title:'把中文符号 '+near[0]+' 改成 '+put,why:'代码里的分隔符和括号用英文半角输入。',put}]
  }
  if(existing&&/括号里|方括号|没有填写/.test(errText))return [existing];
  const name=Array.from(line.matchAll(/\b[a-zA-Z_]\w*\b/g)).filter(m=>errText.includes(m[0])).sort((a,b)=>b[0].length-a[0].length)[0];
  const pos=at+(name?.index??0);
  return [{start:pos,end:pos+(name?.[0].length??line.length),title:name?'先检查 '+name[0]:'先检查这一行',why:errText||'查看控制台说明。'}]
 }
 function markBlocks(){
  if(!isKit()||slot<0)return;
  for(const row of all('.workPiece[data-row]')){
   const part=kitState.parts[+row.dataset.row];
   row.classList.toggle('guidedPiece',!!part&&targets.some(t=>t.start>=part.start&&t.start<=part.end))
  }
 }
 function markCode(){
  const ed=field(),s=ed.value,lines=s.split('\n');
  const pos=targets.map((t,j)=>({...t,j})).sort((a,b)=>a.start-b.start);
  let offset=0;
  const html=[],nums=[];
  lines.forEach((line,i)=>{
   const row=pos.filter(t=>t.start<=offset+line.length&&t.end>=offset);
   let next=0,node='';
   for(const t of row){
    const start=Math.max(next,t.start-offset),end=Math.min(line.length,t.end-offset);
    if(start>end)continue;
    node+=hi(line.slice(next,start))+'<mark data-attention="'+t.j+'" class="'+(t.j===picked?'chosenSpot ':'')+(start===end?'insertSpot':'')+'">'+hi(line.slice(start,end))+'</mark>';
    next=end
   }
   html.push(node+hi(line.slice(next)));
   nums.push(row.length?'<span class="hotNum">'+(i+1)+'</span>':String(i+1));
   offset+=line.length+1
  });
  $('#paint').innerHTML=html.join('\n')+'\n ';$('.lines').innerHTML=nums.join('\n');
  markBlocks();sync()
 }
 function render(){
  if(!inClass())return;
  const ed=field(),src=ed.value,r=live&&live.code===src?live:null;
  source=src;
  const completeRound=Drill.done(slot),deep=Drill.extra(slot);
  const completed=!!r?.passed||completeRound&&!problem,solo=slot>=6&&state.solo?.[slot];
  const toggle=$('[data-act="solo"]');
  if(toggle){
   toggle.innerHTML=ic('code')+(solo?'恢复分步提示':'隐藏提示，独立练');
   toggle.setAttribute('aria-pressed',String(Boolean(solo)));
   $('[data-act="help"]').hidden=!!solo||completeRound;
  }
  const pro=$('.lessonMain [data-act="proEditor"]');
  if(pro)pro.hidden=!Pieces.split(src).some(p=>p.kind==='model');
  let steps=completed?[]:deep?Drill.directions(src,r):slot<6?early(slot,src,r):modelDirections(slot,src,r,hist(),problem);
  if(problem)steps=errorHint(src,problem,steps);
  if(!steps.length&&!completed&&r&&!r.demo&&!r.advanced&&!current().challenge&&$('#feedback .feedback:not(.good)')){
   const note=$('#feedback .feedback div')?.textContent;
   if(note)steps=[{start:src.lastIndexOf('\n')+1,end:src.length,title:'再核对一次输出',why:note}]
  }
  targets=solo?[]:steps.filter(t=>t.start>=0&&t.end<=src.length&&t.start<=t.end).slice(0,3);
  const box=$('#guidance'),raw=s=>'<code>'+esc(s)+'</code>';
  const status=completeRound&&problem?'先修正报错':completed&&slot===20&&r?.r2<0?'代码通过 · 验证 R² 仍为负':solo&&!completed?'独立练习':completed?(r?.usedAssist?'已完成 · 用过填入':'本课已完成'):problem?'先修正报错':deep?(r?.advanced?'上一步通过':'动手练习'):r?.advanced?'第一步完成':targets.length?(r&&!r.demo?'还需改 '+targets.length+' 处':'从这里开始'):'下一步';
  const prompt=slot===20&&r?.r2<0?'验证 R² 仍为负。还需改进。':deep&&r&&!r.advanced&&!r.demo&&!problem&&solo?($('#feedback .feedback div')?.textContent||'按当前任务独立操作。'):solo&&!completed?(problem?'请核对控制台里的行号和报错。':r&&!r.demo?'查看本次分数和运行反馈，自己决定下一步。':'自己写代码和选参数。仍可悬停查词。'):completed?('已完成 '+Drill.count(slot)+(slot>=2?' 项。点「空白复验」试试从头写。':' 项，可继续实验。')):deep?'可按需查看提示':targets.length?(slot===1&&r?.one_error?.printed?'abs 和 print 已写对':'点行号定位代码'):problem?problem:current().challenge&&r&&current().rounds(r,hist()).length>=3?'这一档的验证 R² 最高，再运行一次确认。':'运行代码，检查当前写法。';
  const buttons=targets.map((t,j)=>{
   const line=lineAt(src,t.start),append=t.start===t.end&&t.start===src.length&&src.length&&!src.endsWith('\n');
   const place=append?'第 '+line+' 行后':'第 '+line+' 行';
   const action=append?'点「定位到第 '+line+' 行后」，按 Enter 换行。':'';
   let put=t.put;
   if(slot>=6&&t.example&&t.start===t.end&&(t.start===src.length||!t.start||src[t.start-1]==='\n')&&/^(?:\w+\s*=|\w+\.\w+\(|print\()/.test(t.example))
    put=(append?'\n':'')+t.example+(t.start<src.length?'\n':'');
   if(typeof put==='string')t.put=put;
   const text=String(t.title).slice(0,90);
   return `<div class="cueItem"><button type="button" data-locate="${j}" aria-controls="editor" title="选中 Python 中对应的位置"><b>${ic('target',15)}定位到${place}</b><span>${esc(text)}</span></button><div class="cueExplain">${esc(action+t.why)}</div>${t.example&&slot>=6?'<div class="cueEg">'+raw(t.example)+'</div>':''}${typeof put==='string'?'<button type="button" class="cueApply" data-write-step="'+j+'" title="只修改这一处，不会运行代码">'+ic('edit',13)+(t.start===t.end?'帮我插入':'帮我填入')+'</button>':''}</div>`
  }).join('');
  const undo=previous?.after===src?'<button type="button" class="cueUndo" data-undo-step>撤销写入</button>':'';
  box.className=(completed?'isPass':problem?'isErr':targets.length?'hasSteps':'isReady');
  box.innerHTML=`<div class="cueLead"><strong>${ic(completed||r?.advanced?'check':problem?'info':'target',17)}${status}</strong><small>${esc(prompt)}</small>${undo}</div>${buttons}${!targets.length&&!completed&&!problem?'<button class="cueRun" data-run-step>'+ic('run',15)+'运行代码</button>':''}${completed?'<button class="cueRun" data-continue-step>'+(slot===lessons.length-1?'去独立项目':'下一课')+ic('right',15)+'</button>':''}`;
  const run=$('.runbar [data-act="run"]');
  run.title=targets.length?'运行后检查本步的 '+targets.length+' 处提示':'运行并核对当前代码';
  markCode()
 }
 function select(start,end){
  if(!inClass())return;
  const ed=field(),style=getComputedStyle(ed),line=lineAt(ed.value,start),height=parseFloat(style.lineHeight);
  ed.focus({preventScroll:true});ed.setSelectionRange(start,end);
  ed.scrollTop=Math.max(0,(line-2.5)*height);
  const mark=$('#paint .chosenSpot');
  const edge=mark?mark.offsetLeft+mark.offsetWidth:0;
  ed.scrollLeft=edge<=ed.clientWidth-12?0:Math.max(0,Math.min(mark.offsetLeft-12,edge-ed.clientWidth+38));
  sync();
  if(isKit()){
   const i=kitState.parts.findIndex(t=>t.start<=start&&t.end>=start);
   highlightRow(i,true);paintRange();
  }
  const b=ed.getBoundingClientRect(),top=b.top+parseFloat(style.paddingTop)+height*(line-1)-ed.scrollTop;
  if(top<$('#top').offsetHeight+8||top+height>innerHeight-16)window.scrollBy(0,top-innerHeight*.48);
 }
 function revealHelp(area){
  requestAnimationFrame(()=>{if(area.isConnected&&(area.getBoundingClientRect().bottom>innerHeight||area.getBoundingClientRect().top<$('#top').offsetHeight))area.scrollIntoView({block:'center'})})
 }
 function after(error,auto){
  if(!inClass())return;
  problem=error;picked=-1;$('#guidance').style.minHeight='';

  if(isKit()&&(slot===1||live?.basicPassed||live?.passed))renderShelf();
  if(slot===1&&!error&&live?.one_error?.printed){
   const printed=$('#output pre').textContent.trim(),approx=num(live.one_error.delta,3);
   if(printed.length>10&&Math.abs(Number(printed)-live.one_error.delta)<1e-8){
    const raw=$('#output pre');
    raw.insertAdjacentHTML('beforebegin','<div class="roundRead"><strong>≈ '+esc(approx)+'</strong> 个百分点 <details><summary>看 Python 原值</summary><small>计算机存储小数时会有很小的误差，和右图一样，这里保留三位小数。</small></details></div>');
    $('#output .roundRead details').append(raw)
   }else if(/^-?\d+(?:\.\d+)?(?:\s+-?\d+(?:\.\d+)?)+$/.test(printed)&&/\.\d{6,}/.test(printed)){
    const raw=$('#output pre'),display=printed.replace(/-?\d+(?:\.\d+)?/g,x=>Number(x).toFixed(3));
    raw.insertAdjacentHTML('beforebegin','<div class="multiRead"><strong>'+esc(display)+'</strong><details><summary>保留三位小数 · 看 Python 原值</summary></details></div>');
    $('#output .multiRead details').append(raw)
   }
  }
  render();
  if(!auto){
   const box=$('#guidance');
   const dest=targets[0];
   if(!error&&live?.advanced&&(!Drill.doc(slot)||slot===0||slot===1)&&dest&&!$('#dialog').open){
    if(document.activeElement===field() || (!isKit()&&matchMedia('(pointer:fine)').matches)){
     picked=0;markCode();select(dest.start,dest.end)
    }else field().setSelectionRange(dest.start,dest.end)
   }
   if(box.getBoundingClientRect().top<$('#top').offsetHeight||box.getBoundingClientRect().top>innerHeight-40)box.scrollIntoView({block:'start'})
  }
 }
 function start(){previous=null;problem='';picked=-1;render()}
 function toggleSolo(){
  if(!inClass()||slot<6)return;
  state.solo??={};state.solo[slot]=!state.solo[slot];save();
  previous=null;picked=-1;hint=0;$('#hints').hidden=true;$('#guidance').style.minHeight='';render()
 }
 function change(){
  if(!inClass())return;
  problem='';picked=-1;
  if(previous&&field().value!==previous.after)previous=null;
  const panel=$('#guidance');
  if(!panel.style.minHeight&&innerWidth>680)panel.style.minHeight=panel.getBoundingClientRect().height+'px';
  render();
  if(slot===1&&(!live||live.code!==field().value)&&view==='plot')single()
 }
 document.addEventListener('click',e=>{
  const el=e.target.closest('#guidance button');
  if(!el||!inClass()||pending||busy)return;
  const ed=field();if(ed.value!==source){change();return}
  if(el.hasAttribute('data-run-step'))return runLesson();
  if(el.hasAttribute('data-continue-step'))return guard(()=>act('next'));
  if(el.hasAttribute('data-undo-step')){
   if(previous?.after!==ed.value)return;
   ed.value=previous.before;state.guided[previous.stage]=previous.old;previous=null;changed();return
  }
  const j=+(el.dataset.locate??el.dataset.writeStep),t=targets[j];
  if(!t)return;
  if(el.dataset.locate!==undefined){
   picked=j;markCode();select(t.start,t.end);
   for(const b of all('#guidance [data-locate]'))b.classList.toggle('isPicked',b===el);
   return
  }
  if(typeof t.put!=='string')return;
  const next=source.slice(0,t.start)+t.put+source.slice(t.end);
  if(next.length>6000||next.split('\n').length>120){toast('超过本课代码长度，请先精简草稿。');return}
  const stage=slot+'-'+Number(isExtra(slot));state.guided??={};
  previous={before:source,after:next,stage,old:state.guided[stage]};state.guided[stage]=next;
  ed.setRangeText(t.put,t.start,t.end,'end');changed();
  select(t.start+t.put.length,t.start+t.put.length)
 });

 function historyTable(hh){
  if(!hh.length)return '<p>运行后这里会记录你选的每一条和对应的误差。</p>';
  const rows=hh.map((a,i)=>{
   const e=a.one_error;
   return [i+1,e?'第 '+(e.index+1)+' 条':'—',e?.guess??a.values?.guess??'—',num(e?.delta,3),num(e?.actual,3),e?'valid_y['+e.index+']':'—',e?(e.printed?'已打印':'未打印'):'未记录单条误差']
  });
  return '<div class="singleHistory">'+tablesHTML(['次数','取哪条','猜测','绝对误差','实际值','取值代码','输出'],rows.reverse())+'</div>'
 }
 function single(){
  if(view!=='plot'){
   const r=live?.code===field().value?live:null;
   $('#resultbar').innerHTML='<div class="tabs">'+btn('plot','单条误差','target','')+btn('points','数据表','table','chosen')+'</div><span class="resultBadge">验证记录</span>';
   const box=$('#result');box.className='';
   box.innerHTML=r?.points?.length?tablesHTML(['验证记录','取值代码','实际油产率','你的猜测','绝对误差'],r.points.map((p,j)=>['第 '+(j+1)+' 条','valid_y['+j+']',num(p.y,3),num(p.pred,3),num(Math.abs(p.pred-p.y),3)])):'<div class="onePanel">运行本课代码后，在这里查看 72 条验证记录的编号和实际值。</div>';
   return true
  }
  const src=field().value,r=live?.code===src?live:null,e=r?.one_error;
  const target=Drill.row(),pts=r?.points||[];
  const expr=mask(src).match(/\bvalid_y\s*\[\s*(\d+)\s*\]/),idx=e?.index??(expr?Number(expr[1]):-1);
  const g=e?.guess??r?.values?.guess,actual=e?.actual??pts[idx]?.y,hasPair=Number.isFinite(g)&&Number.isFinite(actual);
  const nextTarget=idx>=0&&target!==idx&&r?.advanced;
  const begin=target<=1?0:target-1;
  const data=pts.length?pts.slice(begin,begin+3).map(p=>p.y):[null,null,null];
  $('#resultbar').innerHTML=`<div class="tabs">${btn('plot','单条误差','target','chosen')}${btn('points','数据表','table','')}</div><span class="resultBadge">${r?'本次运行':'先看编号'}</span>`;
  const box=$('#result');box.className='';
  const dec=n=>Number(n.toFixed(3)).toString();
  const rows=data.map((v,j)=>{const i=begin+j;return `<div class="samplePick ${idx===i?'usedRow':''} ${target===i?'goalRow':''}"><b>第 ${i+1} 条</b><code>valid_y[${i}]</code>${v==null?'':'<strong>'+num(v,3)+'</strong>'}<span>${idx===i&&target===i?'当前目标':target===i?(nextTarget?'下步目标':'本步目标'):idx===i?(r?'本次取值':'代码所选'):''}</span></div>`}).join('');
  let panel=`<div class="oneHead"><b>方括号里的编号从 0 开始</b><small>实际油产率 · wt%</small></div><div class="oneList">${rows}</div>`;
  if(hasPair){
   const raw=actual-g,diff=Math.abs(raw),sign=raw<0?'猜高了':raw>0?'猜低了':'猜中了';
   panel+=`<div class="oneSum"><div><b>${nextTarget?'本次结果 · ':''}第 ${idx+1} 条 · ${sign}</b><span>${e?.printed?'已打印绝对误差':e?'已计算，待打印':'绝对误差示范'}</span></div>
   <div class="calcRow"><div><small>实际值</small>${dec(actual)}</div><i>−</i><div><small>猜测值</small>${dec(g)}</div><i>=</i><div><small>带符号的差</small>${dec(raw)}</div><i>→</i><div><small>取绝对值</small>${num(diff,3)}</div></div>
   <p>${e?.printed?'误差为 '+num(diff,3)+' 个百分点。这里保留三位小数。':'用 abs(实际值 - 猜测值) 得到差距大小，再用 print 显示。'}</p></div>`
  }else panel+='<div class="oneEmpty">'+(live?.code&&live.code!==src?'代码已改，运行后查看新结果。':'运行代码，看你取到了哪一条、猜高还是猜低。')+'</div>';
  if(hasPair&&r.mae!=null)panel+='<details class="oneMore"><summary>这和平均误差 MAE 有什么区别？</summary>上面只算第 '+(idx+1)+' 条。把 72 条记录的绝对误差加起来再除以 72，这次得到 '+num(r.mae,3)+' 个百分点。</details>';
  box.innerHTML='<div class="onePanel">'+panel+'</div>';return true
 }
 return {start,toggleSolo,change,after,markBlocks,select,single,revealHelp,historyTable}
})();
