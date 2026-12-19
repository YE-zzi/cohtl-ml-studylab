'use strict';
// 积木和编辑器共用同一份 Python 原文。撤销时按整段代码恢复。
let kitState=null;
function orderIssue(parts){
 const fits=parts.filter(p=>p.kind==='fit'),preds=parts.filter(p=>p.kind==='predict');
 if(fits.length!==1||preds.length!==1||fits[0].line<preds[0].line)return null;
 return {from:parts.indexOf(preds[0]),to:parts.indexOf(fits[0])+1,
  msg:'第 '+preds[0].line+' 行先预测了。把它移到第 '+fits[0].line+' 行训练积木之后，再运行。'}
}
function paintRange(){
 const layer=$('.kitLayout .layer');if(!layer)return;
 const p=kitState?.parts[kitState?.marked],ed=$('#editor');
 if(!p||p.blank){layer.classList.remove('hasRange');return}
 const s=getComputedStyle(ed),h=parseFloat(s.lineHeight);
 layer.style.setProperty('--range-y',(p.line-1)*h+parseFloat(s.paddingTop)-ed.scrollTop+'px');
 layer.style.setProperty('--range-h',(p.last-p.line+1)*h+'px');
 layer.classList.add('hasRange')
}

function isKit(){return kitState&&page==='class'&&slot===kitState.slot&&!!$('#pieceCanvas')}
function connectBlocks(free){
 kitState=null;
 if(!free)setRoute('#class/build');
 const duo=$('.duo'),layout=document.createElement('div'),ed=$('#editor');
 kitState={slot,category:'common',parts:[],past:[],future:[],last:ed.value,drag:null,edit:null};
 layout.className='kitLayout';layout.innerHTML=libraryMarkup()+deckMarkup();
 duo.before(layout);layout.append(duo);$('.editor').after($('#feedback'));
 if(!free){
  $('.lessonMain').classList.add('isBuilding');$('aside').hidden=true;
  $('[data-act="blockMode"]').innerHTML=ic('left')+'返回课堂';
  $('.lessonMain .crumb').insertAdjacentHTML('afterbegin',btn('class','返回课堂','left','returnLesson'));
 }
 renderShelf();paintStack();sync();if(!free)Directions.markBlocks();ed.addEventListener('scroll',paintRange);
 $('#pieceSearch').addEventListener('input',renderShelf);
 $('#autoLib').onchange=e=>{state.autoLib=e.target.checked;save()};
 if(free)$('#patterns').onchange=e=>{
  const ex=blockExamples.find(x=>x.id===e.target.value);if(!ex)return;
  e.target.value='';state.example=ex.id;save();writePieces(ex.code);$('#pieceCanvas').scrollTop=0;
  pieceTip(ex.help);runLesson(true)
 };
}
function toggleBlockMode(){
 if(slot===-1)return;
 if(!isKit()){connectBlocks(false);return}
 setRoute('#class',true);
 $('.returnLesson')?.remove();
 $('#editor').removeEventListener('scroll',paintRange);
 const layout=$('.kitLayout'),duo=$('.duo');
 layout.before(duo,$('#feedback'));layout.remove();
 $('.lessonMain').classList.remove('isBuilding');$('aside').hidden=false;
 $('[data-act="blockMode"]').innerHTML=ic('pieces')+'积木拼搭';kitState=null;sync();$('aside .selected')?.scrollIntoView({block:'nearest'});window.scrollTo(0,0)
}
function pieceTip(msg,error=false){
 const n=$('#pieceTip');if(!n)return;
 n.textContent=msg;n.classList.toggle('invalid',error);n.title=msg;
 if(error&&orderIssue(kitState.parts)&&msg.includes('先预测了')){
  const btn=$('#pieceNext [data-piece="fixOrder"]');
  if(btn)n.append(' ',btn);
  else n.insertAdjacentHTML('beforeend',actionPiece('fixOrder','把预测移到训练后','drop','nextChip'))
 }
}
function updateHistoryButtons(){
 for(const [op,list] of [['undo','past'],['redo','future']])$('[data-piece="'+op+'"]').disabled=!kitState[list].length;
}
function highlightRow(i,reveal=false,markCode=false){
 if(!isKit())return;
 const a=$('.workPiece[data-row="'+i+'"]'),c=$('#pieceCanvas');
 all('.workPiece.currentPiece').forEach(x=>x.classList.remove('currentPiece'));a?.classList.add('currentPiece');
 if(a&&reveal){
  const box=a.getBoundingClientRect(),bounds=c.getBoundingClientRect();
  if(box.top<bounds.top+10)c.scrollTop+=box.top-bounds.top-15;
  if(box.bottom>bounds.bottom-14)c.scrollTop+=box.bottom-bounds.bottom+20;
 }
 kitState.marked=i;paintRange();const p=kitState.parts[i];if(!p||!markCode)return;
 const ed=$('#editor'),line=parseFloat(getComputedStyle(ed).lineHeight);
 if(!kitState.hold)ed.scrollLeft=0;
 if((p.line-1)*line<ed.scrollTop||p.last*line+28>ed.scrollTop+ed.clientHeight)ed.scrollTop=Math.max(0,(p.line-3)*line);
 sync();paintRange();pieceTip('第 '+p.line+(p.last!==p.line?'–'+p.last:'')+' 行 · '+p.help)
}
function focusFromText(){
 if(!isKit())return;
 const pos=$('#editor').selectionStart;
 highlightRow(kitState.parts.findIndex(p=>p.end>=pos),true)
}
function updateBlocksFromCode(){
 if(!isKit())return;
 const k=kitState,v=$('#editor').value;
 if(k.last!==v){
  if(!k.history){
   const type=k.write||'typing',t=performance.now();
   if(type==='command'||type!==k.type||t-k.time>750){k.past.push(k.last);if(k.past.length>100)k.past.shift()}
   k.time=t;k.type=type;k.future=[];
  }
  k.last=v
 }
 if(k.hold){k.parts=Pieces.split(v);nextPiece();updateHistoryButtons();all('.badBlock').forEach(b=>b.classList.remove('badBlock'));return}
 paintStack();
 if(!k.write)focusFromText()
}
function writePieces(code,focus=-1,hold=false){
 const ed=$('#editor'),k=kitState;
 if(code.length>ed.maxLength){pieceTip('代码超过 '+ed.maxLength+' 字，请先删去不用的片段。',true);return}
 k.hold=hold;k.write=hold?'field':'command';
 try{ed.value=code;changed()}finally{k.write='';k.hold=false}
 if(focus>=0)highlightRow(focus,true,true)
}
function stepHistory(back){
 const k=kitState,a=back?k.past:k.future,b=back?k.future:k.past;
 if(!a.length)return;
 b.push(k.last);k.history=true;k.type='';
 try{writePieces(a.pop())}finally{k.history=false}
 pieceTip(back?'已撤销，可点击重做。':'已重做。')
}
function addBlock(id,before){
 const b=Pieces.byId[id]&&classSnippet(Pieces.byId[id]),ed=$('#editor');if(!b)return;
 const parts=kitState.parts;
 let end=parts.length;while(end&&parts[end-1].blank)end--;
 const x=Pieces.insert(ed.value,Math.min(before??end,end),Pro.snippet(b),{auto:$('#autoLib').checked});
 if(x.code===ed.value){pieceTip('这条导入已在程序里，不必重复添加。');return}
 writePieces(x.code,x.index);
 if(x.added)pieceTip((x.explicit?'已在开头插入':'已自动补齐')+x.added+' 条导入。'+b.help)
}
function editBlock(i,raw,auto=false){
 const code=$('#editor').value,edited=Pieces.change(code,i,raw,auto&&$('#autoLib').checked);
 writePieces(edited,i+Pieces.split(edited).length-kitState.parts.length)
}
function moveBlock(i,to){
 if(i===to||i+1===to)return;
 writePieces(Pieces.move($('#editor').value,i,to),to>i?to-1:to)
}
function blockRunStatus(error){
 if(!isKit())return;
 all('.workPiece.badBlock').forEach(x=>x.classList.remove('badBlock'));
 if(!error){
  $('#editor').scrollLeft=0; sync();paintRange();
  nextPiece();const sel=blockExamples.find(b=>b.code===$('#editor').value);
  pieceTip(sel?.help||'运行成功。选中一块，查看它对应的 Python。');return
 }
 const issue=orderIssue(kitState.parts);
 if(issue&&error.includes('还没训练')){
  error=issue.msg;$('#output pre').textContent=error
 }
 const line=Number(/第\s*(\d+)\s*行/.exec(error)?.[1]);
 const i=kitState.parts.findIndex(p=>p.line<=line&&p.last>=line);
 highlightRow(i,true);$('.workPiece[data-row="'+i+'"]')?.classList.add('badBlock');pieceTip(error,true)
}
function configurePiece(i,features){
 const p=kitState.parts[i];if(!p)return;
 const fields=features?'<div class="kitChecks">'+Pieces.features.map(f=>`<label><input type="checkbox" value="${f}" ${p.token.includes(f)?'checked':''}>${esc(names[f]||f)}<code>${esc(f)}</code></label>`).join('')+'</div>':
  '<textarea class="rawEdit" spellcheck="false" aria-label="积木代码" rows="6">'+esc(p.raw)+'</textarea>';
 dialog(features?'选择训练和验证的输入列':'编辑第 '+p.line+' 行 · '+p.title,`<p>${esc(p.help)}</p>${fields}<p class="kitError"></p><div class="actions">${actionPiece('apply','应用修改','check','primary')}${btn('close','取消','','outline')}</div>`);
 kitState.edit={i,features};$('.rawEdit')?.focus()
}
function applyPiece(){
 const {i,features}=kitState.edit,p=kitState.parts[i];let raw;
 if(features){
  const selected=all('.kitChecks input:checked').map(x=>x.value);
  if(!selected.length){$('.kitError').textContent='请至少选择一列。';return}
  const cols=[...p.token.filter(x=>selected.includes(x)),...selected.filter(x=>!p.token.includes(x))];
  raw=p.raw.replace(/\[[\s\S]*?\]/,JSON.stringify(cols).replaceAll(',',', '));
 }else raw=$('.rawEdit').value;
 $('#dialog').close();writePieces(Pieces.change($('#editor').value,i,raw),i)
}
function pieceGuide(){
 const parts=kitState.parts.filter(p=>!p.blank);
 if(!parts.length){showKitHelp();return}
 dialog('从上往下读这段程序','<div class="pieceGuide">'+parts.map(p=>`<div class="${pieceColor(p.group)}"><b>第 ${p.line} 行　${esc(p.title)}</b><pre>${esc(p.raw)}</pre><p>${esc(p.help)}</p></div>`).join('')+'</div>')
}
function showKitHelp(){
 dialog('用积木搭第一段程序',`<div class="miniLesson"><h3>先选一个起点</h3><p>在「组合片段」点击「三列建模全流程」，或用空白画布从「导入库」开始。导入会自动放在顶部并去重。</p><h3>把步骤放对位置</h3><p>点一个片段会接到末尾。拖到两块之间或 Python 某行前可以插入，拖动已有积木可以排序。触屏用上下箭头。改错了按 Ctrl + Z。</p><h3>让前后连起来</h3><p>先选列，再取训练输入 X 和验证输入 V。创建模型，用 X 和训练答案训练，传入 V 预测，再评估 pred。单列练习直接使用 train_X 和 valid_X。</p><h3>每次改一个地方</h3><p>点击模型下拉框切换方法，白框里可以改参数。双击积木标题改源码，或直接写 Python。运行后比较验证 R² 与 MAE，保留同一组输入才好比较。</p><h3>课堂环境</h3><p>训练表、验证表和课堂常用模型已预置。这里支持积木库中的导入与课堂语法。要使用其他包，可以下载复现包，在自己的 Python 环境中扩展。</p></div>`)
}

