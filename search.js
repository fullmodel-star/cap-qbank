/* 2026-12-23 題目搜尋：一次搜會考＋學測全部題目（題幹、選項、文章、解析；非選含題目與參考答案／範文），資料都內嵌在 index.html，離線可搜。
   看另一種考試的題目時，先切到那一種（換網址重新載入）再開題目，作答與錯題照原本的鍵記錄；這種「為了看題目的切換」不改使用者記住的考試。 */
(function(){
  var KEY='engqb_search', HOP='engqb_hop', VIEW='engqb_view', PAGE=50;
  var BANK={cap:QB_CAP, gsat:QB_GSAT}, NAME={cap:'會考',gsat:'學測'};
  var FIELD={stem:'題幹',opts:'選項',pass:'文章',expl:'解析'};

  function ss(k){ try{ return sessionStorage.getItem(k); }catch(e){ return null; } }
  function ssSet(k,v){ try{ if(v==null) sessionStorage.removeItem(k); else sessionStorage.setItem(k,v); }catch(e){} }
  var st={q:'',exam:'all',year:'all',type:'all',n:PAGE,open:null,y:0};
  try{ var saved=JSON.parse(ss(KEY)||'null'); if(saved) Object.assign(st,saved); }catch(e){}
  function persist(){ ssSet(KEY,JSON.stringify(st)); }

  /* 比對用：全形英數符號→半形、彎引號→直引號、小寫。一個字換一個字，長度不變，標記位置才對得上原文。 */
  function fold(s){ return String(s||'').replace(/[\uFF01-\uFF5E]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-0xFEE0);})
    .replace(/[\u2018\u2019]/g,"'").replace(/[\u201C\u201D]/g,'"').replace(/[\u3000\u00a0]/g,' ')
    .replace(/[A-Z]/g,function(c){return c.toLowerCase();}); }
  function terms(q){ return fold(q).split(/\s+/).filter(Boolean); }
  function ranges(text,ts){
    var f=fold(text), r=[];
    ts.forEach(function(t){ var i=f.indexOf(t); while(i>=0){ r.push([i,i+t.length]); i=f.indexOf(t,i+t.length); } });
    r.sort(function(a,b){return a[0]-b[0];});
    return r.reduce(function(o,x){ var last=o[o.length-1]; if(last&&x[0]<=last[1]) last[1]=Math.max(last[1],x[1]); else o.push(x.slice()); return o; },[]);
  }
  function hl(text,ts){
    text=String(text==null?'':text); var out='', p=0;
    ranges(text,ts).forEach(function(r){ out+=esc(text.slice(p,r[0]))+'<mark>'+esc(text.slice(r[0],r[1]))+'</mark>'; p=r[1]; });
    return out+esc(text.slice(p));
  }
  function snippet(text,ts){
    text=String(text).replace(/\s+/g,' '); var r=ranges(text,ts)[0];
    var a=r?Math.max(0,r[0]-34):0, b=Math.min(text.length,a+110);
    return (a>0?'…':'')+hl(text.slice(a,b),ts)+(b<text.length?'…':'');
  }

  /* ---------- 索引 ---------- */
  var index=null, byKey={};
  function optText(o){ return Object.keys(o||{}).filter(function(k){return o[k]!=null&&!/^(圖 \([A-D]\)|[A-D])$/.test(o[k]);}).map(function(k){return '('+k+') '+o[k];}).join('　'); }
  function build(){
    if(index) return index; index=[];
    ['cap','gsat'].forEach(function(ex){
      var B=BANK[ex], PS=B.passages||{};
      (B.reading||[]).concat(B.listening||[]).forEach(function(q){
        var listen=q.id.charAt(0)==='L', p=q.pkey?PS[q.pkey]:null;
        index.push({key:q.id, ex:ex, q:q, year:q.year, no:q.no, type:listen?'聽力':q.type,
          f:{ stem:q.stem||'', opts:optText(q.options),
              pass:p?[p.genre,p.topic,p.picOnly?'':(p.text||p.body||'')].join(' '):'', expl:q.expl||'' }});
      });
      Object.keys(B.nonchoice||{}).forEach(function(y){
        var d=B.nonchoice[y];
        (d.translation||[]).forEach(function(t,i){
          index.push({key:'N'+y+'-T'+(i+1), ex:ex, nc:t, year:+y, no:i+1, type:'中譯英', f:{stem:t.zh, opts:'', pass:'', expl:[t.ref,t.note].join(' ')}});
        });
        if(d.essay) index.push({key:'N'+y+'-W', ex:ex, essay:d.essay, year:+y, no:1, type:'英文作文',
          f:{stem:d.essay.prompt, opts:'', pass:'', expl:[d.essay.sample].concat(d.essay.points||[]).join(' ')}});
      });
    });
    index.forEach(function(it){
      it.folded=fold([it.f.stem,it.f.opts,it.f.pass,it.f.expl].join('\n')+'\n'+(it.type==='聽力'?'聽力':''));
      byKey[it.key]=it;
    });
    index.sort(function(a,b){ return (a.ex===b.ex?0:(a.ex==='cap'?-1:1)) || b.year-a.year || rank(a)-rank(b) || a.no-b.no; });
    return index;
  }
  function rank(it){ return it.nc||it.essay?2:(it.type==='聽力'?1:0); }
  function label(it){
    if(it.nc) return it.year+' '+NAME[it.ex]+' 中譯英 第 '+it.no+' 題';
    if(it.essay) return it.year+' '+NAME[it.ex]+' 英文作文';
    return it.year+' '+NAME[it.ex]+(it.type==='聽力'?' 聽力':'')+' 第 '+it.no+' 題';
  }

  /* 跳題：「112 會考 25」「112學測第44題」「112 會考聽力 3」「會考 112 25」「112 25」。回傳 null＝不是跳題寫法。 */
  function jump(raw){
    var s=fold(raw).trim(); if(!s) return null;
    var ex=null, listen=false;
    s=s.replace(/會考/,function(){ex='cap';return ' ';}).replace(/學測/,function(){ex=ex||'gsat';return ' ';})
       .replace(/聽力|聽/,function(){listen=true;return ' ';});
    var m=s.match(/^\s*(1\d\d)\s*(?:年\s*|[\s\-–.\/]+)(?:第\s*)?(\d{1,2})\s*(?:題)?\s*$/) || (ex||listen ? s.match(/^\s*(1\d\d)\s*第?\s*(\d{1,2})\s*題?\s*$/) : null);
    if(!m) return null;
    var y=+m[1], no=+m[2];
    if(!ex && !BANK.cap.meta.years.concat(BANK.gsat.meta.years).includes(y)) return null;
    return build().filter(function(it){ return it.q && it.year===y && it.no===no && (!ex||it.ex===ex) && (!listen||it.type==='聽力'); });
  }

  function passFilters(it){ return (st.exam==='all'||it.ex===st.exam) && (st.year==='all'||it.year===+st.year) && (st.type==='all'||it.type===st.type); }
  function search(){
    var ts=terms(st.q), any=ts.length||st.exam!=='all'||st.year!=='all'||st.type!=='all';
    if(!any) return {ts:ts, list:null};
    var list=build().filter(function(it){
      return passFilters(it) && ts.every(function(t){ return it.folded.indexOf(t)>=0; });
    });
    return {ts:ts, list:list};
  }

  /* ---------- 搜尋頁 ---------- */
  function types(){
    var seen=build().filter(function(it){return st.exam==='all'||it.ex===st.exam;}).map(function(it){return it.type;});
    var order=TYPEORDER.concat(['聽力','中譯英','英文作文']);
    return order.filter(function(t){return seen.indexOf(t)>=0;});
  }
  function select(id,label,cur,opts){
    return '<label class="sf"><span>'+label+'</span><select id="'+id+'">'+opts.map(function(o){
      return '<option value="'+o[0]+'"'+(String(cur)===String(o[0])?' selected':'')+'>'+o[1]+'</option>'; }).join('')+'</select></label>';
  }
  function typeOptions(){
    if(st.type!=='all'&&types().indexOf(st.type)<0){ st.type='all'; persist(); }
    $('#stype').innerHTML=[['all','全部']].concat(types().map(function(t){return [t,t];})).map(function(o){
      return '<option value="'+o[0]+'"'+(st.type===o[0]?' selected':'')+'>'+o[1]+'</option>'; }).join('');
  }
  window.renderSearch=function(){
    if(st.type!=='all'&&types().indexOf(st.type)<0) st.type='all';
    var years=BANK.cap.meta.years.slice().sort(function(a,b){return b-a;});
    $('#v-search').innerHTML=
      '<button class="back" onclick="go(\'home\')">‹ 返回</button>'+
      '<div class="sect" style="margin-top:2px">🔍 題目搜尋（會考＋學測）</div>'+
      '<form id="sform" role="search" autocomplete="off"><input id="sq" type="search" enterkeyhint="search" aria-label="關鍵字或題號" placeholder="中英文關鍵字，或「112 會考 25」" value="'+esc(st.q)+'"></form>'+
      '<div class="sfilters">'+
        select('sexam','考試',st.exam,[['all','全部'],['cap','會考'],['gsat','學測']])+
        select('syear','年度',st.year,[['all','全部']].concat(years.map(function(y){return [y,y+' 年'];})))+
        select('stype','題型',st.type,[['all','全部']].concat(types().map(function(t){return [t,t];})))+
      '</div><div id="sres" aria-live="polite"></div>';
    var input=$('#sq'), timer=null;
    input.addEventListener('input',function(){ clearTimeout(timer); timer=setTimeout(function(){ st.q=input.value; st.n=PAGE; persist(); results(); },150); });
    $('#sform').addEventListener('submit',function(e){ e.preventDefault(); clearTimeout(timer); st.q=input.value; st.n=PAGE; persist();
      var j=(jump(st.q)||[]).filter(passFilters); if(j.length){ openQ(j[0].key); return; } results(); input.blur(); });
    ['exam','year','type'].forEach(function(k){ $('#s'+k).addEventListener('change',function(){ st[k]=this.value; st.n=PAGE; persist();
      if(k==='exam') typeOptions(); results(); }); });   // 不整頁重畫，鍵盤焦點留在原本的選單
    results();
  };
  function hit(it,ts,jumping){
    var order=['stem','opts','pass','expl'], field=null;
    for(var i=0;i<order.length&&!field;i++){ if(ts.some(function(t){return fold(it.f[order[i]]).indexOf(t)>=0;})) field=order[i]; }
    var shown=field||(it.f.stem?'stem':'opts');
    var text=it.f[shown]||(it.f.pass?it.f.pass:'請看原卷圖');
    var where=field? (it.nc||it.essay ? (field==='stem'?'題目':'參考答案／範文') : FIELD[field]) : '';
    return '<button class="shit'+(jumping?' sjump':'')+'" data-key="'+it.key+'">'+
      '<span class="shead"><b>'+esc(label(it))+'</b><span class="tag">'+esc(it.type)+'</span>'+(where?'<span class="swhere">符合：'+where+'</span>':'')+(jumping?'<span class="swhere">開啟這一題 ›</span>':'')+'</span>'+
      '<span class="ssnip">'+snippet(text,ts)+'</span></button>';
  }
  function results(){
    var box=$('#sres'), j=jump(st.q), html='';
    if(j){
      var f=j.filter(passFilters);
      html=f.length? '<div class="scount">跳到指定題目</div>'+f.map(function(it){return hit(it,[],true);}).join('')
                   : '<div class="empty">'+(j.length?'有這一題，但被上面的篩選排除了。把考試、年度、題型改成「全部」就能開。':'找不到這一題。請確認年度、考試和題號。')+'</div>';
    } else {
      var r=search();
      if(!r.list) html='<div class="empty">輸入關鍵字（空格分開＝都要符合），或用上面的年度、題型挑題。<br>直接跳題：112 會考 25、113 學測 40、112 會考聽力 3</div>';
      else if(!r.list.length) html='<div class="empty">沒有符合的題目。試試少打幾個字，或把篩選改成「全部」。</div>';
      else html='<div class="scount">共 '+r.list.length+' 題</div>'+r.list.slice(0,st.n).map(function(it){return hit(it,r.ts,false);}).join('')+
        (r.list.length>st.n?'<button class="btn ghost" id="smore" style="width:100%">再顯示 '+Math.min(PAGE,r.list.length-st.n)+' 題</button>':'');
    }
    box.innerHTML=html;
    box.querySelectorAll('.shit').forEach(function(b){ b.onclick=function(){ openQ(b.dataset.key); }; });
    var more=$('#smore'); if(more) more.onclick=function(){ st.n+=PAGE; persist(); results(); };
  }

  /* ---------- 題目頁 ---------- */
  var view={pick:null,sent:false,peek:false};
  function openQ(key){
    build(); var it=byKey[key]; if(!it) return;
    if(examPending()){ quitSheet(); return; }
    if(!$('#v-search').classList.contains('hidden')) st.y=window.scrollY;
    st.open=key; persist();
    if(it.q && it.ex!==EXAM.id){ hop(it.ex); return; }   // 作答紀錄分兩種考試：先切過去
    view={pick:null,sent:false,peek:false}; go('qdetail');
  }
  function hop(ex){
    var to=EXAMS[ex];
    qbCarryDark(ex);
    try{ if(localStorage.getItem('engwc.'+EXAM.app+'.done')) localStorage.setItem('engwc.'+to.app+'.done','1'); }catch(e){}
    ssSet(HOP,st.open); ssSet(VIEW,JSON.stringify({ex:ex,s:location.search}));
    /* 重新整理「同一個網址」：離線時拿到的就是現在這一版，不會撈到舊版留下的 ?exam= 快取 */
    if(history.state&&history.state.f03g){ window.__qbHop=true; window.addEventListener('popstate',function(){ location.reload(); },{once:true}); history.back(); }
    else location.reload();
  }
  window.backToSearch=function(){ st.open=null; persist(); go('search'); window.scrollTo(0,st.y||0); };
  window.openSearch=function(){ st.open=null; st.y=0; persist(); go('search'); };
  function inWrongBook(id){ var w=RV.db.wrong[id]; return S.wrong.includes(id) && !!w && !w.graduated; }
  function addToWrong(it){
    RV.sync();
    var id=it.q.id, rec=S.rec[id], w=RV.db.wrong[id];
    if(rec && typeof rec.w!=='number') rec.w=recWrongs(id,rec);   // 先把舊紀錄的累積答錯次數定下來，手動收藏不影響弱點統計
    if(!S.wrong.includes(id)) S.wrong.push(id);
    save();
    /* 手動加入不是又答錯一次：已在嚴格複習的不動；畢業／放生過的只重新排入，不加答錯次數與難度 */
    try{
      if(!w||!w.facets) RV.addWrong(id,'mcq',it.type,it.type);
      else if(w.graduated){ w.graduated=false; w.retired=false;
        Object.keys(w.facets).forEach(function(k){ var f=w.facets[k]; f.cleared=false; f.streak=0; f.due=0; f.sessionLock=null; }); }
      RV.save();
    }catch(e){}
  }
  window.renderQDetail=function(focus){
    build(); var it=byKey[st.open]; if(!it){ backToSearch(); return; }
    if(it.q&&it.ex!==EXAM.id){ backToSearch(); return; }   // 絕不在另一種考試的紀錄上作答
    var j=jump(st.q), ts=j?[]:terms(st.q), box=$('#v-qdetail');
    var head='<div style="display:flex;align-items:center"><button class="back" onclick="backToSearch()" style="flex:1;text-align:left">‹ 回搜尋結果</button>'+
      (it.q?'<button class="iconbtn'+(isFav(it.key)?' faved':'')+'" id="sfavBtn" title="收藏" aria-label="收藏" aria-pressed="'+isFav(it.key)+'">★</button>':'')+'</div>'+
      '<div class="sdtitle">'+esc(label(it))+' <span class="tag">'+esc(it.type)+'</span></div>';
    if(it.nc){
      box.innerHTML=head+'<div class="card"><div class="ncq">'+hl(it.nc.zh,ts)+'</div><details class="ncdet"><summary>看參考翻譯</summary><div class="ncref"><b>'+hl(it.nc.ref,ts)+'</b>'+(it.nc.note?'<div class="ncnote">💡 '+hl(it.nc.note,ts)+'</div>':'')+'</div></details></div><p class="scount">參考翻譯為輔助學習之示範，非官方標準答案。</p>';
      return;
    }
    if(it.essay){
      box.innerHTML=head+'<div class="card"><div class="ncprompt">'+hl(it.essay.prompt,ts)+'</div><details class="ncdet"><summary>看範文與寫作重點</summary><div class="ncsample">'+hl(it.essay.sample,ts).replace(/\n/g,'<br>')+'</div>'+
        ((it.essay.points||[]).length?'<div class="ncpoints"><b>✏️ 寫作／評分重點</b><ul>'+it.essay.points.map(function(p){return '<li>'+hl(p,ts)+'</li>';}).join('')+'</ul></div>':'')+'</details></div><p class="scount">範文為輔助學習之示範，非官方標準答案。</p>';
      return;
    }
    var q=it.q, p=passageOf(q), shown=view.sent||view.peek;
    var passage='';
    if(p){ var text=p.picOnly?'':hl(p.text||p.body||'',ts), pics=picsHTML(p.pics);
      passage='<div class="passage"><div class="pg">📄 '+hl(p.genre||'閱讀',ts)+'｜'+hl(p.topic||'',ts)+'</div>'+(p.picsTop?pics+text:text+pics)+'</div>'; }
    var stem=q.picOnly?'':(q.stem||''); 
    var stemHtml=(stem?'<div class="stem">'+hl(stem,ts)+'</div>':(it.type==='聽力'?'<div class="stem" style="color:var(--sub)">請聽音檔作答</div>':''))+picsHTML(q.pics);
    var audio=it.type!=='聽力'?'':(AUDIOYEARS.indexOf(q.year)>=0?audioHTML(q):'<div class="scount">這一題沒有音檔。</div>');
    var opts=rvOptKeys(q).map(function(k){
      var cls='opt'; if(shown){ if(k===q.answer)cls+=' correct'; else if(k===view.pick)cls+=' wrong'; } else if(k===view.pick) cls+=' sel';
      return '<button class="'+cls+'" data-k="'+k+'" '+(shown?'disabled':'')+' aria-pressed="'+(k===view.pick)+'"><span class="k">'+k+'</span><span class="v">'+hl(q.options[k],ts)+'</span></button>';
    }).join('');
    var fb='';
    if(shown){
      var ok=view.pick===q.answer;
      fb='<div class="fb '+(view.sent&&!ok?'no':'ok')+'">'+(view.sent?(ok?'✅ 答對了！':'❌ 正解是 '+q.answer+'．'+esc(q.options[q.answer]||'')):'正解 '+q.answer+'．'+esc(q.options[q.answer]||''))+'</div>'+
         (q.expl?'<div class="expl">💡 <b>解析</b>：'+hl(q.expl,ts)+'</div>':'')+
         '<button class="btn ghost" id="sagain" style="width:100%;margin-top:10px">'+(view.sent?'重新作答':'蓋住答案，自己作答')+'</button>';
    } else {
      fb=(view.pick!=null?'<button class="btn" id="ssend" style="width:100%;margin-top:12px">送出答案</button>':'')+
         '<button class="btn ghost" id="speek" style="width:100%;margin-top:10px">直接看答案與解析（不記作答）</button>';
    }
    var wrong=inWrongBook(q.id);
    var playing=box.querySelector('.audio[data-key="'+it.key+'"]');   // 播放中重畫時保留原本的播放器
    box.innerHTML=head+audio+passage+stemHtml+'<div class="opts">'+opts+'</div>'+fb+
      '<button class="btn ghost" id="swrong" style="width:100%;margin-top:10px" '+(wrong?'disabled':'')+'>'+(wrong?'✓ 已在錯題本':'＋ 加入錯題本')+'</button>';
    var au=box.querySelector('.audio'); if(au){ if(playing) au.replaceWith(playing); else au.dataset.key=it.key; }
    function send(){ view.sent=true; markAns(q,view.pick); renderQDetail('#sagain'); }
    box.querySelectorAll('.opt').forEach(function(o){ o.onclick=function(){ view.pick=o.dataset.k; if(S.settings.immediate!==false) send(); else renderQDetail('#ssend'); }; });
    var el=$('#ssend'); if(el) el.onclick=send;
    el=$('#speek'); if(el) el.onclick=function(){ view.peek=true; view.pick=null; renderQDetail('#sagain'); };
    el=$('#sagain'); if(el) el.onclick=function(){ view={pick:null,sent:false,peek:false}; renderQDetail('.opt'); };
    $('#swrong').onclick=function(){ addToWrong(it); renderQDetail('.back'); };
    var fav=$('#sfavBtn'); fav.onclick=function(){ toggleFav(it.key); fav.classList.toggle('faved',isFav(it.key)); fav.setAttribute('aria-pressed',isFav(it.key)); };
    if(typeof focus==='string'){ var t=box.querySelector(focus); if(t) t.focus({preventScroll:true}); }
  };

  /* 切換考試過來看題目：開回那一題（題目必須屬於現在這個考試） */
  var want=ss(HOP);
  if(want){ ssSet(HOP,null); build(); if(st.open===want&&byKey[want]&&byKey[want].ex===EXAM.id){ view={pick:null,sent:false,peek:false}; go('qdetail'); } }
})();
