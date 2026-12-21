// The viewer owns the data and actions. The question classifier can
// select a reading topic but cannot supply measurements, markup or commands.
(function () {
  'use strict';
  const topics=['why','numbers','time','finish','examples','evidence','other'];
  function intent(text) {
    if (/(?:给我|想|看看|找|看一?个|来个).*(?:失败的|例子|碰壁的|被拒的)|P\d+-[a-z]+-\d+|哪几|还有哪些|换一个|换个|换一组|列举|举个|还有吗|举例|(?:failure|failed) cases|list cases|another case|事件列表|list events|show me failures/i.test(text)) return 'examples';
    if (/案例|反例|例子|examples?/i.test(text) && !/为什么|为何|原因|哪里|什么时候|多少|结果|失败了|证据|why|when|how|what happened/i.test(text)) return 'examples';
    if (/证据|证明|来源|可信|核对|重算|验证|确定吗|proof|verify|verified|evidence|source/i.test(text)) return 'evidence';
    if (/请求了|余量|间隙|超[出限]了?多少|差多少|数值|实际|实到|请求|限值|读数|Q\d|gap|limit|value|how much|actual|request|reading/i.test(text)) return 'numbers';
    if (/何时|哪[个一]步|几秒|时间|时候|定位|回放|重播|跳到|看看|when|where|replay|jump|time/i.test(text)) return 'time';
    if (/为何|为什么|怎么会|why\b/i.test(text)) return 'why';
    if (/后来|接下来|之后|后续|最后|最终|继续|结果|完成|结束|还在|停了吗|then|after|finish|complet|did it stop|outcome/i.test(text)) return 'finish';
    if (/为何|为什么|怎么|失败|哪[里儿]|触|碰|撞|被拒|拒绝|发生|停|原因|分析|解释|哪里|为啥|why|what happened|error|fail|contact|reason|reject|explain/i.test(text)) return 'why';
    return '';
  }

  // One-nearest-neighbour classifier for questions beyond explicit commands.
  // Its examples describe language only. No case, run or user history is training data.
  const phrases={
    why:['出了什么问题','哪里不对劲','卡在哪了','怎么回事','what went wrong','what caused this','what led to the halt'],
    numbers:['还剩几微米','差了多少','是多少毫米','剩多少空间','偏了多少','how far off','how close was it','what distance separates them','show the measurements'],
    time:['带我到那个瞬间','在哪一帧','跳到出错那一刻','从哪开始','which instant','take me there','show me that frame'],
    finish:['后来怎么样了','还动不动了','接着呢','有没有做完','到最后呢','how did it end','what came next','did it keep moving'],
    examples:['找几个不成功的场景','还有别的吗','换一条看看','切到下一条','列出出错记录','show another one','show me failures','list the runs'],
    evidence:['判断靠谱吗','这个结论可靠吗','凭什么这么说','有依据吗','how do you know','is this certified','can I trust this']
  };
  function features(text){
    const tokens=new Set();
    for(const part of text.toLowerCase().match(/[a-z]+|[\u3400-\u9fff]+/g)||[]){
      if(/^[a-z]/.test(part)) tokens.add(part);
      else for(let i=1;i<part.length;i++) tokens.add(part.slice(i-1,i+1));
    }
    return tokens;
  }
  const samples=Object.entries(phrases).flatMap(([topic,items])=>items.map(s=>[topic,features(s)]));
  function nearest(text){
    const words=features(text);
    let best=.43, label='other';
    for(const [topic,example] of samples){
      let n=0;
      for(const token of example) if(words.has(token)) n++;
      if(n<2)continue;
      const score=n/Math.sqrt(words.size*example.size);
      if(score>best){best=score;label=topic}
    }
    return label;
  }
  // Pages never contacts a model service. Use only an already available browser
  // session for ambiguous questions. Each prompt is independent of the viewer.
  async function classify(question,previous,signal,model=globalThis.LanguageModel){
    const fallback=()=>({topic:nearest(question),native:false});
    // Use the bilingual classifier directly for Chinese. Declaring an unsupported
    // input language can produce a browser error even in an availability probe.
    if(!model?.availability || /[\u3400-\u9fff]/.test(question))return fallback();
    const languages=['en'];
    const options={expectedInputs:[{type:'text',languages}],expectedOutputs:[{type:'text',languages:['en']}]};
    let session;
    try{
      if(await model.availability(options)!=='available' || signal.aborted)return fallback();
      session=await model.create({...options,signal});
      const prompt='Classify this simulator question. Return just one label: why (cause), numbers (values or difference), time (locate or replay), finish (outcome), examples (other runs), evidence (verification), other (unrelated). Previous label: '+
        (previous||'none')+'\nQuestion: '+question;
      const label=(await session.prompt(prompt,{signal})).trim().toLowerCase();
      if(topics.includes(label))return {topic:label,native:true};
    }catch{
      // Unsupported languages, interruptions and unavailable models all have a page-only fallback.
    }finally{
      session?.destroy();
    }
    return fallback();
  }

  function mount({before,read,pause,examples,filterCases}) {
    const t=(en,zh)=>document.documentElement.lang.startsWith('zh')?zh:en;
    const make=(tag,name='',value='')=>{
      const node=document.createElement(tag);
      node.className=name;
      node.textContent=value;
      return node;
    };
    const button=(value,action,name='')=>{
      const b=make('button',name,value);
      b.type='button';b.onclick=action;
      return b;
    };
    const host=make('div');
    host.id='caseChat';
    before.before(host);
    const root=host.attachShadow({mode:'open'});
    const style=make('style');
    style.textContent=`
      :host{display:flex;color:#183543;--green:#007970;--line:#d7e4e7;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      *{box-sizing:border-box} [hidden]{display:none!important}
      button,input{font:inherit;color:inherit} button{border:0;background:none;padding:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
      button:focus-visible,input:focus-visible{outline:2px solid #078f89;outline-offset:2px}
      button:disabled{opacity:.48;cursor:default}
      svg{width:18px;height:18px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round;flex:none}
      .toggle{height:34px;font-weight:620;font-size:13px;color:#006f66;border:1px solid #bcdedb;background:#f2fbf9;padding:0 11px;border-radius:9px;white-space:nowrap}
      .toggle:hover,.toggle[aria-expanded=true]{background:#def5f0;color:#00564f}
      .panel{position:fixed;top:72px;right:20px;z-index:45;display:flex;flex-direction:column;width:min(377px,calc(100vw - 24px));
        max-height:min(566px,calc(100dvh - 90px));background:white;border-radius:17px;border:1px solid #ccdde1;box-shadow:0 12px 46px #102c4130,0 2px 8px #102c410d;overflow:hidden;text-align:left}
      .heading,.compose,.line,.row{display:flex;align-items:center;gap:8px}
      .heading{padding:13px 14px 9px}.panel>*:not(.thread){flex-shrink:0}.thread .bubble:not(:last-child) .event{display:none}.heading strong{font-size:16px;letter-spacing:-.25px;flex:1}
      .heading>svg{color:var(--green);width:21px;height:21px}
      .icon{border-radius:7px;width:30px;height:30px;color:#55747c}
      .icon:hover{background:#eaf4f3}.icon svg{width:16px;height:16px}
      .context{padding:0 16px 12px;color:#4a6979;font-size:12px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
      .thread{overscroll-behavior:contain;overflow-y:auto;padding:14px;min-height:72px;background:#f3f7f8;border-block:1px solid #e2ebee;scrollbar-width:thin}
      .bubble{padding:11px 13px;border-radius:3px 13px 13px 13px;background:white;border:1px solid #dfebed;overflow-wrap:anywhere;font-size:13px;line-height:1.62;white-space:pre-line}
      .bubble+.bubble{margin-top:11px}
      .mine{margin-left:auto;background:#007970;color:white;width:fit-content;max-width:90%;border:0;border-radius:13px 3px 13px 13px;padding:8px 12px}
      .subject{color:#9b3d22;display:block;font-size:13px;line-height:1.5;margin-bottom:5px}
      .row{gap:6px;flex-wrap:wrap;margin-top:9px}
      .action,.chip{border-radius:8px;padding:6px 9px;font-size:12px;line-height:1.4;color:#006d66;font-weight:560}
      .action{background:#e4f5f2;text-align:left}.action:hover,.chip:hover{background:#cfefeb}
      .action:first-child{background:#007970;color:white}.action:first-child:hover{background:#00665e}
      .chip{border:1px solid #ccdfdf;padding:5px 8px}
      .suggest{display:flex;padding:11px 13px 0;gap:6px;flex-wrap:wrap}
      .compose{margin:11px 13px 8px;padding:5px 5px 5px 11px;border:1px solid #b6cccf;border-radius:12px}
      .compose:focus-within{border-color:#007970;box-shadow:0 0 0 2px #dff2ef}
      input{min-width:0;flex:1;padding:4px 0;border:0;background:transparent;font-size:14px}input:focus-visible{outline:none}
      .send{width:32px;height:32px;border-radius:8px;background:#007970;color:white}
      .line{padding:0 15px 11px;color:#58727f;font-size:11.5px;gap:6px;line-height:1.4}
      .line:before{content:'';height:6px;width:6px;border-radius:50%;background:#0a9181;flex:none}
      @media(max-width:930px){.toggle span{display:none}.toggle{width:32px;padding:0}}
      @media(max-width:650px){.panel{right:8px;top:62px;width:calc(100vw - 16px);max-height:min(490px,calc(100dvh - 72px))}.toggle{border:none;background:none;width:28px}input{font-size:16px}}
      @media(max-height:420px){.panel{top:6px;max-height:calc(100dvh - 12px)}.suggest,.context{display:none}.heading{padding:5px 10px}.compose{margin:6px 11px}}
    `;
    function icon(path) {
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),d=document.createElementNS(ns,'path');
      svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
      d.setAttribute('d',path);svg.append(d);return svg;
    }
    const chatIcon='M20 14a4 4 0 0 1-4 4H9l-5 3v-4a4 4 0 0 1-2-3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4zM7 9h8M7 13h5';
    const panel=make('section','panel'),heading=make('div','heading'),name=make('strong'),text=make('span');
    const toggle=button('',()=>panel.hidden?show():hide(),'toggle');
    toggle.append(icon(chatIcon),text);
    const wipe=button('',()=>{reset();input.focus()},'icon');
    wipe.append(icon('M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7'));
    const close=button('',()=>hide(),'icon');
    close.append(icon('M6 6l12 12M6 18L18 6'));
    const context=make('div','context'),thread=make('div','thread'),suggest=make('div','suggest');
    const compose=make('div','compose'),input=make('input'),line=make('div','line');
    input.maxLength=320;input.autocomplete='off';input.spellcheck=false;
    const send=button('',()=>ask(input.value),'send');
    send.append(icon('M12 19V5M5 12l7-7 7 7'));
    compose.append(input,send);
    panel.hidden=true;panel.setAttribute('role','dialog');panel.id='caseDialog';
    toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');
    thread.setAttribute('role','log');thread.setAttribute('aria-live','polite');
    line.setAttribute('role','status');
    heading.append(icon(chatIcon),name,wipe,close);
    panel.append(heading,context,thread,suggest,compose,line);
    root.append(style,toggle,panel);
    let previous='',active=null,request=null,revision=0,offset=0,choices=[];
    function label(el,value){el.setAttribute('aria-label',value);el.title=value}
    function translate(){
      text.textContent=t('Ask','问案例');
      name.textContent=t('Case assistant','案例助手');
      label(panel,name.textContent);label(toggle,name.textContent);
      label(wipe,t('Clear conversation','清空对话'));label(close,t('Close','关闭'));
      label(send,t('Send','发送'));
      input.placeholder=t('Ask about this run…','问问这次执行…');
      input.setAttribute('aria-label',input.placeholder);
      status();
    }
    function status(value){
      line.textContent=value || t('In-browser · Answers use run data','网页内分析 · 回答取自执行记录');
    }
    function cancel(){
      revision++;request?.abort();request=null;send.disabled=false;status();
    }
    function hide(){
      cancel();panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.focus({preventScroll:true});
    }
    function show(){
      pause();panel.hidden=false;toggle.setAttribute('aria-expanded','true');
      update();
      if(!matchMedia('(pointer:coarse)').matches) input.focus({preventScroll:true});
    }
    function bubble(message,mine=false,subject=''){
      if(mine)thread.querySelectorAll('.event').forEach(row=>row.remove());
      const b=make('div',mine?'bubble mine':'bubble');
      if(subject) b.append(make('strong','subject',subject));
      b.append(document.createTextNode(message));
      thread.append(b);
      while(thread.children.length>24) thread.firstChild.remove();
      scroll(b);
      return b;
    }
    function scroll(b){
      requestAnimationFrame(()=>{
        if(b!==thread.lastChild)return;
        const top=b.getBoundingClientRect().top-thread.getBoundingClientRect().top;
        thread.scrollTop+=Math.min(top-10,thread.scrollHeight-thread.scrollTop-thread.clientHeight);
      });
    }
    // A phone rotation or the keyboard can shrink the log after a reply.
    new ResizeObserver(()=>{
      if(!panel.hidden && thread.lastChild) scroll(thread.lastChild);
    }).observe(thread);
    function actions(b,list,type=''){
      const row=make('div','row '+type);
      const generation=active;
      for(const item of list.filter(Boolean)){
        const btn=button(item.label,()=>{
          if(generation!==read()?.key || !b.isConnected) return;
          if(item.close) hide();
          item.run();
        },'action');
        row.append(btn);
      }
      if(row.childElementCount)b.append(row);
      scroll(b);
    }
    function reset(){
      cancel();previous='';offset=0;choices=[];thread.replaceChildren();input.value='';
      const data=read();active=data?.key;
      context.textContent=data?.name || t('Waiting for a run','等待运行案例');
      suggest.replaceChildren();
      if(!data){bubble(t('Load a case and run it first.','先选择案例并运行。'));return}
      const hit=data.event;
      const greeting=data.illustration || (hit?(hit.replay?t('Ask why this happened, check the numbers or replay the lead-in.',
        '可以问它为什么发生、差了多少，或回放事发前的动作。'):
        t('Ask about the cause or the readings. There is no earlier motion to replay.',
        '可以问原因或查看读数。这条事件没有可回放的前段动作。')):
        data.empty || t('No finding in this run. Try another case.','这次执行没有报告异常。可以换一个案例看看。'));
      const b=bubble(greeting,false,hit?.title);
      if(hit) eventActions(b,hit);
      else if(examples && examples().length) listCases(b);
      const chips=hit?[[t('Why?','为什么？'),'why'],[t('Values','看数值'),'numbers'],[t('Outcome','最后怎样？'),'finish']]:
        [[t('Outcome','执行结果'),'finish'],[t('Evidence','证据来源'),'evidence']];
      if(examples && examples().length) chips.push([t('Examples','看反例'),'examples']);
      else if(data.more) chips.push([t('Events','事件列表'),'examples']);
      for (const [title,topic] of chips) suggest.append(button(title,()=>ask(title,topic),'chip'));
    }
    function update(){
      if(panel.hidden && active==null) return;
      const s=read();
      if(panel.hidden){
        if(active!==s?.key) clear();
        return;
      }
      if(s?.key!==active || !thread.childElementCount) reset();
    }
    function eventActions(b,hit){
      actions(b,[hit.jump && {label:t('Locate','定位事件'),close:true,run:hit.jump},
        hit.replay && {label:t('Replay lead-in','回放前段'),close:true,run:hit.replay}],'event');
    }
    function listCases(b,query=''){
      let options=examples?.()||[];
      if(!options.length) return;
      const key=query.match(/P\d+-[a-z]+-\d+/i)?.[0];
      if(key) options=options.filter(o=>o.label.toLowerCase().includes(key.toLowerCase()));
      else if(filterCases) options=filterCases(options,query);
      if(offset>=options.length) offset=0;
      if(!options.length){
        choices=[];
        b.textContent=t('No matching case loaded. Try “examples” to browse.','没有匹配的记录，可以问“有哪些反例”。');
        return;
      }
      choices=options.slice(offset,offset+4);
      const displayed=choices.slice();
      if(options.length>4) displayed.push({label:t('More…','换一组'),run:()=>{
        offset=(offset+4>=options.length)?0:offset+4;
        listCases(bubble(t('More cases','其他案例')),query);
      }});
      actions(b,displayed);
    }
    function respond(topic,q){
      const data=read();
      if(!data)return;
      const wasBrowsing=previous==='examples';
      previous=topic;
      const hit=data.event;
      if(topic==='examples'){
        const next=wasBrowsing && /换|还有|更多|more|next/i.test(q);
        offset=next && offset+4<(examples?.().length||0)?offset+4:0;
        thread.querySelectorAll('.row').forEach(row=>row.remove());
        const available=examples?.().length;
        const b=bubble(available?t('Choose a case to inspect.','选择要查看的案例。'):
          data.illustration || t('Select a reported event.','选择一条已报告的事件。'));
        if(data.more && (!available || /事件|events?/i.test(q))) actions(b,data.more);
        if(examples) listCases(b,q);
        if(!available && !data.more) b.textContent=data.empty || t('No other events loaded.','未加载其他事件。');
        return;
      }
      if(topic==='evidence' || topic==='finish'){
        const b=bubble(data[topic]);
        if(hit) eventActions(b,hit);
        return;
      }
      if(topic==='other'){
        bubble(t('I can explain this run, its recorded values and its outcome. Try “why did it stop?”',
          '我能查当前案例的事件、读数和结果。试试问“为什么停了？”'));return;
      }
      if(!hit){
        const b=bubble(data.empty || t('No finding recorded.','未记录异常。'));
        if(examples) listCases(b,q);
        return;
      }
      const body=topic==='numbers'?hit.numbers:topic==='time'?hit.timing:hit.reason;
      const b=bubble(body || t('This record does not include that information.','这条记录没有提供这项信息。'),false,hit.title);
      eventActions(b,hit);
    }
    async function ask(raw,preset){
      const q=raw.trim();
      if(!q || request || !read())return;
      update();
      bubble(q,true);input.value='';
      const index=q.match(/第\s*([1-4一二三四])\s*(?:个|条|例)|(?:case|number)\s*([1-4])\b/i);
      if(index && previous==='examples' && choices.length){
        const i='一二三四'.indexOf(index[1]),choice=choices[i<0?Number(index[1]||index[2])-1:i];
        if(choice){
          actions(bubble(t('Open this case?','查看这条案例？')),[choice]);
          return;
        }
      }
      let topic=preset || intent(q);
      status();
      if(!topic){
        const current=revision;
        const controller=new AbortController();
        request=controller;send.disabled=true;
        status(t('Reading question…','正在理解问题…'));
        let timer;
        try{
          const answer=await Promise.race([
            classify(q,previous,controller.signal),
            new Promise(resolve=>{timer=setTimeout(()=>{
              controller.abort();resolve({topic:nearest(q),native:false});
            },6000)})
          ]);
          if(revision!==current || read()?.key!==active)return;
          topic=answer.topic;
          status(answer.native?t('Browser model · Answers use run data','浏览器模型 · 回答取自执行记录'):undefined);
        }finally{
          clearTimeout(timer);
          if(revision===current){request=null;send.disabled=false}
        }
      }
      respond(topic||'other',q);
    }
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();ask(input.value)}};
    host.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')hide()});
    host.addEventListener('click',e=>e.stopPropagation());
    new MutationObserver(()=>{translate();reset()}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
    translate();
    function clear(){cancel();previous='';active=null;choices=[];thread.replaceChildren();input.value='';if(!panel.hidden)reset()}
    return {update,clear};
  }
  globalThis.CaseChat={mount,intent,nearest,classify};
})();
