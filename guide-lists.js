const GuideLists = (() => {
  const labels = {asia50:'亞洲 50 最佳餐廳', world50:'世界 50 最佳餐廳', pearl:'黑珍珠餐廳指南'};
  let guide, year, tier;

  function escape(value) {
    return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function link(url, label) {
    return '<a href="'+escape(url)+'" target="_blank" rel="noopener">'+escape(label)+'</a>';
  }

  function rankText(kind, rank) {
    if (rank == null) return '入選';
    if (kind === 'pearl') return rank+' 鑽';
    return '第 '+rank+' 名'+(rank>50?'（延伸榜）':'（正式榜）');
  }

  function matches(entry) {
    return (!guide.value || guide.value===entry.guide) && (!year.value || Number(year.value)===entry.year) &&
      (!tier.value || (tier.value==='extended')===(entry.rank>50));
  }

  function includes(store) {
    if (!guide.value && !year.value) return true;
    return GUIDE_DATA.stores[store.id]?.records.some(matches) || false;
  }

  function bind(render, archive=false) {
    const root=document.getElementById('guideFilter');
    root.innerHTML='<label for="guideChoice">國際榜單</label><select id="guideChoice"></select>'+
      '<label for="guideYear">年度</label><select id="guideYear"></select>'+
      '<select id="guideTier" aria-label="正式榜或延伸榜" hidden><option value="">全部名次</option><option value="top">正式榜（1–50）</option><option value="extended">官方延伸榜（51 名起）</option></select>'+
      (archive?'':'<a href="guides.html">查看歷屆名單</a>');
    guide=root.querySelector('#guideChoice');
    year=root.querySelector('#guideYear');
    tier=root.querySelector('#guideTier');
    guide.add(new Option('全部榜單',''));
    for (const [key,name] of Object.entries(labels)) guide.add(new Option(name,key));
    function updateYears() {
      tier.hidden=!['asia50','world50'].includes(guide.value);
      if (tier.hidden) tier.value='';
      const previous=year.value;
      const guides=guide.value?[guide.value]:Object.keys(labels);
      const years=new Set(guides.flatMap(k=>GUIDE_DATA.coverage[k].editions.map(e=>e.year)));
      year.replaceChildren(new Option('全部年度',''));
      for (const y of [...years].sort((a,b)=>b-a)) year.add(new Option(String(y),String(y)));
      if (years.has(Number(previous))) year.value=previous;
      year.disabled=!years.size;
    }
    const params=new URLSearchParams(archive?location.search:'');
    if (Object.hasOwn(labels,params.get('guide'))) guide.value=params.get('guide');
    updateYears();
    if ([...year.options].some(o=>o.value===params.get('year'))) year.value=params.get('year');
    if (!tier.hidden && ['top','extended'].includes(params.get('tier'))) tier.value=params.get('tier');
    function updateLink() {
      const href=archive?new URL(location.href):new URL('guides.html',location.href);
      for (const [key,value] of [['guide',guide.value],['year',year.value],['tier',tier.value]]) {
        if (value) href.searchParams.set(key,value);
        else href.searchParams.delete(key);
      }
      if (archive) {
        window.history.replaceState(null,'',href);
      } else {
        root.querySelector('a').href=href;
      }
    }
    function change() { updateLink();render(); }
    updateLink();
    guide.onchange=()=>{updateYears();change()};
    year.onchange=change;
    tier.onchange=change;
  }

  function history(store) {
    const entries=GUIDE_DATA.stores[store.id]?.records;
    if (!entries) return '';
    const keys=Object.keys(labels).filter(k=>entries.some(e=>e.guide===k));
    const items=keys.map(k=>{
      const links=entries.filter(e=>e.guide===k).map(e=>link(e.source,e.year+' 年 '+rankText(k,e.rank))+(e.note?'（'+escape(e.note)+'）':''));
      return '<div><strong>'+labels[k]+'</strong> '+links.join('、')+'</div>';
    });
    return '<details class="srcs guide-history"><summary>'+keys.map(k=>labels[k]).join('、')+' · 歷屆紀錄</summary>'+items.join('')+'</details>';
  }

  function coverageText() {
    const key=guide.value;
    if (!key) return '';
    const c=GUIDE_DATA.coverage[key];
    const e=c.editions.find(x=>x.year===Number(year.value));
    const note=e?.note || c.note || '';
    const sources=e?.sources || c.sources || [];
    return [escape(note),...sources.map(s=>link(s.url,s.label))].filter(Boolean).join(' · ');
  }

  return {bind,includes,matches,history,coverageText,labels,rankText,escape,link};
})();
