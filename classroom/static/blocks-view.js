'use strict';
Object.assign(paths,{
 pieces:'M3 3h6v2a3 3 0 0 0 6 0V3h6v6h-2a3 3 0 0 0 0 6h2v6H3v-6h2a3 3 0 0 0 0-6H3Z',
 plus:'M5 12h14M12 5v14',find:'M19 19l-4-4M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
 trash:'M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 edit:'M4 20l5-1 12-12-4-4L5 15Z M14 6l4 4',undoEdit:'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12H9',
 redoEdit:'M16 4l5 5-5 5m5-5H10a6 6 0 0 0 0 12h5',
 grip:'M9 5h.1M15 5h.1M9 10h.1M15 10h.1M9 15h.1M15 15h.1M9 20h.1M15 20h.1',
 chevronUp:'M6 15l6-6 6 6',delLine:'M4 6h16M4 12h10M4 18h8M17 13l5 5m0-5-5 5'
});
const freeBlocks={file:'playground.py',nav:'自由拼搭',title:'自由拼搭',code:blockExamples[0].code};
const kitGroups=[{id:'common',label:'常用'},...blockGroups];
const actionPiece=(op,caption,icon='',css='kitAction',attr='')=>`<button type="button" class="${css}" data-piece="${op}" ${attr}>${icon?ic(icon):''}${caption}</button>`;
const miniPiece=(op,caption,icon,attr='')=>actionPiece(op,'',icon,'miniPiece',`title="${caption}" aria-label="${caption}" ${attr}`);
const pEsc=esc;
const pieceNames={n_estimators:'树数',max_depth:'树深',min_samples_leaf:'叶子下限',random_state:'种子',alpha:'强度',n_neighbors:'邻居数',p:'距离',min_samples_split:'分裂下限',max_features:'特征比例',ccp_alpha:'剪枝'};
const pieceColor=k=>`tone-${k}`;
function blockHome(){
 serial++;page='class';slot=-1;busy=false;view='plot';live=null;hint=0;renderHeader();
 const example=blockExamples.find(e=>e.id===state.example)||blockExamples[0];
 $('#page').innerHTML=`<main class="kitHome">
 <div class="kitTitle"><div class="kitIntro">${btn('class','返回第 '+pad(state.lesson+1)+' 课','left','returnLesson')}<h1>积木编程</h1><span>自由草稿 · 点击或拖入积木</span></div>
 <div class="kitOptions">${btn('source','模拟 A 表','table','source')}
 <label class="patternLabel">${ic('layers')}<select id="patterns" aria-label="载入示例"><option value="">载入示例</option>${blockExamples.map(e=>`<option value="${e.id}">${esc(e.title)}</option>`).join('')}</select></label>
 ${actionPiece('fresh','新建空白','plus','outline')}${btn('zip','下载复现包','down','outline')}</div></div>
 <div class="duo">
 <section class="editor card">
 <div class="bar"><div class="codefile">${ic('code',19)}Python <small>可编辑 · 支持拖入</small></div><div class="icons">${miniPiece('expand','放大或还原 Python 编辑器','screen')}${btn('proEditor','全参数','layers','proEntry')}${btn('syntax','语法','info','syntaxBtn')}${tool('copy','copy','复制代码') }</div></div>
 <div class="pad"><pre class="lines" aria-hidden="true"></pre><div class="layer"><pre id="paint" aria-hidden="true"></pre><textarea id="editor" aria-label="Python 代码编辑器" wrap="off" maxlength="6000" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea></div></div>
 <div class="runbar">${btn('run','运行代码','run','primary')}<span>Ctrl + Enter</span>${codeHelpLabel()}${actionPiece('explain','逐块讲解','book','link')}</div><div id="output" aria-live="polite"></div></section>
 <section class="card result"><div class="bar" id="resultbar"></div><div id="result"></div></section></div>
 <div id="feedback" aria-live="polite"></div>
 <div class="kitBottom"><span>使用课堂数据　·　216 条训练　/　72 条验证</span>${btn('records','查看运行记录','history','link')}</div>
 </main>`;
 const ed=$('#editor');ed.value=state.drafts[-1]??example.code;ed.addEventListener('input',changed);ed.addEventListener('scroll',sync);
 ed.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();runLesson()}if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();ed.setRangeText('    ',ed.selectionStart,ed.selectionEnd,'end');changed()}});
 paint();output();result();connectBlocks(true);window.scrollTo(0,0);
 if(ed.value===example.code||hist().some(r=>r.code===ed.value))runLesson(true);
}
function freeFeedback(r){
 const prev=hist().slice(0,-1).reverse().find(a=>a.r2!=null);
 const diff=prev&&r.r2!=null?r.r2-prev.r2:null;
 const same=prev&&r.model===prev.model&&r.features.join()===prev.features.join();
 let effect='';
 if(diff!=null){
  const params=[...new Set([...Object.keys(prev.params),...Object.keys(r.params)])];
  const mod=params.filter(k=>!sameParam(r.params[k],prev.params[k]));
  const detail=same&&mod.length===1?mod[0]+' '+prev.params[mod[0]]+' → '+r.params[mod[0]]:!same?'模型或输入有变化':mod.length>1?'同时改了多项参数':'与上次运行相比';
  effect='<div class="kitDelta">'+esc(detail)+'　验证 R² '+(diff>0?'+':'')+num(diff,4)+'</div>';
 }
 $('#feedback').innerHTML=`<div class="kitRun">${ic('check')}<span>${r.mae!=null?('验证 MAE '+num(r.mae,3)+' 个百分点　·　R² '+num(r.r2,4)):'已执行。结果显示在控制台。'}</span>${repeatForModel(r)}${effect}</div>`;
}
function libraryMarkup(){
 return `<section class="pieceLibrary card"><div class="pieceBar"><h2>积木库</h2><small>${Pieces.library.length} 个片段</small></div>
 <div class="pieceSearch">${ic('find',18)}<input id="pieceSearch" type="search" placeholder="搜库名、模型或参数" autocomplete="off" aria-label="搜索代码积木"></div>
 <div class="groupTabs">${kitGroups.map(g=>actionPiece('cat:'+g.id,'<i></i>'+esc(g.label),'',pieceColor(g.id),'aria-pressed="false"')).join('')}</div>
 <div class="shelfLabel"><b id="shelfTitle"></b><small>点击或拖入</small></div>
 <div id="pieceShelf"></div>
 <label class="autoImport"><input type="checkbox" id="autoLib" ${state.autoLib===false?'':'checked'}>自动补齐导入<span title="添加模型或计算积木时，自动补上它需要的导入语句。已有导入会跳过。">${ic('info',15)}</span></label>
 </section>`
}
function deckMarkup(){
 return `<section class="card pieceDeck"><div class="pieceBar"><h2>${ic('pieces',19)}拼搭区</h2><div class="deckOps">${miniPiece('undo','撤销 Ctrl+Z','undoEdit')}${miniPiece('redo','重做 Ctrl+Y','redoEdit')}<i></i>${miniPiece('clear','清空拼搭区','trash')}${miniPiece('help','拼搭帮助','info')}</div></div>
 <div id="pieceCanvas" aria-label="积木拼搭区"><button type="button" class="stackStart" data-piece="run" title="从第一块开始运行整段程序">${ic('run',13)} 运行整段</button><div id="pieceStack"></div>
 <div class="endTarget">${ic('plus',16)}<span>拖到这里，接在最后</span></div><div id="pieceNext"></div><div class="dropMark" hidden></div></div>
 <div id="pieceTip" aria-live="polite"></div></section>`
}
function classSnippet(b){
 if(page!=='class'||slot!==1)return b;
 const row=Drill.row(),guess=row===4?45:row===7?35:40;
 const insert=({guess:{code:'guess = '+guess,title:'固定猜测 '+guess},actual:{code:'actual = valid_y['+row+']',title:'取第 '+(row+1)+' 条答案',help:'方括号的编号从 0 开始。'},absError:{code:'error = abs(actual - guess)'}})[b.id];
 return insert?{...b,...insert}:b
}
function renderShelf(){
 const q=$('#pieceSearch').value.trim().toLowerCase(),category=kitState.category;
 let items;
 if(q)items=Pieces.library.filter(b=>[b.id,b.title,b.tags,b.code,b.help,b.group==='models'?Pro.terms(Pieces.describe(b.code).token):'',kitGroups.find(g=>g.id===b.group)?.label].join(' ').toLowerCase().includes(q));
 else if(category==='common'){
  const part=slot===-1?['numpy','pandas','cols','X','V','modelRidge','modelKnn','modelTree','modelForest','fitModel','predictModel','mae','r2','fullRecipe','multiRecipe']:
   slot===1?['guess','actual','absError','printError']:slot<=2?['guess','printGuess','actual','absError','printError','meanGuess','roundGuess','guessMae','npMean','lenValid']:
   slot<=5?['lenTrain','lenValid','firstRow','trainHead','modelLinear','fitTemperature','predictTemperature','predSlice','mae','rowErrors']:
   ['cols','X','V','modelRidge','modelKnn','modelTree','modelForest','fitModel','predictModel','mae','r2','rmse'];
  const add=page==='class'&&slot>=0&&Drill.doc(slot)?[
   ['baseValue','addGuess','subGuess'],['signedDiff','pairGuess'],['partMean'],['validPair','rowTotal','rowGap'],
   ['checkRow','singlePredError'],['sliceMae','manualMae']
  ][slot]||['checkRow','singlePredError']:[];
  items=[...new Set([...add,...part])].map(id=>Pieces.byId[id]).filter(Boolean);
 }else items=Pieces.library.filter(b=>b.group===category);
 all('.groupTabs button').forEach(b=>b.setAttribute('aria-pressed',String(!q&&b.dataset.piece==='cat:'+category)));
 $('#shelfTitle').textContent=q?('找到 '+items.length+' 项'):category==='common'?(slot===-1?'常用片段':'本课常用'):kitGroups.find(g=>g.id===category).label;
 const shelf=$('#pieceShelf');
 if(slot===1){
  if(!q&&category==='common')$('#shelfTitle').textContent=Drill.doc(1)?'误差练习':'本课 4 步';
  $('#shelfTitle + small').textContent='已有积木可直接改数';
  items=items.map(classSnippet);
 }
 shelf.innerHTML=items.map(b=>`<button type="button" class="itemPiece ${pieceColor(b.group)}" draggable="true" data-add="${b.id}" title="${esc(b.help+'\n'+Pro.snippet(b))}"><div><b>${esc(b.title)}${Pro.snippet(b)!==b.code?' · 我的默认':''}</b><code>${esc(Pro.snippet(b).split('\n')[0])}${Pro.snippet(b).includes('\n')?' …':''}</code></div>${ic('plus',16)}</button>`).join('')||'<p class="kitEmpty">没找到这个片段。可以换成「近邻」「导入」或「预测」。</p>';
 shelf.scrollTop=0;shelf.scrollLeft=0;
}
function choiceHTML(kind,caption,v,map){
 return `<select aria-label="${esc(caption)}" data-bind="${kind}">${Object.entries(map).map(([k,n])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(n)}</option>`).join('')}</select>`
}
function inlineNumber(v,index,withKey){
 const unit=pieceNames[v.key]||v.key;
 return `<label class="dialChip" title="${esc(v.key||'修改数值')}">${withKey&&unit?esc(unit):''}<input type="text" inputmode="decimal" data-num="${index}" aria-label="${esc(v.key||'数值 '+(index+1))}" size="${Math.max(2,Math.min(10,v.value.length+1))}" value="${esc(v.value)}" autocomplete="off"></label>`
}
function humanPiece(row){
 const {raw,kind,title,token}=row,nums=Pieces.numberFields(raw);
 const cap=`<strong>${esc(title)}</strong>`;
 if(kind==='note')return `<span class="commentLine">#　${esc(title)}</span>`;
 if(kind==='import')return `<strong>导入</strong><span class="partValue">${esc(token)}</span>`;
 if(kind==='cols')return `<strong>${esc(title)} 选列</strong>${actionPiece('features',token.map(k=>esc(names[k]||k)).join(' · ')+ic('drop',14),'','partValue')}`;
 if(kind==='score')return `${cap} ${choiceHTML('metric','评估指标',token,Pieces.scores)}<span>${/train_y/.test(raw)?'训练集':'验证集'}</span>`;
 if(kind==='model'){
  const controls=Pro.chips(token,nums);
  const more=actionPiece('options','全参数 · '+Pro.count(token),'layers','moreOptions','title="调整当前模型的全部参数，或设置我的默认"');
  const weight=raw.match(/weights\s*=\s*['"](uniform|distance)['"]/);
  if(weight)controls.push(choiceHTML('weight','近邻权重',weight[1],{uniform:'等权',distance:'距离加权'}));
  return `${cap} = ${choiceHTML('model','模型类型',token,Object.fromEntries(Object.entries(Pieces.modelInfo).map(([n,v])=>[n,v[0]])))}${more} ${controls.length?'<div class="paramChips">'+controls.join('')+'</div>':''}`
 }
 if(['fit','predict'].includes(kind)){
  const choices=kind==='fit'?{train_X:'train_X · 温度',X:'X · 已选列'}:{valid_X:'valid_X · 温度',V:'V · 已选列'};
  if(!token)choices['']='选择输入';
  else if(!Object.hasOwn(choices,token))choices[token]=token;
  return cap+choiceHTML('source','输入数据',token,choices)+(kind==='fit'?'<span>+ train_y</span>':`<span>→ ${esc(raw.split('=')[0].trim())}</span>`)
 }
 let start=0;const rich=nums.map((v,i)=>{const t=esc(raw.slice(start,v.start))+inlineNumber(v,i,false);start=v.end;return t}).join('')+esc(raw.slice(start));
 return `${cap}<code class="inlineRaw">${rich}</code>`;
}
function paintStack(focus=-1,reveal=false){
 if(!kitState||!$('#pieceStack'))return;
 const stack=$('#pieceStack'),canvas=$('#pieceCanvas'),top=canvas.scrollTop;
 kitState.parts=Pieces.split($('#editor').value);
 const visible=kitState.parts.map((p,i)=>({...p,i})).filter(p=>!p.blank);
 stack.innerHTML=visible.map((p,j)=>`<div class="workPiece ${pieceColor(p.group)}" data-row="${p.i}" draggable="true" tabindex="0" aria-label="第 ${p.line} 行 ${esc(p.title)}" title="${esc(p.help)}">
  <span class="pieceGrip" aria-hidden="true">${ic('grip',17)}</span>
  <div class="workContent">${humanPiece(p)}</div>
  <div class="workOps">${miniPiece('edit','编辑此块','edit')}${miniPiece('duplicate','复制此块','copy')}${miniPiece('remove','删除此块','close')}</div>
  <div class="moveOps">${miniPiece('up','上移','chevronUp',!j?'disabled':'')}${miniPiece('down','下移','drop',j===visible.length-1?'disabled':'')}</div></div>`).join('');
 $('.endTarget span').textContent=visible.length?'拖到这里，接在最后':'从左侧拖入，或点击一块开始';
 canvas.scrollTop=top;
 highlightRow(focus,reveal);nextPiece();
 updateHistoryButtons();
 const count=visible.length;
 pieceTip(count?'共 '+count+' 块　·　拖动排序，双击标题编辑代码':'选择一个片段，或从「载入示例」开始。')
}