function nextPiece(){
 const box=$('#pieceNext'),parts=kitState.parts;
 if(!box||slot!==-1)return;
 const rows=parts.filter(x=>!x.blank&&x.kind!=='note'),used=id=>rows.some(p=>p.known===id),has=kind=>rows.some(p=>p.kind===kind);
 const model=rows.findLast(p=>p.kind==='model'),fit=rows.findLast(p=>p.kind==='fit'),pred=rows.findLast(p=>p.kind==='predict');
 function hint(msg,ids=[],cat){
  box.innerHTML='<p>'+esc(msg)+'</p>'+ids.map(b=>actionPiece('suggest:'+b,esc(Pieces.byId[b].title),'plus','nextChip')).join('')+(cat?actionPiece('cat:'+cat,'去选模型','layers','nextChip'):'')
 }
 box.innerHTML='';
 const issue=orderIssue(parts);
 if(issue){hint(issue.msg);box.insertAdjacentHTML('beforeend',actionPiece('fixOrder','把预测移到训练后','drop','nextChip'));return}
 if(!rows.length)return hint('第一次拼？先猜一个值，也可以从选输入列开始建模。',['guess','cols']);
 if(rows.every(r=>r.kind==='import')){
  if(used('numpy'))return hint('已经导入 NumPy。用它看看训练数据里的平均油产率。',['npMean']);
  if(used('pandas'))return hint('用 pandas 查看训练答案的分布。',['pdDescribe']);
  return hint('库已经就位。接下来为模型选择输入条件。',['cols'])
 }
 const code=rows.map(x=>x.raw).join('\n');
 if(!model&&!has('cols')&&/^guess\s*=/m.test(code)){
  if(!/print\(\s*guess\s*\)/.test(code))return hint('把猜测显示到控制台，再点击运行。',['printGuess']);
  if(!used('guessMae'))return hint('可以再算算这次猜测平均偏了多少。',['guessMae']);
  return
 }
 if(has('cols')){
  if(!/^\s*X\s*=/m.test(code))return hint('接下来取出训练表的这些列。',['X']);
  if(!/^\s*V\s*=/m.test(code))return hint('从验证表取出相同的列，留给模型预测。',['V']);
  if(!model)return hint('两份输入已准备好。选择模型来学习它们和油产率的关系。',[],'models')
 }
 if(!model)return;
 if(pred&&model.line>pred.line)return hint('最后的模型还没有训练。想换模型时，可以直接改前面紫色积木的下拉框。');
 if(!fit||fit.line<model.line)return hint('用训练输入和已知的油产率训练模型。',[/^\s*X\s*=/m.test(code)?'fitModel':'fitTemperature']);
 if(!pred||pred.line<fit.line)return hint('现在给模型验证输入，看看它会怎样预测。',[fit.token==='X'?'predictModel':'predictTemperature']);
 if(!has('score'))return hint('比较预测和验证答案。R² 越大越好，MAE 越小越好。',['r2','mae']);
 if(!rows.some(p=>p.token==='r2_score'))return hint('再用 R² 看看模型在验证集上的表现。',['r2']);
 if(!rows.some(p=>p.token==='mean_absolute_error'))return hint('把误差也换算成直观的百分点。',['mae']);
 if(model.token==='LinearRegression')return hint('试着把紫色积木切换成近邻回归，再运行一次，比较验证 R²。');
 const key=Pieces.numberFields(model.raw).find(v=>v.key&&v.key!=='random_state');
 if(key)return hint((live?.code===$('#editor').value?'已有结果。只改「':'先运行一次，再只改「')+(pieceNames[key.key]||key.key)+'」重新运行，观察验证 R² 的变化。')
}
function revealField(f,value){
 const e=$('#editor'),row=kitState.parts[f.i];if(!row)return;
 const prefix=f.raw.slice(0,f.range.start),s=getComputedStyle(e);
 const line=row.line-1+prefix.split('\n').length;
 const ctx=document.createElement('canvas').getContext('2d');
 ctx.font=s.fontSize+' '+s.fontFamily;
 const mark=ctx.measureText(prefix.split('\n').at(-1)+value).width;
 const y=parseFloat(s.lineHeight)*line;
 if(y+43>e.scrollTop+e.clientHeight||y<e.scrollTop)e.scrollTop=Math.max(0,y-45);
 if(mark>e.scrollLeft+e.clientWidth-34||mark<e.scrollLeft+45)e.scrollLeft=Math.max(0,mark-e.clientWidth*.7);
 sync()
}
function expandEditor(){
 const layout=$('.kitLayout');if(!layout)return;
 const open=layout.classList.toggle('expandedCode'),b=$('[data-piece="expand"]');
 if(!b)return;
 b.innerHTML=ic(open?'close':'screen');b.title=open?'还原编辑器 · Esc':'放大 Python 编辑器';
 $('#editor').focus();sync();paintRange()
}
function dispatchPiece(cmd,i){
 const k=kitState,rows=k.parts,p=rows[i],visible=rows.map((r,j)=>r.blank?-1:j).filter(j=>j>=0),n=visible.indexOf(i);
 if(cmd==='noop')return;
 if(cmd.startsWith('suggest:')){addBlock(cmd.slice(8));return}
 if(cmd.startsWith('cat:')){k.category=cmd.slice(4);$('#pieceSearch').value='';renderShelf();
  if(matchMedia('(max-width:680px)').matches)$('#pieceShelf').scrollIntoView({block:'center'});return}
 switch(cmd){
 case 'undo':case 'redo':stepHistory(cmd==='undo');break;
 case 'fresh':case 'clear':writePieces('');pieceTip('画布已清空。点击撤销可恢复。');break;
 case 'options':Pro.openEditor(i);break;
 case 'fixOrder':{const issue=orderIssue(rows);if(issue)moveBlock(issue.from,issue.to);break}
 case 'run':runLesson();break;
 case 'expand':expandEditor();break;
 case 'help':showKitHelp();break;
 case 'explain':pieceGuide();break;
 case 'features':case 'edit':configurePiece(i,cmd==='features');break;
 case 'apply':applyPiece();break;
 case 'duplicate':{
  if(p.kind==='import'){pieceTip('已经导入过，不需要复制。');return}
  const a=rows.map(x=>x.raw);a.splice(i+1,0,p.raw);writePieces(a.join('\n'),i+1);break}
 case 'remove':writePieces(rows.filter((_,j)=>j!==i).map(x=>x.raw).join('\n'));break;
 case 'up':if(n>0)moveBlock(i,visible[n-1]);break;
 case 'down':if(n+1<visible.length)moveBlock(i,visible[n+1]+1);break;
 }
}
document.addEventListener('click',e=>{
 if(!isKit())return;
 const t=e.target,a=t.closest('[data-add]'),op=t.closest('[data-piece]'),row=t.closest('.workPiece');
 if(a){addBlock(a.dataset.add);return}
 if(op){dispatchPiece(op.dataset.piece,Number(row?.dataset.row));return}
 if(row){highlightRow(+row.dataset.row,false,true);return}
 if(t.id==='editor')focusFromText()
});
document.addEventListener('dblclick',e=>{
 const r=e.target.closest('.workPiece');if(isKit()&&r&&!e.target.closest('input,select,button,label'))configurePiece(+r.dataset.row,false)
});
document.addEventListener('keyup',e=>{if(e.target.id==='editor'&&isKit())focusFromText()});
document.addEventListener('keydown',e=>{
 if(!isKit()||$('#dialog').open ||e.isComposing||e.target.id==='pieceSearch')return;
 const key=e.key.toLowerCase();
 if(key==='escape'&&$('.expandedCode')){e.preventDefault();expandEditor();return}
 if((e.ctrlKey||e.metaKey)&&['y','z'].includes(key)){
  e.preventDefault();stepHistory(key==='z'&&!e.shiftKey);return
 }
 if(e.target.matches('[data-num]')&&key==='enter'){e.preventDefault();e.target.blur();if(e.ctrlKey||e.metaKey)runLesson();return}
 const row=e.target.closest('.workPiece');if(!row||row!==e.target)return;
 const i=+row.dataset.row;
 if(key==='enter')configurePiece(i,false);
 if(key==='delete')dispatchPiece('remove',i);
 if(e.altKey&&['arrowup','arrowdown'].includes(key)){e.preventDefault();dispatchPiece(key==='arrowup'?'up':'down',i);$('.currentPiece')?.focus()}
});
// 用字段刚获得焦点时的原文定位。输入空串、负号或小数点时仍能继续输入。
document.addEventListener('focusin',e=>{
 if(!isKit()||!e.target.matches('[data-num]'))return;
 const t=e.target,i=+t.closest('.workPiece').dataset.row,p=kitState.parts[i];
 kitState.type='';kitState.field={t,i,raw:p.raw,code:$('#editor').value,range:Pieces.numberFields(p.raw)[+t.dataset.num]};
 highlightRow(i,false,true);revealField(kitState.field,t.value);t.select()
});
document.addEventListener('input',e=>{
 if(!isKit()||!e.target.matches('[data-num]'))return;
 const t=e.target,f=kitState.field;if(f?.t!==t)return;
 const {i,raw,code,range}=f;
 const value=t.value.replace(/[０-９]/g,n=>String.fromCharCode(n.charCodeAt(0)-65248)).replaceAll('。','.').replaceAll('．','.');
 const text=raw.slice(0,range.start)+value+raw.slice(range.end);
 t.size=Math.max(2,Math.min(10,value.length+1));writePieces(Pieces.change(code,i,text),i,true);revealField(f,value)
});
document.addEventListener('focusout',e=>{
 if(!isKit()||!e.target.matches('[data-num]')||kitState.field?.t!==e.target)return;
 const k=kitState,f=k.field;k.field=null;
 // 保留相邻控件的本次点击，输入完整的数字无需重建整列。
 const raw=k.parts[f.i]?.raw,field=raw&&Pieces.numberFields(raw)[+f.t.dataset.num];
 if(!field||field.value!==f.t.value)setTimeout(()=>{if(isKit()&&k===kitState&&!k.field)paintStack(f.i)},0)
});
document.addEventListener('change',e=>{
 const t=e.target;if(!isKit()||!t.matches('select[data-bind]'))return;
 const i=+t.closest('.workPiece').dataset.row,p=kitState.parts[i],v=t.value;let raw=p.raw;
 switch(t.dataset.bind){
 case 'model':{
  if(p.token===v)return;
  const ctor=Pro.snippet(Pieces.byId[Pieces.modelInfo[v][1]]).replace(/^model\s*=\s*/,'');
  const begin=raw.indexOf(p.token),end=raw.lastIndexOf(')',raw.indexOf(';')<0?raw.length:raw.indexOf(';'));
  if(end<begin){configurePiece(i,false);return}
  raw=raw.slice(0,begin)+ctor+raw.slice(end+1);break}
 case 'weight':raw=raw.replace(/(weights\s*=\s*['"])(uniform|distance)/,(_,prefix)=>prefix+v);break;
 case 'metric':raw=raw.replace(p.token,v);break;
 case 'source':
  if(!v)return;
  raw=raw.replace(/(\.(?:fit|predict)\(\s*)([^,)]*)/,(_,prefix)=>prefix+v);break;
 }
 editBlock(i,raw,['model','metric'].includes(t.dataset.bind))
});
function dragIndex(e,editor){
 const parts=kitState.parts;
 if(editor){
  const ed=$('#editor'),s=getComputedStyle(ed);
  const y=e.clientY-ed.getBoundingClientRect().top+ed.scrollTop-parseFloat(s.paddingTop);
  const line=1+Math.floor(y/parseFloat(s.lineHeight));
  const i=parts.findIndex(x=>x.last>=line);return i<0?parts.length:i
 }
 const item=all('.workPiece').find(a=>{const b=a.getBoundingClientRect();return e.clientY<b.top+b.height/2});
 return item?Number(item.dataset.row):parts.length
}
function dragEnd(){
 if(!isKit())return;
 kitState.drag=null;$('.dropMark').hidden=true;$('.kitLayout').classList.remove('dragging','onCode');
 $('.workPiece.moving')?.classList.remove('moving')
}
document.addEventListener('dragstart',e=>{
 if(!isKit())return;
 const item=e.target.closest('[data-add]'),row=e.target.closest('.workPiece');
 if(!item&&!row)return;
 const i=Number(row?.dataset.row);
 kitState.drag=item?{id:item.dataset.add}:{index:i};
 e.dataTransfer.effectAllowed=item?'copy':'move';
 e.dataTransfer.setData('text/plain',item?Pro.snippet(classSnippet(Pieces.byId[item.dataset.add])):kitState.parts[i].raw);
 $('.kitLayout').classList.add('dragging');row?.classList.add('moving')
});
document.addEventListener('dragover',e=>{
 if(!isKit()||!kitState.drag)return;
 const can=e.target.closest('#pieceCanvas'),ed=e.target.closest('#editor'),m=$('.dropMark');
 $('.kitLayout').classList.toggle('onCode',!!ed);m.hidden=!can;
 if(!can&&!ed)return;
 e.preventDefault();e.dataTransfer.dropEffect=kitState.drag.id?'copy':'move';
 const pane=can||ed,b=pane.getBoundingClientRect();
 if(e.clientY<b.top+28)pane.scrollTop-=15;
 else if(e.clientY>b.bottom-28)pane.scrollTop+=15;
 const idx=dragIndex(e,!!ed);
 if(can){
  const r=$('.workPiece[data-row="'+idx+'"]')||$('.endTarget');
  m.style.top=(r.getBoundingClientRect().top-b.top+can.scrollTop-3)+'px'
 }else{
  const pos=kitState.parts[idx]?.start??ed.value.length;ed.setSelectionRange(pos,pos);
  const line=kitState.parts[idx]?.line??(ed.value.split('\n').length+1);
  const style=getComputedStyle(ed);
  ed.style.setProperty('--insertY',parseFloat(style.paddingTop)+(line-1)*parseFloat(style.lineHeight)+'px')
 }
});
document.addEventListener('drop',e=>{
 if(!isKit()||!kitState.drag)return;
 e.preventDefault();const ed=e.target.closest('#editor'),target=ed||e.target.closest('#pieceCanvas'),drag=kitState.drag;
 dragEnd();if(!target)return;
 const i=dragIndex(e,!!ed);
 if(drag.id)addBlock(drag.id,i);else moveBlock(drag.index,i)
});
document.addEventListener('dragend',dragEnd);
