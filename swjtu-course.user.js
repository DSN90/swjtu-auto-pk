// ==UserScript==
// @name         扬华学堂 · 课程评教助手
// @namespace    local.swjtu.course
// @version      2.1.2
// @author       DSN KG (GitHub: DSN90 / Gitee: dsn-kg)
// @homepageURL  https://github.com/DSN90/swjtu-auto-pk
// @source       https://gitee.com/dsn-kg/swjtu-auto-pk
// @description  课程评价助手：满意与改进评语分开编辑，可选多标签页并发，尊重网页计时。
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
  const presets = {
    positive: [
      '老师授课讲贯有伦，深入浅出，诲人不倦，叩鸣相益。(*^▽^*)。',
      '老师善用生活中的例子解释抽象概念，原本想不通的地方，一下子就明白了。',
      '每章结束时，老师都会把零散的知识点串起来，方便我们回顾和梳理。',
      '老师讲例题时不仅给出解法，还会解释为什么从这一步入手，这一点很有帮助。',
      '课堂上提问时，老师愿意听完我们的思路，再耐心指出容易出错的地方。'
    ],
    negative: [
      '无',
      '课业艰深，校核略苛。',
      '难点部分的讲解节奏稍快，希望推导到关键步骤时能稍作停留。',
      '几次作业的截止时间比较集中，建议把大作业拆成几个阶段。',
      '作业反馈有时只有分数，希望能补充常见错误和改进建议。',
      '部分章节的例题偏少，希望在讲完概念后增加一道由浅入深的练习。'
    ]
  };
  const id = 'swjtu-course-helper';
  mount(window);
  function mount(win, slot=null) {
    const {document,location,Event,HTMLTextAreaElement,HTMLInputElement}=win;
    const getComputedStyle=el=>win.getComputedStyle(el);
    const old = document.getElementById(id);
    if(old && slot)old.dispatchEvent(new Event('release-idle'));
    if(old?.isConnected){if(!slot)old.dispatchEvent(new Event('expand'));return;}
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
      const optional=run?.comments!=null && counted && items.find(x=>x.field && !x.answered && x.title);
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
    host.style.cssText='position:fixed;right:14px;top:min(12vh,88px);z-index:1999;max-width:calc(100vw - 20px)';
    document.body.append(host);
    const ui=host.attachShadow({mode:'open'});
    ui.innerHTML=`<style>
      :host{all:initial;color-scheme:light}:host([hidden]),[hidden],.mini main,.mini .version,.mini #close{display:none!important}
      *{box-sizing:border-box}section{--ink:#193542;--muted:#526c78;--accent:#087969;--line:#dae6e6;width:276px;max-width:calc(100vw - 20px);color:var(--ink);background:#fff;border:1px solid #d6e4e4;border-radius:15px;box-shadow:0 12px 32px #1438461c,0 2px 6px #1438460c;font:13px/1.45 'Segoe UI','Microsoft YaHei',sans-serif;overflow:hidden}
      header{display:flex;align-items:center;gap:5px;padding:8px 9px 8px 12px;cursor:grab;touch-action:none;user-select:none;border-bottom:1px solid #e5eeee;background:linear-gradient(110deg,#edf9f5,#fafdfc)}header:active{cursor:grabbing}
      .logo{background:var(--accent);border-radius:7px;padding:4px;width:24px;height:24px;color:white;margin-right:2px}b{font-size:14px;letter-spacing:.3px}.version{font-size:11px;color:#53817b;font-variant-numeric:tabular-nums}
      button,select,textarea{font:inherit;color:inherit;border:1px solid var(--line);border-radius:7px;background:white;min-width:0}button,select{cursor:pointer}button{font-weight:600;line-height:1;padding:0 9px;min-height:30px;transition:background .12s}button:disabled{opacity:.55;cursor:default}button:hover:not(:disabled){background:#e8f5f2;color:var(--accent)}:focus-visible{outline:2px solid #269a8b;outline-offset:1px}
      header button,.swap{border:0;background:transparent;min-height:24px;width:24px;padding:0;display:grid;place-items:center;color:var(--muted)}header button{font:18px/1 'Segoe UI',sans-serif}#fold{margin-left:auto}#close:hover{background:#feebeb;color:#b4232e}
      .mini{width:120px;border-radius:22px}.mini header{padding:5px 7px;border:0;gap:3px}.mini .logo{width:21px;height:21px}.mini b{font-size:12px;letter-spacing:0}.mini b span{display:none}
      main{padding:10px 12px;overflow:auto;max-height:calc(85vh - 44px);overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#c1d7d2 transparent}
      #state{font-weight:650;overflow-wrap:anywhere}#state:before{content:'';display:inline-block;width:6px;height:6px;border-radius:50%;margin:0 7px 2px 2px;background:#109880;box-shadow:0 0 0 3px #e6f7f2}
      #note{font-size:12px;color:var(--muted);overflow-wrap:anywhere;margin-top:3px}#note:empty{display:none}
      #settings{margin-top:9px}.pair{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}.pair label,#parallel,.caption{font-size:12px;color:var(--muted);font-weight:500;min-width:0}
      select{display:block;height:29px;width:100%;padding:0 5px;background:#f8fafb;font-size:13px;font-weight:500;color:var(--ink);margin-top:3px}select:hover,textarea:hover{border-color:#8dbab5}
      .caption{display:flex;align-items:center;justify-content:space-between;margin-top:4px;min-height:24px}.swap{font:18px/1 'Segoe UI Symbol',sans-serif;color:var(--accent)}
      textarea{width:100%;display:block;padding:5px 7px;font-size:12.5px;line-height:18px;resize:vertical;min-height:30px;max-height:130px;scrollbar-width:thin}textarea:focus{border-color:var(--accent);outline:0;box-shadow:0 0 0 2px #e2f4ef}textarea:focus#negative{min-height:48px}
      #parallel,.toggle{display:flex;align-items:center;justify-content:space-between;gap:8px}#parallel{margin-top:9px}#workers{width:172px;margin:0;font-size:12px}.toggle{cursor:pointer;margin:9px 0;font-size:12px;font-weight:600}.toggle input{appearance:none;cursor:pointer;margin:0;width:31px;height:18px;border:1px solid #aec4c6;background:#c5d4d8;border-radius:20px;padding:2px}.toggle input:checked{background:var(--accent);border-color:var(--accent)}.toggle input:before{content:'';display:block;background:#fff;width:12px;height:12px;border-radius:50%;box-shadow:0 1px 3px #113c5050;transition:transform .14s}.toggle input:checked:before{transform:translateX(13px)}
      #start,#go{background:var(--accent);color:#fff;border:none;width:100%;min-height:33px;font-size:13px}#start:hover:not(:disabled),#go:hover:not(:disabled){background:#056456;color:#fff}footer{display:flex;align-items:center;gap:9px;margin-top:7px;font-size:11px;color:#617782}footer span{margin-right:auto}a{color:#246b65;text-decoration:none}a:hover{text-decoration:underline}
      #summary{background:#fff7e8;color:#724719;padding:8px;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:8px;font-size:12px;margin-bottom:8px}ol{padding-left:23px;max-height:19vh;overflow:auto;margin:7px 0 9px;scrollbar-width:thin}li{font-size:12px;padding:2px 0;overflow-wrap:anywhere}#back{margin-top:4px;width:100%;border:0;color:var(--muted)}#lanes{white-space:pre-wrap;overflow-wrap:anywhere;color:#19545d;font-size:12px;line-height:1.75;margin-top:8px;max-height:26vh;overflow:auto;scrollbar-width:thin}
      .actions{display:flex;gap:6px}.actions button{margin-top:8px;flex:1;font-size:12px}#stop{background:#fff6f4;color:#a43a26;border-color:#f4d4ce}#stop:hover{background:#ffe8e5;color:#9e3120}
      @media(max-height:510px){main{max-height:calc(100vh - 65px)}}@media(max-width:290px){.pair{grid-template-columns:1fr}#workers{width:68%}.version{display:none}}
    </style><section aria-label="课程评教助手"><header title="拖动标题栏可移动面板">
      <svg class="logo" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 10v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7M7 9l3 3 8-9"/></svg>
      <b><span>课程</span>评教助手</b><span class="version">v2.1.2</span><button id="fold" title="收起" aria-expanded="true" aria-label="收起">−</button><button id="close" title="停止并关闭" aria-label="停止并关闭">×</button>
    </header><main>
    <div id="state"></div><div id="note" role="status"></div>
    <div id="settings"><div class="pair"><label>选择题<select id="pick">${[...letters].map(l=>`<option value="${l}">全部选 ${l}</option>`).join('')}<option value="">逐题自选</option></select></label>
    <label>文字题<select id="textMode"><option value="fill">按题填写</option><option value="skip">忽略</option></select></label></div>
    <div id="comments">
    <div class="caption"><label for="positive">第 11 题 · 满意之处</label><button class="swap" id="swapPositive" title="切换满意之处评语" aria-label="切换满意之处评语">↻</button></div>
    <textarea id="positive" rows="2"></textarea>
    <div class="caption"><label for="negative">第 12 题 · 最需要改进</label><button class="swap" id="swapNegative" title="切换最需要改进评语" aria-label="切换最需要改进评语">↻</button></div>
    <textarea id="negative" rows="1"></textarea></div>
    <label id="parallel">运行方式<select id="workers"><option value="all">每门一页并发</option><option value="1">单页顺序</option></select></label>
    <label class="toggle">自动提交并确认<input id="auto" type="checkbox" role="switch" checked></label>
    <button id="start">预览</button>
    <footer><span>作者：DSN KG</span><a href="https://github.com/DSN90/swjtu-auto-pk" target="_blank" rel="noopener noreferrer">GitHub</a><a href="https://gitee.com/dsn-kg/swjtu-auto-pk" target="_blank" rel="noopener noreferrer">Gitee</a></footer></div>
    <div id="preview" hidden><ol></ol><div id="summary"></div><button id="go"></button><button id="back">返回修改</button></div>
    <div id="lanes" hidden></div><div class="actions"><button id="stop" hidden>停止本轮 · Esc</button><button id="focus" hidden>定位当前题</button></div>
    </main></section>`;
    const $=sel=>ui.querySelector(sel);
    const show=(sel,value)=>{if($(sel).textContent!==value)$(sel).textContent=value;};
    const panel=$('section'),bar=$('header'),toggle=$('#fold');
    let drag=null;
    const place=(left,top)=>{
      if(host.hidden||!host.isConnected)return;
      const box=panel.getBoundingClientRect();
      if(!box.width)return;
      const x=Math.min(Math.max(8,left),Math.max(8,win.innerWidth-box.width-8));
      const y=Math.min(Math.max(8,top),Math.max(8,win.innerHeight-box.height-8));
      host.style.right=`${Math.round(win.innerWidth-x-box.width)}px`;
      host.style.top=`${Math.round(y)}px`;
    };
    const fit=()=>{const r=panel.getBoundingClientRect();place(r.left,r.top);};
    const sizeObserver=win.ResizeObserver?new win.ResizeObserver(fit):null;
    sizeObserver?.observe(panel);win.addEventListener('resize',fit);
    bar.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary||e.target.closest('button'))return;
      const r=panel.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
      bar.setPointerCapture(e.pointerId);
    };
    bar.onpointermove=e=>{if(drag?.id===e.pointerId)place(e.clientX-drag.x,e.clientY-drag.y);};
    bar.onlostpointercapture=bar.onpointercancel=bar.onpointerup=()=>{drag=null;};
    const fold=mini=>{
      panel.classList.toggle('mini',mini);show('#fold',mini?'+':'−');
      toggle.title=mini?'展开':'收起';toggle.setAttribute('aria-label',toggle.title);
      toggle.setAttribute('aria-expanded',String(!mini));fit();
    };
    host.addEventListener('expand',()=>fold(false));
    toggle.onclick=()=>fold(!panel.classList.contains('mini'));
    $('#textMode').onchange=()=>{$('#comments').hidden=$('#textMode').value==='skip';};
    for(const [key,btn] of [['positive','#swapPositive'],['negative','#swapNegative']]){
      const field=$('#'+key), phrases=presets[key];let index=0;
      field.value=phrases[0];
      $(btn).onclick=()=>{index=(index+1)%phrases.length;field.value=phrases[index];field.rows=key==='negative'&&index===0?1:2;};
    }
    let run=null, draft=null, notice='', pool=null, stale=false;
    const describe=r=>[r.choice?'全部选 '+r.choice:'逐题自选',
      r.comments?`满意之处：${r.comments.positive}\n最需要改进：${r.comments.negative}`:'文字忽略',
      r.workers>1?`将打开 ${r.workers} 个工作页，每门一页，后台也会运行。请保留本页。弹窗受限时自动改为单页顺序。`:'单页顺序'].join('\n');
    function stop(reason,completed=false){
      unwatch();
      if(slot && !slot.finished){
        slot.finished=true;slot.done=completed;slot.status=reason;
        if(!completed)slot.cancel(reason);
      }
      const active=pool;pool=null;
      if(active?.started)stale=true;
      if(active)for(const job of active.jobs){try{job.client?.dispose();}catch{ /* A navigated worker is already inert. */ }}
      run=draft=null;notice=reason;fold(false);
    }
    // All workers share one controller in memory. No storage, tokens or cross-origin messages.
    // Each course belongs to exactly one tab. Do not retry uncertain submissions.
    function fallback(batch,reason){
      // Only switch modes before any worker has been allowed to open a form.
      if(pool!==batch||batch.started)return;
      const plan=batch.plan;
      stop(reason);
      for(const job of batch.jobs){try{job.tab.close();}catch{ /* Already gone. */ }}
      const s=page();
      if(!s.list||s.list.ambiguous||live(document,dialogSel+','+masks).length||
        JSON.stringify(s.list.available.map(t=>t.key))!==JSON.stringify(plan.items.map(t=>t.key)))return stop('课程列表有变化，请重新预览。');
      run={...plan,index:0,workers:1,fallback:reason};launch(s);
    }
    function openPool(plan){
      const batch={plan,jobs:[],started:false,deadline:Date.now()+45000};
      pool=batch;draft=null;notice='';
      for(let i=0;i<plan.workers;i++){
        let tab;
        try{tab=win.open(location.href,'_blank');}catch{tab=null;}
        if(!tab||tab.closed)return fallback(batch,'弹窗被拦截');
        batch.jobs.push({tab,items:[plan.items[i]],plan,
          status:'等待列表加载',finished:false,done:false,completed:0,
          cancel:reason=>{if(pool===batch)stop(`第 ${i+1} 页：${reason} 已停止全组，请核对学校记录。`);}});
      }
    }
    function drivePool(s){
      const batch=pool;
      if(!s.list || s.list.ambiguous)return stop('主页面已变化，已停止全部工作页。');
      try{
        let ready=true;
        for(const job of batch.jobs){
          if(job.done)continue;
          const tab=job.tab;
          if(tab.closed)return job.cancel('工作页关闭。');
          if(job.client && job.doc!==tab.document)return job.cancel('工作页刷新。');
          if(!job.client){
            if(tab.location.href==='about:blank'||!tab.document.body||tab.document.readyState==='loading'){ready=false;continue;}
            if(tab.location.origin!==location.origin)return job.cancel('工作页域名不符。');
            job.doc=tab.document;job.client=mount(tab,job);
            if(!job.client)return job.cancel('工作页已有其他任务。');
          }
          if(!batch.started && !job.client.ready())ready=false;
        }
        if(!batch.started){
          if(Date.now()>batch.deadline)return fallback(batch,'工作页加载超时');
          if(!ready)return;
          if(live(document,dialogSel+','+masks).length||JSON.stringify(s.list.available.map(i=>i.key))!==JSON.stringify(batch.plan.items.map(i=>i.key)))return stop('列表已变化，未启动。请重新预览。');
          // Only start after every window has loaded and matched its assigned rows.
          batch.started=true;
          for(const job of batch.jobs){if(pool!==batch)return;job.client.start();}
        }
        for(const job of batch.jobs){if(pool!==batch)return;if(!job.finished)job.client.step();}
        if(pool===batch&&batch.jobs.every(j=>j.done))stop('所有工作页已收到完成提示，请刷新课程列表核对学校记录。');
      }catch{stop('无法访问工作页，已停止全部任务。请检查登录或改用单页。');}
    }
    function targets(s){return s.list?s.list.available:s.info?[s.info]:[];}
    function preview(){
      const s=page(),items=targets(s);if(stale||!items.length||s.list?.ambiguous)return;
      const comments=$('#textMode').value==='skip'?null:{positive:$('#positive').value.trim(),negative:$('#negative').value.trim()};
      if(comments&&(!comments.positive||!comments.negative)){notice='请填写两条评语，或选择忽略文字题。';tick();return;}
      const workers=!s.p&&$('#workers').value==='all'?items.length:1;
      draft={items:items.map(({key,caption,term,name})=>({key,caption,term,name})),single:!!s.p,choice:$('#pick').value,comments,workers,auto:$('#auto').checked};
      $('ol').replaceChildren(...items.map(item=>{const li=document.createElement('li');li.textContent=item.caption;return li;}));
      show('#summary',describe(draft)+'\n'+(draft.auto?'将向学校提交以上问卷并自动点击提交确认，提交后可能无法修改。请确认这些答案符合你的实际体验。':'只填写。每份问卷由你核对并手动提交。'));
      show('#go',draft.auto?`确认并自动提交 ${items.length} 份`:'确认开始填写');tick();
    }
    function begin(){
      if(!draft||run||document.hidden||live(document,dialogSel+','+masks).length)return;
      const s=page();
      if(s.list?.ambiguous||!!s.p!==draft.single||JSON.stringify(targets(s).map(t=>t.key))!==JSON.stringify(draft.items.map(t=>t.key))){stop('页面已变化，请重新选择。');tick();return;}
      if(draft.workers>1){openPool(draft);tick();return;}
      run={...draft,index:0};draft=null;notice='';launch(s);tick();
    }
    // Fast path only fills an enabled, empty control in the current course.
    // Submission and navigation always stay in the regular controller.
    let watcher=null;
    function unwatch(){watcher?.disconnect();watcher=null;}
    function watchQuestions(){
      unwatch();
      if(!win.MutationObserver)return;
      const task=run, course=run.key;
      try{
        const observer=new win.MutationObserver(records=>{
          if(watcher!==observer||task!==run||run?.key!==course||slot?.finished||!host.isConnected)return;
          if(!['opening','fill'].includes(run.phase)||(!slot&&document.hidden))return;
          try{
            // Ignore the assistant panel and unrelated navigation or animation changes.
            if(!records.some(r=>{
              const node=r.target.nodeType===1?r.target:r.target.parentElement;
              if(!node||node===host)return false;
              if(node.closest('.paper-page'))return true;
              if(r.type!=='childList')return false;
              return [...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('.paper-page')||n.querySelector('.paper-page')));
            }))return;
            const {p,info}=page();
            if(!p||info?.key!==course||live(document,dialogSel+','+masks).length)return;
            const state=inspect(p);
            if(!state.next||state.note||state.full)return;
            run.ready=0;
            const msg=respond(state.next,run.choice);
            if(msg)show('#note',msg);
          }catch(err){
            // Never retry an uncertain click or text write.
            stop('检测到页面异常，已停止，请核对当前答案。');console.warn('评教助手已停止',err);
          }
        });
        observer.observe(document.body,{subtree:true,childList:true,characterData:true,
          attributes:true,attributeFilter:['class','disabled','aria-disabled','readonly','hidden','inert','aria-checked']});
        watcher=observer;
      }catch{unwatch();} // The unchanged 350 ms polling path remains available.
    }
    function launch(s){
      const item=run.items[run.index];
      Object.assign(run,{...item,phase:s.p?'fill':'opening',until:Date.now()+30000,last:'',focus:'',ready:0,confirmed:false,success:false,returned:false,ack:false,previous:new Map()});
      watchQuestions();
      if(!s.p){const b=s.list?.rows.get(item.key)?.button;if(!b||!visible(b)||blocked(b))return stop('课程不再开放，请刷新核对。');b.click();}
    }
    function respond(item,letter){
      if(item.locked||item.answered||!item.title||!visible(item.q))return;
      const token=item.number+'|'+item.title;
      if(run.last===token)return '等待页面记录答案，未更新时请手动处理。';
      if(run.focus!==token){run.focus=token;item.q.scrollIntoView({block:'center',behavior:'smooth'});}
      if(item.field){
        const f=item.field;
        if(!run.comments)return '已忽略文字题。如为必填题，请手动填写后继续。';
        const {number,title}=item;
        const negative=/不满|不太满意|改进|不足|改良|建议/.test(title);
        const positive=/满意|收获|优点/.test(title)&&!negative;
        if((number!==11&&number!==12)||(number===11&&negative)||(number===12&&positive))return '题号或题意与评语不符，请手动填写。';
        const v=number===11?run.comments.positive:run.comments.negative;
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
      unwatch();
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
      if(slot && run.success){slot.completed=1;return stop('已收到提交成功提示。',true);}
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
      if(slot)slot.completed=run.index+1;
      if(run.index+1===run.items.length)return stop(`本轮 ${run.items.length} 份已收到完成提示，请以学校记录为准。`,true);
      if(!run.nextAt)run.nextAt=Date.now()+1200;
      if(Date.now()<run.nextAt||!s.list.rows.has(run.items[run.index+1].key))return '已核实上一份，等待下一门加载…';
      run.nextAt=0;run.index++;launch(s);return '正在打开下一门…';
    }
    function advance(s,state){
      if(document.hidden&&!slot)return '标签页在后台，已暂停。';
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
      if(pool)drivePool(s);
      if(pool){
        host.hidden=false;
        for(const el of ['#settings','#preview','#focus'])$(el).hidden=true;
        $('#stop').hidden=$('#lanes').hidden=false;
        const jobs=pool.jobs;
        show('#state',`并发 ${jobs.length} 页 · 已核实 ${jobs.reduce((n,j)=>n+j.completed,0)}/${pool.plan.items.length}`);
        show('#note','保持主页面打开。任一页按 Esc 可停止整组。');
        show('#lanes',jobs.map((j,i)=>`页 ${i+1} · ${j.done?'已完成':j.status}`).join('\n'));
        return;
      }
      $('#lanes').hidden=true;
      $('#parallel').hidden=!s.list || s.list.available.length<2;
      if(s.list&&!draft&&!run)show('#workers option[value=all]',`并发 · 一门一页（${s.list.available.length}）`);
      host.hidden=!run&&!s.p&&!s.list;
      if(host.hidden){draft=null;notice='';return;}
      const status=run&&advance(s,state);
      $('#settings').hidden=!!run||!!draft;$('#preview').hidden=!draft;$('#stop').hidden=!run;
      $('#focus').hidden=!state?.next&&!state?.full;
      show('#focus',state?.full?'定位提交区':'定位当前题');
      if(run){
        show('#state',`${run.index+1}/${run.items.length} · ${run.name} ${state?.progress||''}`);
        if(slot)slot.status=`${run.name} ${state?.progress||''} ${status||''}`;
        show('#note',(run.fallback?run.fallback+'，已切换至单页顺序。':'')+(status||'等待网页…'));return;
      }
      if(draft){show('#state',`核对本轮 ${draft.items.length} 份问卷`);show('#note',[...new Set(draft.items.map(i=>i.term))].join('、'));return;}
      const count=targets(s).length;
      $('#start').disabled=stale||!count||!!s.list?.ambiguous;
      show('#start',stale?'请刷新列表后再运行':s.list?`预览本页 ${count} 门课程`:'预览本卷');
      show('#state',stale?'本轮已结束，请核对学校记录':s.list?`本页 ${count} 门可评价`:s.info?.name||'加载中…');
      show('#note',notice||(s.list?.ambiguous?'存在重复课程，请检查列表。':s.list?'':'本卷 '+(state?.progress||'加载中')));
    }
    function keydown(e){
      if(e.key==='Escape'&&(run||draft||pool||slot&&!slot.finished)){stop('已停止。已填或已提交的内容不会撤销。');tick();return;}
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
    const timer=slot?null:win.setInterval(refresh,350);
    const leaving=()=>{if(pool||slot&&!slot.finished)stop('页面已离开。');};
    win.addEventListener('pagehide',leaving);
    function dispose(){
      unwatch();
      if(timer!==null)win.clearInterval(timer);
      document.removeEventListener('keydown',keydown,true);document.removeEventListener('click',observeClick,true);
      document.removeEventListener('visibilitychange',pause);
      sizeObserver?.disconnect();win.removeEventListener('resize',fit);
      win.removeEventListener('pagehide',leaving);host.remove();
    }
    host.addEventListener('release-idle',()=>{if(!slot&&!run&&!pool&&!draft)dispose();});
    $('#close').onclick=()=>{stop('已关闭。');dispose();};
    if(slot){
      $('#settings').hidden=true;$('#stop').hidden=false;
      show('#state','并发工作页');show('#note','正在核对本页课程…');
      return {
        ready(){const {list}=page();return list&&!list.ambiguous&&!live(document,dialogSel+','+masks).length&&slot.items.every(i=>list.rows.get(i.key)?.button);},
        start(){run={...slot.plan,items:slot.items,index:0};launch(page());},
        step(){tick();if(slot.finished){$('#settings').hidden=true;show('#state',slot.done?'本页完成':'已停止');}},
        dispose
      };
    }
    refresh();
  }
})();
