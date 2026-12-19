'use strict';

// 初始化只改本课。旧记录继续留在总表，当前轮次单独用于过关判定。
function askLessonReset(){
 if(page!=='class'||slot<0)return;
 if(busy){toast('运行结束后再初始化本课。');return}
 dialog('初始化第 '+pad(slot+1)+' 课 · '+current().nav,
  '<div class="resetChoices"><p>只影响这一课。其他课程、实验记录、个人默认参数和空白复验都会保留。</p>'+
  btn('restoreCode','<b>只还原代码</b><small>回到'+(Drill.doc(slot)?'上次通过时的':isExtra(slot)?'第 2 步开始时的':'本课最初的')+'代码，保留当前步骤和成绩。</small>','code','resetChoice')+
  btn('restartLesson','<b>从头重练本课</b><small>恢复最初代码，清除本课完成标记和提示记录。原来的成绩不参与新一轮判定。</small>','reset','resetChoice')+
  '<div class="actions">'+btn('close','取消','','outline')+'</div></div>');
}
function clearLessonUndo(){
 const note=$('#resetNote');
 if(note){note.hidden=true;note.replaceChildren();note.snapshot=null}
}
function resetLesson(full){
 if(page!=='class'||slot<0||busy)return;
 const i=slot,build=!!isKit(),keys=[['drafts',i],['warm',i],['guided',i+'-0'],['guided',i+'-1'],['shown',i],['lessonRounds',i],['drills',i]];
 const snapshot={i,done:state.done.includes(i),items:keys.map(([name,key])=>[name,key,state[name]?.[key]])};
 $('#dialog').close();
 if(full){
  const next=lessonRound(i)+1;
  for(const [name,key] of keys)if(state[name])delete state[name][key];
  state.done=state.done.filter(x=>x!==i);
  state.lessonRounds??={};state.lessonRounds[i]=next
 }else state.drafts[i]=Drill.finished(i)?.code??(isExtra(i)?state.warm[i]:current().code);
 go(i,build);
 const note=$('#resetNote');note.snapshot=snapshot;note.hidden=false;
 note.innerHTML='<span>'+(full?'已回到本课起点，旧成绩可在「实验记录」查看。':'已还原代码，学习进度不变。')+'</span>'+btn('undoLesson','撤销初始化','reset','link')
}
function undoLessonReset(){
 const snapshot=$('#resetNote')?.snapshot;
 if(!snapshot||slot!==snapshot.i||page!=='class')return;
 for(const [name,key,value] of snapshot.items){
  if(value===undefined){if(state[name])delete state[name][key]}
  else{state[name]??={};state[name][key]=value}
 }
 if(snapshot.done&&!state.done.includes(slot))state.done.push(slot);
 go(slot,!!isKit());toast('已恢复初始化前的代码和进度。')
}

