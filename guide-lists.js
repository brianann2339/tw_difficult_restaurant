const GuideLists = (() => {
  const labels = {asia50:'亞洲 50 最佳餐廳', world50:'世界 50 最佳餐廳', pearl:'黑珍珠餐廳指南', tatler:'Tatler Best 20（台灣）', bnf:'臺北國際牛肉麵節'};
  const tiers={top:'正式榜（1–50）',extended:'官方延伸榜（51 名起）'};
  const recordedGuides=new Set(Object.values(GUIDE_DATA.stores).flatMap(store=>store.records.map(entry=>entry.guide)));
  const guideOptions=Object.entries(labels).filter(([key])=>recordedGuides.has(key));
  const years={};
  for (const [key] of guideOptions) {
    years[key]=GUIDE_DATA.coverage[key].editions.map(e=>String(e.year)).sort((a,b)=>b-a);
  }
  years['']=[...new Set(Object.values(years).flat())].sort((a,b)=>b-a);
  let selection={guide:'',year:'',tier:''};

  function escape(value) {
    return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function link(url, label) {
    return '<a href="'+escape(url)+'" target="_blank" rel="noopener">'+escape(label)+'</a>';
  }

  function rankText(kind, rank, place) {
    if (kind === 'bnf') return place || '得獎';
    if (rank == null) return '入選';
    if (kind === 'pearl') return rank+' 鑽';
    return '第 '+rank+' 名'+(rank>50?'（延伸榜）':'（正式榜）');
  }

  function hasTiers(guide) {
    return guide==='asia50' || guide==='world50';
  }

  function nextSelection(field,value) {
    const next={...selection,[field]:value};
    if (!years[next.guide].includes(next.year)) next.year='';
    if (!hasTiers(next.guide)) next.tier='';
    return next;
  }

  function matches(entry,filter=selection) {
    return (!filter.guide || filter.guide===entry.guide) && (!filter.year || Number(filter.year)===entry.year) &&
      (!filter.tier || (entry.rank!=null && (filter.tier==='extended')===(entry.rank>50)));
  }

  function includes(store) {
    if (!selection.guide && !selection.year) return true;
    return GUIDE_DATA.stores[store.id]?.records.some(entry=>matches(entry)) || false;
  }

  function updateCounts(stores) {
    const records=stores.map(store=>GUIDE_DATA.stores[store.id]?.records).filter(Boolean);
    for (const button of document.querySelectorAll('#guideFilter button')) {
      const filter=nextSelection(button.parentElement.dataset.field,button.dataset.value);
      const count=filter.guide || filter.year ? records.filter(entries=>entries.some(entry=>matches(entry,filter))).length : stores.length;
      button.querySelector('i').textContent=count;
    }
  }

  function buttons(options) {
    return options.map(([value,label])=>'<button type="button" class="chip" data-value="'+value+'">'+escape(label)+' <i></i></button>').join('');
  }

  function bind(render, archive=false) {
    const root=document.getElementById('guideFilter');
    root.innerHTML='<div class="guide-line"><div id="guideChoice" class="guide-row" role="group" aria-label="榜單與競賽" data-field="guide"></div>'+
      (archive?'<a class="guide-archive guide-clear-year" hidden></a>':'<a class="guide-archive" href="guides.html">歷屆名單</a>')+'</div>'+
      '<div id="guideTier" class="guide-row" role="group" aria-label="榜單名次" data-field="tier" hidden></div>';
    const tierRow=root.querySelector('#guideTier');
    root.querySelector('#guideChoice').innerHTML=buttons([['','全部榜單'],...guideOptions]);
    tierRow.innerHTML=buttons([['','全部名次'],...Object.entries(tiers)]);
    const params=new URLSearchParams(archive?location.search:'');
    const guide=params.get('guide');
    if (!guide || Object.hasOwn(years,guide)) {
      selection.guide=guide || '';
      if (years[selection.guide].includes(params.get('year'))) selection.year=params.get('year');
      if (hasTiers(selection.guide) && Object.hasOwn(tiers,params.get('tier'))) selection.tier=params.get('tier');
    }
    function sync() {
      tierRow.hidden=!hasTiers(selection.guide);
      for (const button of root.querySelectorAll('button')) {
        const active=button.dataset.value===selection[button.parentElement.dataset.field];
        button.classList.toggle('on',active);
        button.setAttribute('aria-pressed',String(active));
      }
      const href=archive?new URL(location.href):new URL('guides.html',location.href);
      for (const [key,value] of Object.entries(selection)) {
        if (value) href.searchParams.set(key,value);
        else href.searchParams.delete(key);
      }
      const anchor=root.querySelector('a');
      if (archive) {
        window.history.replaceState(null,'',href);
        anchor.hidden=!selection.year;
        if (selection.year) {
          href.searchParams.delete('year');
          anchor.href=href;
          anchor.textContent='清除 '+selection.year+' 年篩選';
        }
      } else anchor.href=href;
    }
    sync();
    root.addEventListener('click',event=>{
      const button=event.target.closest('button[data-value]');
      if (!button) return;
      const field=button.parentElement.dataset.field;
      if (selection[field]===button.dataset.value) return;
      selection=nextSelection(field,button.dataset.value);
      sync();
      render();
    });
  }

  function yearRanges(years) {
    const ranges=[];
    for (const year of [...years].sort((a,b)=>a-b)) {
      const last=ranges[ranges.length-1];
      if (last && year===last[1]+1) last[1]=year;
      else ranges.push([year,year]);
    }
    return ranges.map(([start,end])=>start===end?String(start):start+'–'+String(end).slice(2)).join('、');
  }

  function badges(store) {
    const entries=GUIDE_DATA.stores[store.id]?.records;
    if (!entries) return '';
    const names={asia50:'🌏 亞洲 50',world50:'🌐 世界 50',pearl:'💎 黑珍珠',tatler:'🎩 Tatler Best 20',bnf:'🍜 牛肉麵節'};
    const result=[];
    for (const [guide,name] of Object.entries(names)) {
      const yearsByTier=new Map();
      for (const entry of entries.filter(e=>e.guide===guide)) {
        const tier=guide==='pearl' || entry.rank==null?'':entry.rank<=50?' 正式榜':' 延伸榜';
        if (!yearsByTier.has(tier)) yearsByTier.set(tier,new Set());
        yearsByTier.get(tier).add(entry.year);
      }
      for (const tier of [' 正式榜',' 延伸榜','']) {
        const years=yearsByTier.get(tier);
        if (years) result.push('<span class="b guide-badge guide-'+guide+'">'+name+tier+'·'+years.size+'屆（'+yearRanges(years)+'）</span>');
      }
    }
    return result.join('');
  }

  function history(store) {
    const entries=GUIDE_DATA.stores[store.id]?.records;
    if (!entries) return '';
    const keys=Object.keys(labels).filter(k=>entries.some(e=>e.guide===k));
    const items=keys.map(k=>{
      const links=entries.filter(e=>e.guide===k).map(e=>link(e.source,e.year+' 年 '+rankText(k,e.rank,e.place))+(e.note?'（'+escape(e.note)+'）':''));
      return '<div><strong>'+labels[k]+'</strong> '+links.join('、')+'</div>';
    });
    return '<details class="srcs guide-history"><summary>歷屆紀錄與來源</summary>'+items.join('')+'</details>';
  }

  function coverageText() {
    const key=selection.guide;
    if (!key) return '';
    const c=GUIDE_DATA.coverage[key];
    const e=c.editions.find(x=>x.year===Number(selection.year));
    const note=e?.note || c.note || '';
    const sources=e?.sources || c.sources || [];
    return [escape(note),...sources.map(s=>link(s.url,s.label))].filter(Boolean).join(' · ');
  }

  return {bind,updateCounts,includes,matches,yearRanges,badges,history,coverageText,labels,rankText,escape,link};
})();
