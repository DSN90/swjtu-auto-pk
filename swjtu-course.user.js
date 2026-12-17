// ==UserScript==
// @name         扬华学堂 · 课程评教助手
// @namespace    local.swjtu.course
// @version      2.0.1
// @author       DSN KG (GitHub: DSN90 / Gitee: dsn-kg)
// @homepageURL  https://github.com/DSN90/swjtu-auto-pk
// @source       https://gitee.com/dsn-kg/swjtu-auto-pk
// @description  识别当前账号的开放课程，按本人确认的选项与文字逐卷填写，可自动提交。
// @match        https://yhxt.swjtu.edu.cn/*
// @run-at       document-idle
// @noframes
// @grant        none
// ==/UserScript==
// 作者：DSN KG
// GitHub：https://github.com/DSN90/swjtu-auto-pk
// Gitee： https://gitee.com/dsn-kg/swjtu-auto-pk
(() => {
  'use strict';
  if (window !== top || location.origin !== 'https://yhxt.swjtu.edu.cn') return;
  const id = 'swjtu-course-helper';
  const old = document.getElementById(id);
  if (old) { old.dispatchEvent(new Event('expand')); return; }
  const all = (root, sel) => Array.from(root.querySelectorAll(sel));
  const text = el => (el?.innerText ?? el?.textContent ?? '').replace(/\s/g, '');
  const visible = el => !!el?.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
  const blocked = el => !el || !!el.closest(':disabled,.is-disabled,.is--disabled,.is-loading,[aria-disabled="true"],.question-locked,[inert]');
  const live = (root,sel) => all(root,sel).filter(visible);
  const unique = nodes => nodes.length === 1 ? nodes[0] : null;
  const action = (root,sel,match) => unique(live(root,sel).filter(b=>match.test(text(b)) && !blocked(b)));
  const letters = 'ABCDE';
  const dialogSel = '.el-message-box,.el-dialog,.vxe-modal--box,[role="alertdialog"],[role="dialog"]';
  const masks = '.el-message-box__wrapper,.el-dialog__wrapper,.vxe-modal--wrapper.is--visible,.el-loading-mask,.v-modal';
  const messages = '.el-message,.el-notification,.vxe-modal--wrapper.type--message,[role="alert"],.el-form-item__error';
  const keys=['学期','选课编号','课程代码','课程名称','教学班号','任课教师'];
  function identity(fields) {
    if (!fields['选课编号'] || !fields['课程名称'] || !fields['学期']) return null;
    return {key:JSON.stringify(keys.map(k=>fields[k]||'')), name:fields['课程名称'], caption:[fields['课程名称'],fields['任课教师'],fields['选课编号']].filter(Boolean).join(' · '), term:fields['学期']};
  }
  function readList() {
    const rows=new Map(); let found=false, ambiguous=false;
    for (const table of live(document,'.vxe-table--main-wrapper')) {
      const headers = new Map(all(table,'th[colid]').map(th => [th.getAttribute('colid'), text(th)]));
      if (!['问卷类型','选课编号','课程名称','操作','是否开启'].every(k=>[...headers.values()].includes(k))) continue;
      for (const row of live(table,'tr.vxe-body--row')) {
        const f={};let cell;
        for(const c of row.cells){const key=headers.get(c.getAttribute('colid')); if(key==='操作') cell=c;else if(key)f[key]=text(c);}
        if(f['问卷类型']!=='课程评价'||!cell)continue;
        found=true;f['任课教师']=f['教师姓名']||f['任课教师'];
        const info=identity(f);if(!info)continue;
        const button=f['是否开启']==='已开放' && action(cell,'button',/^评价$/);
        if(rows.has(info.key))ambiguous=true;
        rows.set(info.key,{...info,button,done:/^(已评价|已提交|查看|查看评价|已完成)$/.test(text(cell))});
      }
    }
    return {found,rows,ambiguous,available:[...rows.values()].filter(r=>r.button)};
  }
  function readPaper(p) {
    const fields={};
    for(const label of all(p,'.course-info-label')) fields[text(label).replace(/[：:]$/,'')]=text(label.nextElementSibling);
    return identity(fields);
  }
  function page() {
    // Standard route or hash route; alternate paths require a matching course table.
    const path=location.hash.startsWith('#/')?location.hash.slice(1).split('?')[0]:location.pathname;
    if(/stu-evaluation-(teacher|practice|mentor|list)\/?$/.test(path))return {};
    const p=unique(live(document,'.paper-page'));
    if(p && (/stu-evaluation-paper\/?$/.test(path) || run?.key || /课程.*调查/.test(text(p.querySelector('.title')))))return {p,info:readPaper(p)};
    const list=readList();
    return list.found || /stu-evaluation-course\/?$/.test(path)?{list}:{};
  }
  function readQuestion(q) {
    const number=Number(text(q.querySelector('.question-no')).match(/^\d+/)?.[0]);
    const title=text(q.querySelector('.question-title'));
    const inputs=live(q,'.question-body textarea,.question-body input[type="text"],.question-body input:not([type])');
    const labels=live(q,'.question-body label.el-radio,.question-body label.el-checkbox');
    const controls=labels.map(l=>l.querySelector('input[type=radio],input[type=checkbox]'));
    const answered=labels.some((l,i)=>controls[i]?.checked||l.matches('.is-checked,[aria-checked=true]'));
    const map=new Map();
    for(const [i,l] of labels.entries()){
      const value=controls[i]?.value;
      const letter=text(l).match(/^([A-Z])[.．、:：)）]/i)?.[1]?.toUpperCase() || (/^[A-Z]$/.test(value)?value:null);
      if(!letter||!controls[i]||map.has(letter)||(/^[A-Z]$/i.test(value)&&letter!==value.toUpperCase())){map.clear();break;}
      map.set(letter,l);
    }
    const locked=blocked(q)||labels.some((l,i)=>blocked(l)||blocked(controls[i]))||inputs.some(i=>blocked(i)||i.readOnly);
    const field=inputs.length===1&&!labels.length?inputs[0]:null;
    const choice=labels.length>1 && !inputs.length && map.size===labels.length && all(q,'.el-radio-group,.el-checkbox-group').length<=1;
    return {number,title,q,locked,answered:answered||inputs.some(i=>i.value.trim()),field,choice,map};
  }
  function inspect(p) {
    const progress=text(p.querySelector('.progress-value'));
    const m=/^(\d+)\/(\d+)$/.exec(progress);
    if(!m||!+m[2]||+m[1]>+m[2])return {progress,note:'等待网页进度…'};
    const items=live(p,'.question-list .question-item').map(readQuestion);
    // Some forms exclude optional comments from the progress counter.
    const counted=+m[1]===+m[2];
    const optional=run?.comment!=null && counted && items.find(x=>x.field && !x.answered && x.title);
    const next=optional || unique(items.filter(x=>x.number===+m[1]+1 && !x.answered));
    const full=counted&&!optional;
    return {progress,full,next,note:full?'问卷已填完。':!next?'等待网页更新，若未继续请检查必填项。':next.locked?'等待网页解锁…':''};
  }
  function writeField(field,value) {
    const proto=field.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
    field.focus({preventScroll:true});
    Object.getOwnPropertyDescriptor(proto,'value').set.call(field,value);
    for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}));
    field.blur();
  }
  const host=document.createElement('div');host.id=id;
  host.style.cssText='position:fixed;right:16px;top:12%;z-index:1999;max-width:calc(100vw - 32px)';
  document.body.append(host);
  const ui=host.attachShadow({mode:'open'});
  ui.innerHTML=`<style>
    :host{all:initial}:host([hidden]),[hidden],.mini main{display:none!important}*{box-sizing:border-box}section{width:310px;max-width:calc(100vw - 32px);background:white;color:#173548;border:1px solid #cadbe2;border-radius:14px;box-shadow:0 10px 35px #15384626;font:14px/1.55 system-ui,'Microsoft YaHei',sans-serif;overflow:hidden}.mini{width:auto}
    header{display:flex;align-items:center;gap:8px;background:#113e49;color:white;padding:10px 14px}b{flex:1}main{padding:14px;max-height:74vh;overflow:auto}button,select,textarea{font:inherit;color:inherit;border-radius:7px;border:1px solid #cadbe2;background:#fff;width:100%;padding:7px 9px}button,select{cursor:pointer}header button{width:auto;background:none;border:none;padding:0 4px;font-size:18px}button:disabled{opacity:.55;cursor:default}main button{margin-top:10px}button:hover{filter:brightness(.94)}#start,#go{background:#087769;color:white;font-weight:600;border:none}#stop{color:#ac3520;border-color:#cf978c}select,textarea{margin:4px 0 8px}textarea{resize:vertical}label{display:block;margin-top:5px}input{accent-color:#087769;vertical-align:middle}#state{font-weight:bold;overflow-wrap:anywhere}#note,small{display:block;color:#496371;font-size:13px;margin:5px 0;overflow-wrap:anywhere}#summary{background:#fff3dd;color:#743e0b;padding:9px;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:6px}ol{padding-left:24px;max-height:20vh;overflow:auto}li{padding:2px 0}
  </style><section><header><b>课程评教助手　2.0.1</b><button id="fold" title="收起或展开">−</button><button id="close" title="停止并关闭">×</button></header><main>
  <div id="state"></div><div id="note" role="status"></div>
  <div id="settings"><small>作者：DSN KG · <a href="https://github.com/DSN90/swjtu-auto-pk" target="_blank" rel="noopener noreferrer">GitHub</a> / <a href="https://gitee.com/dsn-kg/swjtu-auto-pk" target="_blank" rel="noopener noreferrer">Gitee</a></small><label>选择题<select id="pick">${[...letters].map(l=>`<option value="${l}">全部选 ${l}</option>`).join('')}<option value="">逐题自选（A–E）</option></select></label>
  <label>文字题<select id="textMode"><option value="fill">统一填写</option><option value="skip">忽略，不自动填</option></select></label>
  <textarea id="comment" rows="2" aria-label="统一填写的文字">无</textarea>
  <label><input id="auto" type="checkbox" checked> 自动提交、确认并继续下一门</label>
  <small>按选项字母填写，不代表固定分值。保留已有答案，开始前请核对范围。</small><button id="start">预览</button></div>
  <div id="preview" hidden><ol></ol><div id="summary"></div><button id="go"></button><button id="back">返回修改</button></div>
  <button id="stop" hidden>停止本轮 · Esc</button><button id="focus" hidden>定位当前题</button>
  </main></section>`;
  const $=sel=>ui.querySelector(sel);
  const show=(sel,value)=>{if($(sel).textContent!==value)$(sel).textContent=value;};
  const fold=mini=>{$('section').classList.toggle('mini',mini);show('#fold',mini?'+':'−');};
  host.addEventListener('expand',()=>fold(false));
  $('#fold').onclick=()=>fold(!$('section').classList.contains('mini'));
  $('#textMode').onchange=()=>{$('#comment').hidden=$('#textMode').value==='skip';};
  let run=null, draft=null, notice='';
  const describe=r=>[r.choice?'全部选 '+r.choice:'逐题自选',r.comment===null?'文字忽略':`文字「${r.comment}」`].join(' · ');
  function stop(reason){run=draft=null;notice=reason;fold(false);}
  function targets(s){return s.list?s.list.available:s.info?[s.info]:[];}
  function preview(){
    const s=page(),items=targets(s);if(!items.length||s.list?.ambiguous)return;
    const comment=$('#textMode').value==='skip'?null:$('#comment').value.trim();
    if(comment===''){notice='请输入统一文字，或选择忽略。';tick();return;}
    draft={items:items.map(({key,caption,term,name})=>({key,caption,term,name})),single:!!s.p,choice:$('#pick').value,comment,auto:$('#auto').checked};
    $('ol').replaceChildren(...items.map(item=>{const li=document.createElement('li');li.textContent=item.caption;return li;}));
    show('#summary',describe(draft)+'\n'+(draft.auto?'将向学校提交以上问卷并自动点击提交确认，提交后可能无法修改。请确认这些答案符合你的实际体验。':'只填写。每份问卷由你核对并手动提交。'));
    show('#go',draft.auto?`确认并自动提交 ${items.length} 份`:'确认开始填写');tick();
  }
  function begin(){
    if(!draft||run||document.hidden||live(document,dialogSel+','+masks).length)return;
    const s=page();
    if(s.list?.ambiguous||!!s.p!==draft.single||JSON.stringify(targets(s).map(t=>t.key))!==JSON.stringify(draft.items.map(t=>t.key))){stop('页面已变化，请重新选择。');tick();return;}
    run={...draft,index:0};draft=null;notice='';launch(s);tick();
  }
  function launch(s){
    const item=run.items[run.index];
    Object.assign(run,{...item,phase:s.p?'fill':'opening',until:Date.now()+30000,last:'',focus:'',ready:0,confirmed:false,success:false,returned:false,ack:false,previous:new Map()});
    if(!s.p){const b=s.list?.rows.get(item.key)?.button;if(!b||!visible(b)||blocked(b))return stop('课程不再开放，请刷新核对。');b.click();}
  }
  function respond(item,letter){
    if(item.locked||item.answered||!item.title)return;
    const token=item.number+'|'+item.title;
    if(run.last===token)return '等待页面记录答案，未更新时请手动处理。';
    if(run.focus!==token){run.focus=token;item.q.scrollIntoView({block:'center',behavior:'smooth'});}
    if(item.field){
      const f=item.field,v=run.comment;
      if(v===null)return '已忽略文字题。如为必填题，请手动填写后继续。';
      if(f.value||f===document.activeElement||f.closest('.el-select,.el-autocomplete')||f.getAttribute('role')==='combobox')return '请手动处理此输入框。';
      if((f.maxLength>=0&&v.length>f.maxLength)||v.length<f.minLength||(f.tagName==='INPUT'&&v.includes('\n')))return '文字长度或格式不符，请手填。';
      run.last=token;writeField(f,v);return '已填写文字，等待进度更新。';
    }
    if(!item.choice)return '题型无法识别，请手动回答。';
    if(!letter)return '按 A–E 或点击网页选项。';
    const label=item.map.get(letter);
    if(!label)return `本题没有 ${letter} 选项，请手动回答。`;
    run.last=token;label.click();return '已选 '+letter+'，等待进度更新。';
  }
  // Only a fresh prompt following this submission may receive a confirmation click.
  function alerts(){
    const dialogs=live(document,dialogSel).filter(n=>!live(n,dialogSel).length);
    return [...dialogs,...live(document,messages).filter(n=>!n.closest(dialogSel))];
  }
  function submitted(){
    run.phase='result';run.until=Date.now()+30000;
    run.previous=new Map(alerts().map(n=>[n,text(n)]));
  }
  const failure=/失败|错误|异常|未完成|未填写|未作答|不能提交|无法提交|未提交|不允许|请先|请填写|必填|请重试|未成功|不成功|超时|不足|验证码|登录|至少|校验|不符合要求/;
  const success=/(?:提交|评价|评教)(?:问卷)?成功(?!后|前|时|才|将)|(?:问卷|评价)已成功提交|成功提交(?:问卷|评价)/;
  const isReceipt=msg=>success.test(msg)&&!/(是否|确认提交|确定提交|请提交|未成功|不成功|如果|若提交|成功后|成功时|[?？])/.test(msg);
  const prompt=/确认提交|确定提交|是否提交|提交(?:此|该|本)?(?:问卷|评价|评教)|(?:问卷|评价)提交后|提交后(?:将)?(?:不可|无法|不能)(?:再)?修改/;
  const unrelated=/删除|撤回|退出|注销|离开|重置|清空|暂存|取消提交|放弃|重新提交|重复提交|重新填写|更改密码|支付|授权|确认返回/;
  function processResult(s){
    if(Date.now()>run.until)return stop('未核实提交结果，已停止。请查看学校记录，不会自动重试。');
    if(s.info && s.info.key!==run.key)return stop('问卷已切换，请核对提交记录。');
    const current=alerts().filter(n=>run.previous.get(n)!==text(n));
    if(current.some(n=>failure.test(text(n))||n.matches('.el-message--error,.el-form-item__error,.el-notification.error')||n.querySelector('.el-icon-error,.el-message-box__status.el-icon-error')))return stop('网页提示错误或有未填项，已停止，请核对。');
    const boxes=current.filter(n=>n.matches(dialogSel));
    if(boxes.length>1)return stop('检测到多个弹窗，已停止，请手动检查。');
    const box=boxes[0];
    if(box){
      const content=text(box.querySelector('.el-message-box__message,.el-dialog__body,.vxe-modal--content,[role=document]')||box);
      if(!content)return '等待弹窗加载…';
      if(!run.auto){if(isReceipt(content))run.success=true;return '请自行确认网页提示。';}
      if(unrelated.test(content)||live(box,'input,textarea,select,[contenteditable=true]').length)return stop('不是普通提交确认，已停止，请手动处理。');
      const ok=isReceipt(content);
      if(!ok && (!s.p || !s.info || !prompt.test(content)))return stop('未识别到明确的提交提示，已停止，请手动核对。');
      if(ok?run.ack:run.confirmed)return '等待弹窗关闭…';
      const b=action(box,'button',ok?/^(确定|确认|好的|知道了|我知道了|关闭)$/:/^(确定|确认|提交|确定提交|确认提交|提交问卷|是)$/);
      if(!b)return '等待可用的确认按钮…';
      if(ok){run.success=run.ack=true;}else run.confirmed=true;
      b.click();return ok?'已收到成功提示。':'已点击提交确认，等待网站结果。';
    }
    if(current.some(n=>isReceipt(text(n))))run.success=true;
    if(live(document,dialogSel+','+masks).length)return '等待页面更新…';
    if(s.p){
      if(run.auto&&run.success&&!run.returned&&s.info){
        const back=action(s.p,'.footer-actions button',/^返回$/);
        if(back){run.returned=true;back.click();}
      }
      return run.success?'已收到成功提示，等待返回列表。':'等待提交结果，不会重复提交。';
    }
    if(!s.list)return '等待返回列表…';
    if(s.list.ambiguous)return stop('列表中课程标识重复，已停止。');
    const record=s.list.rows.get(run.key);
    // Returning to the list, a disappearing row, or clicking OK alone is not proof of success.
    if(!run.success&&!record?.done)return '等待系统显示已评价；若未更新，请核对提交结果。';
    if(run.index+1===run.items.length)return stop(`本轮 ${run.items.length} 份已收到完成提示，请以学校记录为准。`);
    if(!run.nextAt)run.nextAt=Date.now()+1200;
    if(Date.now()<run.nextAt||!s.list.rows.has(run.items[run.index+1].key))return '已核实上一份，等待下一门加载…';
    run.nextAt=0;run.index++;launch(s);return '正在打开下一门…';
  }
  function advance(s,state){
    if(document.hidden)return '标签页在后台，已暂停。';
    if(run.phase==='result')return processResult(s);
    if(run.phase==='opening'){
      if(Date.now()>run.until)return stop('打开问卷超时，请重新检查列表。');
      if(!s.info)return '正在打开问卷…';
      run.phase='fill';
    }
    if(!s.p || (s.info && s.info.key!==run.key))return stop('已离开本卷或课程信息不符，已停止。');
    if(!s.info)return '等待课程信息…';
    if(live(document,dialogSel+','+masks).length){run.ready=0;return '等待弹窗处理或页面解锁。';}
    if(state.full){
      if(!run.auto)return '请核对后手动提交并确认。';
      if(live(s.p,'.el-form-item__error,.is-error,.question-locked').length || live(document,messages).some(n=>failure.test(text(n)))){run.ready=0;return '请先检查页面提示。';}
      const submit=action(s.p,'.footer-actions button',/^提交问卷$/);
      if(!submit){run.ready=0;return '等待提交按钮可用…';}
      if(!run.ready)run.ready=Date.now()+3000;
      const left=Math.ceil((run.ready-Date.now())/1000);
      if(left>0)return `${left} 秒后自动提交，按 Esc 可停止。`;
      submitted();submit.click();return '已点击提交，等待网站确认。';
    }
    run.ready=0;
    return state.note || respond(state.next,run.choice);
  }
  function tick(){
    const s=page();
    const state=s.p&&inspect(s.p);
    host.hidden=!run&&!s.p&&!s.list;
    if(host.hidden){draft=null;notice='';return;}
    const status=run&&advance(s,state);
    $('#settings').hidden=!!run||!!draft;$('#preview').hidden=!draft;$('#stop').hidden=!run;
    $('#focus').hidden=!state?.next&&!state?.full;
    show('#focus',state?.full?'定位提交区':'定位当前题');
    if(run){
      show('#state',`${run.index+1}/${run.items.length} · ${run.name} ${state?.progress||''}`);
      show('#note',status||'等待网页…');return;
    }
    if(draft){show('#state',`核对本轮 ${draft.items.length} 份问卷`);show('#note',[...new Set(draft.items.map(i=>i.term))].join('、'));return;}
    const count=targets(s).length;
    $('#start').disabled=!count||!!s.list?.ambiguous;
    show('#start',s.list?`预览本页 ${count} 门课程`:'预览本卷');
    show('#state',s.list?`本页 ${count} 门可评价`:s.info?.name||'加载中…');
    show('#note',notice||(s.list?.ambiguous?'存在重复课程，请检查列表。':s.list?'只处理本页已开放的课程。':'本卷 '+(state?.progress||'加载中')));
  }
  function keydown(e){
    if(e.key==='Escape'&&(run||draft)){stop('已停止。已填或已提交的内容不会撤销。');tick();return;}
    if(!run||run.phase!=='fill'||run.choice||e.repeat||e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||!/^[a-e]$/i.test(e.key))return;
    if(e.composedPath().some(n=>n.isContentEditable||n.matches?.('textarea,select,input:not([type=radio]),[role=textbox]')))return;
    const s=page();if(s.info?.key!==run.key||document.hidden||live(document,dialogSel+','+masks).length)return;
    const state=inspect(s.p);
    if(!state.note&&state.next?.choice){e.preventDefault();respond(state.next,e.key.toUpperCase());}
  }
  function observeClick(e){
    if(!e.isTrusted||!run)return;
    const b=e.target.closest?.('button');if(!b)return;
    if(b.closest(dialogSel)&&run.phase==='result'&&/^(取消|否|返回|关闭)$/.test(text(b)))return stop('已停止，请自行核对结果。');
    if(!b.closest('.paper-page .footer-actions'))return;
    if(text(b)==='返回'&&run.phase!=='result')stop('已停止。');
    if(text(b)==='提交问卷'&&run.phase==='fill'&&readPaper(b.closest('.paper-page'))?.key===run.key)submitted();
  }
  $('#start').onclick=preview;$('#go').onclick=begin;
  $('#back').onclick=()=>{stop('');tick();};$('#stop').onclick=()=>{stop('已停止，不会撤销已提交的问卷。');tick();};
  $('#focus').onclick=()=>{const p=page().p;if(!p)return;const state=inspect(p);(state.full?p.querySelector('.footer-actions'):state.next?.q)?.scrollIntoView({block:'center',behavior:'smooth'});};
  const pause=()=>{if(run)run.ready=0;};
  document.addEventListener('keydown',keydown,true);document.addEventListener('click',observeClick,true);document.addEventListener('visibilitychange',pause);
  function refresh(){try{tick();}catch(error){stop('网页结构异常，已停止。');show('#note',notice);console.warn('评教助手已停止',error);}}
  const timer=setInterval(refresh,350);
  $('#close').onclick=()=>{stop('');clearInterval(timer);document.removeEventListener('keydown',keydown,true);document.removeEventListener('click',observeClick,true);document.removeEventListener('visibilitychange',pause);host.remove();};
  refresh();
})();