function codeHelpLabel(){
 return '<button type="button" class="wordHelp" title="鼠标停在代码上，或将光标移到词中按 Alt + /">'+ic('info',14)+'<b>悬停看解释</b></button>'
}
(()=>{
 const terms={
  guess:['变量 · 猜测值','你给出的油产率预测。把一个数字存进 guess 后，每条记录都先用这个数来猜。'],
  actual:['变量 · 实际值','取出的记录值。把它与同一条的预测相减，就知道猜高了还是猜低了。'],
  error:['变量 · 误差','这个名字用来存算出的误差。用 abs 取绝对值后，只看相差多少，不分高低。'],
  difference:['变量 · 差值','存下两数相减的结果。用猜测减实际值时，正数表示猜高了。'],
  train_y:['训练答案','216 条训练记录的油产率。模型用它来学习，求平均也可以得到一个基准猜测。'],
  valid_y:['验证答案','留出的 72 条油产率，用来核对预测。编号从 0 开始，[0] 取第 1 条，[1] 取第 2 条。'],
  train_X:['训练输入','216 行实验条件，默认只有温度这一列。行号和列号都从 0 开始。'],
  valid_X:['验证输入','留出的 72 行温度。模型只看这些条件来预测，随后才和 valid_y 核对。'],
  train_data:['训练表','216 行可选的实验条件。把列名放在方括号里，取出模型要学的输入。'],
  valid_data:['验证表','72 行留出的实验条件。预测时要选和训练时相同的列，顺序也要一致。'],
  cols:['变量 · 列名列表','记下要交给模型的条件，例如温度、配比。训练和验证都用这份清单取列。'],
  X:['变量 · 训练输入','每行代表一条实验，每列代表一种条件。通常将 X 和训练答案一起传给 fit。'],
  V:['变量 · 验证输入','用来检验模型的新条件。列名和顺序应与训练时一致，再交给 predict。'],
  pred:['变量 · 预测结果','模型给每条输入算出的油产率。pred[0] 取第 1 条预测，和第 1 条答案配对。'],
  model:['变量 · 模型','先把模型存在这个名字里。用 model.fit 学习规律，再用 model.predict 做预测。'],
  print:['函数 · 显示结果','把括号里的内容显示在下方控制台。它只负责显示，计算要在打印前或括号里完成。'],
  abs:['函数 · 取绝对值','把负数变成正数，正数和零保持不变。例如 abs(-3) 得到 3。常用来算相差多少。'],
  mean:['函数 · 平均值','把所有数相加，再除以个数。例如 2 和 6 的平均值是 4。'],
  std:['函数 · 标准差','衡量一组数分散的程度。数值越大，数据通常离平均值越远。'],
  len:['函数 · 统计数量','返回有多少项。对表格或二维输入使用时，得到行数。'],
  round:['函数 · 保留小数','第二个数指定保留几位小数。例如 round(3.14159, 2) 得到 3.14。'],
  head:['方法 · 看前几行','只取表头下的几条记录。head(3) 取前 3 行，方便核对列和单位。'],
  Series:['函数 · 建一列数据','把一组数变成 pandas 的一列，接着可以用 describe() 查看统计信息。'],
  describe:['方法 · 统计摘要','列出数量、平均值、最小值、最大值等，先了解数据的大致范围。'],
  fit:['方法 · 训练模型','先传实验条件，再传对应答案。模型从每对条件和答案里学习规律，训练后就能做预测。'],
  predict:['方法 · 做预测','把新条件交给已经训练好的模型。每行得到一个预测值，这一步不传答案。'],
  mean_absolute_error:['函数 · 平均绝对误差 MAE','把每条预测与答案相差的绝对值取平均。越接近 0 越好，单位和目标相同。'],
  root_mean_squared_error:['函数 · 均方根误差 RMSE','先平方误差，再取平均，最后开方。它对大误差更敏感，越小越好。'],
  r2_score:['函数 · 决定系数 R²','同一批答案上，1 表示完全吻合，0 表示和总猜这批答案的平均值一样，负数表示更差。'],
  LinearRegression:['模型 · 线性回归','给每个输入学一个系数，再把各列的贡献加起来。适合先检验简单的线性关系。'],
  Ridge:['模型 · 岭回归','在线性回归上限制过大的系数。alpha 越大，限制越强，过大时可能学得不够。'],
  KNeighborsRegressor:['模型 · 近邻回归','找出条件最相近的几条训练记录，用它们的答案来预测。邻居数由 n_neighbors 决定。'],
  DecisionTreeRegressor:['模型 · 决策树','一步步按条件分组，例如先按温度高低分开。新记录沿分支走到最后一组，得到预测。'],
  RandomForestRegressor:['模型 · 随机森林','训练多棵有差异的决策树，再把预测取平均。树数由 n_estimators 决定。'],
  import:['关键字 · 导入','把需要的库或工具引入当前代码，后面就能按名字调用。'],
  from:['关键字 · 指定来源','写明工具所在的库或模块，然后用 import 选出要用的工具。'],
  as:['关键字 · 取简称','为导入的库起一个短名字。例如 import numpy as np 之后可以写 np.mean。'],
  True:['布尔值 · 开','表示条件成立，或打开这个选项。'],False:['布尔值 · 关','表示条件不成立，或关闭这个选项。'],
  None:['特殊值 · 未指定','没有指定具体数值。具体含义取决于参数，例如 max_depth=None 表示不设树深上限。'],
  '=':['符号 · 赋值','先算出右边的内容，再把结果用左边的名字保存。后面可以重复使用这个名字。'],
  '-':['符号 · 减号','两个数相减时，顺序决定正负。单独写在数字前面表示负数。'],
  '+':['符号 · 加号','把两边的数字相加。'],'*':['符号 · 乘号','把两边的数字相乘。'],'/':['符号 · 除号','左边除以右边，右边不能是 0。'],
  '.':['符号 · 取用工具','点号后面是前面对象提供的工具。例如 model.fit 就是这个模型的训练方法。'],
  ',':['符号 · 分隔','把不同的输入、列名或选项分开。注意使用英文逗号。'],
  ':':['切片 · 取连续多项','冒号前是开始位置，后是停止位置，不包含停止位置。[:3] 取前 3 项。']
 };
 const libs={numpy:'用来对一组数一起做运算，例如求平均值。',pandas:'用来整理表格、查看一列数据的统计信息。',sklearn:'提供机器学习模型和评分函数。',linear_model:'提供线性回归与岭回归。',neighbors:'提供近邻模型。',ensemble:'提供把多个模型组合起来的方法，例如随机森林。',tree:'提供按条件分组预测的决策树。',metrics:'提供计算误差和 R² 等成绩的函数。'};
 libs.np=libs.numpy;libs.pd=libs.pandas;
 const own=(obj,key)=>Object.hasOwn(obj,key);
 const words=/#.*|"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|[\p{ID_Start}_][\p{ID_Continue}]*|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[()[\]=:,.+*/-]/gu;
 const identifier=/^[\p{ID_Start}_]/u;
 const toText=s=>s.length>72?s.slice(0,69)+'…':s;
 function describe(src,at,w,run){
  const before=src.slice(0,at),after=src.slice(at+w.length),line=before.split('\n').length;
  const left=before.split('\n').at(-1),right=after.split('\n')[0],row=left+w+right;
  const pos=line+'.'+new TextEncoder().encode(left).length;
  const value=run?.wordValues?.[pos],valueText=value!=null?'本次运行得到 '+value:'';
  const tip=(kind,body,detail='')=>({kind,body,detail,name:toText(w)});
  const scope=before.replace(/#.*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g,'');
  const call=/([A-Za-z_]\w*)\s*\([^()]*$/.exec(scope);
  const key=call&&Object.keys(classes).find(m=>classes[m]===call[1]);
  const arg=scope.match(/([\w]+)\s*=\s*$/)?.[1];
  const param=key&&(after.trimStart().startsWith('=')?w:w==='='?scope.match(/(\w+)\s*$/)?.[1]:arg);
  if(param&&own(ParamCatalog[key],param)){
   const data=ParamCatalog[key][param];
   return tip('参数 · '+data.label,data.help,models[key]+'  ·  '+param+' = '+toText(src.slice(at+(w===param?w.length:0)).replace(/^\s*=?\s*/,'').split(/[,)\n]/)[0]))
  }
  if(own(libs,w)&&(/^\s*(?:from|import)\b/.test(row)||right.trimStart().startsWith('.')))return tip('工具库',libs[w]);
  if(/^['"]/.test(w)){const col=w.slice(1,-1);return own(names,col)?tip('输入列 · '+names[col],'引号说明这是一段文字。把列名写进清单，就能从数据表中选取这一列。'):tip('字符串','引号里的内容是一段文字，Python 会按原样读取。')}
  if(w==='['||w===']'||/^\d+$/.test(w)&&/\[[^\]]*$/.test(left)){
   const start=w==='['?at:before.lastIndexOf('['),end=src.indexOf(']',start);
   const host=src.slice(0,start).match(/([\p{ID_Continue}]+)\s*$/u)?.[1];
   const slice=src.slice(start+1,end<0?at+w.length:end).trim();
   if(!host)return tip('列表','把多个项目放在方括号里，用英文逗号隔开。');
   const idx=slice.split(',').map(t=>t.trim());
   const order=s=>Number(s)<0?'倒数第 '+Math.abs(Number(s)):'第 '+(Number(s)+1);
   if(idx.every(t=>/^-?\d+$/.test(t))){
    const offset=src.slice(0,start+1)+src.slice(start+1).match(/^\s*/)[0];
    const lines=offset.split('\n');
    const res=run?.wordValues?.[lines.length+'.'+new TextEncoder().encode(lines.at(-1)).length];
    return tip('下标 · 按位置取值','Python 从 0 开始编号。[0] 是第 1 条，[1] 是第 2 条，[-1] 是最后一条。',host+'['+slice+'] 取'+order(idx[0])+(idx.length>1?' 行、'+order(idx[1])+' 列':' 条')+(res?'，得到 '+res:''))
   }
   return slice.includes(':')?tip(...terms[':']):tip('按列取值','从左边这张表里，取出方括号中指定的列。')
  }
  if(w==='('||w===')')return tip('圆括号','函数名后面的括号表示调用它。先算最里面的内容，再交给外层函数。');
  if(/^(?:\d|\.\d)/.test(w))return tip('数值','可以直接在这里修改数字，运行后观察输出怎么变。',toText(row.trim()));
  const varName=identifier.test(w)&&!(own(terms,w)&&!['guess','actual','error','difference','X','V','cols','model','pred'].includes(w));
  if(varName){
   const assign=/^\s*=(?!=)/.test(right);
   const rows=src.split('\n');let def=-1,expr='';
   for(let j=line-1-(assign?0:1);j>=0;j--){
    const m=rows[j].match(/^\s*([\p{ID_Start}_][\p{ID_Continue}]*)\s*=\s*(.+)$/u);
    if(m&&m[1]===w){def=j;expr=m[2].split('#')[0].trim();break}
   }
   const source=def<0?'':(assign?'这里存入 ':'来自第 '+(def+1)+' 行 · ')+toText(expr);
   const formula=expr.match(/^valid_y\[\s*(-?\d+)\s*\]/);
   let body=own(terms,w)?terms[w][1]:'';
   if(formula)body='从验证答案里取'+(Number(formula[1])<0?'倒数第 '+Math.abs(Number(formula[1])):'第 '+(Number(formula[1])+1))+' 条油产率。方括号里的位置从 0 开始数。';
   else if(expr.includes('.predict('))body=terms.pred[1];
   else if(/^(?:np\.)?abs\(/.test(expr))body='存下取绝对值后的结果。若括号里是两数的差，就表示它们相差多少。';
   else if(expr.includes('mean(')&&expr.includes('train_y'))body='把训练集的油产率取平均，用一个数作为每条记录的预测。';
   else if(Object.values(classes).some(c=>expr.startsWith(c+'(')))body=terms.model[1];
   if(w==='error'&&expr&&!/abs\s*\(/.test(expr)&&expr.includes('-'))body='这里存的是带正负号的差。用实际值减猜测值，负数表示猜高了。用 abs 包住减法就得到绝对误差。';
   if(!body)body=def>=0?'这是你取的名字。把右边算出的结果存起来，以后写这个名字就能再次用它。':'没有在前面的代码里找到这个名字。检查大小写，或先给它赋值。';
   return tip(own(terms,w)?terms[w][0]:def>=0?'自定义变量':'待定义的名字',body,[valueText,source].filter(Boolean).join('  ·  '))
  }
  if(own(terms,w))return tip(...terms[w],valueText||(/^(print|fit|predict|abs|mean|round|len)$/.test(w)?toText(row.trim()):''));
 }

 const sources='#editor,#blankEditor,.writeBox,.wExtraCode,.writeRead code,.wFixed,#params,.rawEdit,#proCode,.walkstep code,.inlineRaw,#dialog pre:not(.error),.itemPiece code';
 let timer,anchor,card,underline,owner;
 function dismiss(){
  clearTimeout(timer);timer=null;anchor=null;owner?.removeAttribute('aria-describedby');owner=null;
  card?.remove();underline?.remove();card=underline=null
 }
 // textarea 覆盖着语法着色层。对真实字形取坐标，不按字符宽度猜测。
 function mirror(ed){
  if(ed.id==='editor')return $('#paint');
  if(!(ed instanceof HTMLTextAreaElement))return ed;
  const copy=document.createElement('div'),style=getComputedStyle(ed),b=ed.getBoundingClientRect();
  for(const k of ['font','fontVariantLigatures','letterSpacing','lineHeight','tabSize','textIndent','padding','whiteSpace','overflowWrap','wordBreak'])copy.style[k]=style[k];
  Object.assign(copy.style,{boxSizing:'border-box',position:'fixed',visibility:'hidden',pointerEvents:'none',left:b.left+ed.clientLeft-ed.scrollLeft+'px',top:b.top+ed.clientTop-ed.scrollTop+'px',width:ed.clientWidth+'px'});
  copy.textContent=ed.value;document.body.append(copy);return copy
 }
 function locate(ed,point,index){
  const node=mirror(ed),area=ed.getBoundingClientRect(),input=ed instanceof HTMLTextAreaElement;
  try{
   const src=input?ed.value:node.textContent;
   if(!src||src.length>12000||!node.textContent.startsWith(src))return;
   const walk=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),range=document.createRange();
   let child=walk.nextNode(),start=0;
   function seek(pos){
    while(child&&start+child.length<pos){start+=child.length;child=walk.nextNode()}
    return child&&[child,pos-start]
   }
   let fallback;
   for(const match of src.matchAll(words)){
    const w=match[0],from=match.index,to=from+w.length;
    if(w.startsWith('#')||(!point&&(index<from||index>to)))continue;
    const l=seek(from),r=seek(to);if(!l||!r)break;
    range.setStart(...l);range.setEnd(...r);
    for(const box of range.getClientRects()){
     if(!box.width||box.bottom<area.top||box.top>=area.bottom||box.right<=area.left||box.left>=area.right)continue;
     if(point&&(point.x<box.left||point.x>=box.right||point.y<box.top-2||point.y>box.bottom+2))continue;
     const selected={w,from,src,box};
     if(!point&&index===to){fallback=selected;continue}
     return selected
    }
   }
   return fallback
  }finally{if(input&&ed.id!=='editor')node.remove()}
 }
 function display(ed,point,index){
  dismiss();
  if(!ed?.isConnected||ed.matches(':disabled'))return;
  const hit=locate(ed,point,index);if(!hit)return;
  const {src,from,w,box}=hit;
  const info=describe(src,from,w,ed.id==='editor'&&live?.code===src?live:null);
  if(!info)return;
  const parent=ed.closest('dialog')||document.body;
  owner=ed;anchor=box;
  card=document.createElement('div');card.id='wordTip';card.setAttribute('role','tooltip');
  card.innerHTML='<div><code>'+esc(info.name)+'</code><b>'+esc(info.kind)+'</b></div><p>'+esc(info.body)+'</p>'+(info.detail?'<small>'+esc(info.detail)+'</small>':'');
  underline=document.createElement('div');underline.id='wordLine';
  const area=ed.getBoundingClientRect(),x=Math.max(area.left,box.left);
  Object.assign(underline.style,{top:box.bottom+'px',left:x+'px',width:Math.min(area.right,box.right)-x+'px'});
  parent.append(underline,card);
  const rect=card.getBoundingClientRect(),y=box.bottom+10,above=box.top-rect.height-10;
  card.style.left=Math.max(8,Math.min(x-12,innerWidth-rect.width-12))+'px';
  card.style.top=Math.max(8,y+rect.height<=innerHeight-8?y:above)+'px';
  if(ed instanceof HTMLTextAreaElement)ed.setAttribute('aria-describedby','wordTip')
 }
 function hover(e){
  if(e.pointerType==='touch')return;
  const ed=e.target.closest?.(sources),x=e.clientX,y=e.clientY;
  if(e.buttons||!ed){if(owner||timer)dismiss();return}
  if(owner===ed&&anchor&&x>=anchor.left&&x<anchor.right&&y>=anchor.top-2&&y<=anchor.bottom+2)return;
  dismiss();timer=setTimeout(()=>display(ed,{x,y}),175)
 }
 // 双击数字时排除参数后的逗号；点击分界处也不改变 Python 语法。
 document.addEventListener('dblclick',e=>{
  if(!e.target.matches?.('#editor,#blankEditor,#params,.rawEdit'))return;
  const ed=e.target,hit=locate(ed,{x:e.clientX,y:e.clientY});
  if(!hit)return;
  const {src,w,from}=hit;
  const end=w===','?from:from+w.length;
  if(w!==','&&!/^(?:\d|\.\d)/.test(w))return;
  const number=src.slice(0,end).match(/(?:^|[=\s([,:])([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)$/);
  if(!number||w===','&&!/=\s*[+-]?[\d.eE+-]+$/.test(src.slice(0,end)))return;
  e.preventDefault();ed.setSelectionRange(end-number[1].length,end)
 });
 document.addEventListener('pointermove',hover);
 document.addEventListener('pointerleave',dismiss);
 document.addEventListener('pointerdown',dismiss,true);
 document.addEventListener('pointerup',e=>{
  const ed=e.target.closest?.(sources);
  if(ed&&e.pointerType==='touch')timer=setTimeout(()=>display(ed,{x:e.clientX,y:e.clientY}),230)
 });
 for(const k of ['scroll','input','close','dragstart','wheel','focusout'])document.addEventListener(k,dismiss,true);
 window.addEventListener('blur',dismiss);window.addEventListener('resize',dismiss);
 document.addEventListener('keydown',e=>{
  const ed=e.target.closest?.(sources);
  if(card&&e.key==='Escape'&&!owner?.closest('dialog')){e.preventDefault();e.stopPropagation()}
  dismiss();
  if(e.altKey&&(e.code==='Slash'||e.key==='/')&&ed instanceof HTMLTextAreaElement){
   e.preventDefault();display(ed,null,ed.selectionStart)
  }
 },true);
 document.addEventListener('click',e=>{
  if(!e.target.closest?.('.wordHelp'))return;
  const ed=$('#editor');ed.focus({preventScroll:true});
  display(ed,null,ed.selectionStart);
  if(!card)toast('把鼠标停在变量名或函数名上，也可以把光标放进词里按 Alt + /。')
 });
})();
