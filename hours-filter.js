// All calculations use the Taiwan calendar date and wall-clock time selected by the visitor.
const HoursFilter = (() => {
  const weekdays = '日一二三四五六';
  const allDays = [0, 1, 2, 3, 4, 5, 6];
  const dayList = '週[日一二三四五六](?:(?:、|至)週?[日一二三四五六])*';
  const dayPattern = new RegExp(dayList + '|每日|平日|週末|假日', 'g');
  const range = /(\d{1,2}):(\d{2})\s*[-–—~～至]\s*(次日|翌日)?\s*(\d{1,2}):(\d{2})/g;

  function days(label) {
    if (label === '平日') return [1, 2, 3, 4, 5];
    if (label === '週末' || label === '假日') return [0, 6];
    if (label === '每日') return allDays;
    const result = [];
    for (const part of label.replace(/週/g, '').split('、')) {
      const [a, b = a] = part.split('至').map(c => weekdays.indexOf(c));
      for (let i = a; ; i = (i + 1) % 7) {
        result.push(i);
        if (i === b) break;
      }
    }
    return result;
  }

  function compile(original) {
    const futurePause = original.match(/。[^。]*預計 (\d{4})\/(\d+)\/(\d+) 暫停營業/);
    if (futurePause) {
      const regular = compile(original.slice(0, futurePause.index));
      const cutoff = Date.UTC(+futurePause[1], +futurePause[2]-1, +futurePause[3]);
      return point => point.stamp < cutoff && regular(point);
    }
    const notice = original.match(/(\d{4})\/(\d+)\/(\d+)–(\d+)\/(\d+) 公告：(.*)，其他日期依店家公告/);
    if (notice) {
      const base = compile(original.slice(0, notice.index));
      const temporary = compile(notice[6]);
      const start = Date.UTC(+notice[1], +notice[2]-1, +notice[3]);
      const end = Date.UTC(+notice[1], +notice[4]-1, +notice[5]);
      return point => base(point) && (point.stamp < start || point.stamp > end || temporary(point));
    }
    if (/另有媒體標示歇業.*待確認/.test(original)) return () => true;
    if (/已歇業|標示歇業|結束營[業運]|已停止營業|暫停營[業運]|已搬遷|^線上訂購$/.test(original)) return () => false;
    const dated = original.match(/(\d{4})\s*年\s*(\d+)\s*月\s*(\d+)\s*[至–]\s*(\d+)\s*日逐日標示休息/);
    if (dated) return point => !(point.year === +dated[1] && point.month === +dated[2] && point.date >= +dated[3] && point.date <= +dated[4]);
    const text = original.replace(/星期|禮拜|周/g, '週').replace(/週天/g, '週日').replace(/週六日/g, '週六、日').replace(/\s*(至|、)\s*(?=週?[日一二三四五六])/g, '$1');
    const slots = allDays.map(() => []);
    const closed = new Set(), unknown = new Set();
    let explicit = false, complete = true;
    // Monthly exceptions are conditional; never promote them to weekly closures.
    const monthly = text.match(/每月(最後一個|第([一二三四五、]+)週的)週([日一二三四五六])休/);
    const season = text.match(/(\d{4}) 年.*冰季為 (\d+)–(\d+) 月/);
    const onlyDay = text.match(/僅週([日一二三四五六])出攤/);
    const normal = text.replace(monthly?.[0] || '每月規則', '')
      .replace(/(?:及|和)(?:國定|例)?假日(?:前夕|前一天)?/g, '')
      .replace(/休假日依公告/g, '休息日另行公告');
    const closes = new RegExp('(' + dayList + ')(?:及不定期)?(?:固定)?(?:公休|店休|休館|休息|休)', 'g');
    for (const m of normal.matchAll(closes)) days(m[1]).forEach(d => closed.add(d));
    const groups = normal.replace(closes, ' ').replace(/[（(][^（）()]*[）)]/g, s => /\d:\d|週/.test(s) ? s : ' ');
    const markers = [...groups.matchAll(dayPattern)];
    const sections = [[allDays, groups.slice(0, markers[0]?.index ?? groups.length)]];
    markers.forEach((m, i) => sections.push([days(m[0]), groups.slice(m.index + m[0].length, markers[i + 1]?.index)]));
    for (const [wd, part] of sections) {
      const spans = [...part.matchAll(range)];
      const intervals = spans.map(m => {
        const start = +m[1] * 60 + +m[2], end = +m[4] * 60 + +m[5];
        return [start, end + (m[3] || end < start ? 1440 : 0)];
      });
      if (/24\s*小時/.test(part)) intervals.push([0, 1440]);
      if (intervals.length) {
        explicit = true;
        wd.forEach(d => slots[d].push(...intervals));
      }
      const rest = part.replace(range, '');
      for (const start of rest.matchAll(/(\d{1,2}):(\d{2})\s*(?:起(?!停止)|開賣)/g)) {
        explicit = true;
        wd.forEach(d => slots[d].push([+start[1] * 60 + +start[2], 1440]));
      }
      if (/依公告|請先|請向|待確認|不一致|晚餐及店休日請電詢|晚餐至\s*\d|地圖另列至/.test(rest)) wd.forEach(d => unknown.add(d));
      if (/僅供晚餐|僅供午餐|另有場次|另行加開/.test(rest) && !intervals.length) complete = false;
    }
    const partial = /最後點餐|最後入場|最後入店|最後點菜|訂購窗口|售完收攤|已常有品項售完/.test(normal) && ![...normal.matchAll(range)].length;
    return ({day, minute, year, month, date}) => {
      if (monthly && weekdays[day] === monthly[3]) {
        const last = date + 7 > new Date(Date.UTC(year, month, 0)).getUTCDate();
        if (monthly[1] === '最後一個' ? last : monthly[2].includes('一二三四五'[Math.floor((date-1)/7)])) return false;
      }
      if (season && year === +season[1] && (month < +season[2] || month > +season[3])) return false;
      if (onlyDay && weekdays[day] !== onlyDay[1]) return false;
      const prev = (day + 6) % 7;
      if (!closed.has(prev) && slots[prev].some(([a,b]) => a <= minute + 1440 && minute + 1440 < b)) return true;
      if (closed.has(day)) return false;
      if (!explicit || partial || unknown.has(day) || !complete) return true;
      return slots[day].some(([a,b]) => a <= minute && minute < b);
    };
  }

  const compiled = new Map();
  let point = null, matches = new WeakMap();
  function matchesHours(hours) {
    if (!point || !hours) return true;
    if (!compiled.has(hours.text)) compiled.set(hours.text, compile(hours.text || ''));
    return compiled.get(hours.text)(point);
  }
  function includes(store) {
    if (!point) return true;
    if (matches.has(store)) return matches.get(store);
    const keep = !store.closed && (!store.hours?.length || store.hours.some(matchesHours));
    matches.set(store, keep);
    return keep;
  }

  function bind(render) {
    const input = document.getElementById('openAt'), clear = document.getElementById('clearTime');
    function update() {
      const m = input.value.match(/^(\d+)-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
      point = m ? {year:+m[1], month:+m[2], date:+m[3], stamp:Date.UTC(+m[1], +m[2]-1, +m[3]), day:new Date(input.value + 'Z').getUTCDay(), minute:+m[4]*60 + +m[5]} : null;
      clear.hidden = !point;
      matches = new WeakMap();
      render();
    }
    input.addEventListener('input', update);
    clear.onclick = () => { input.value = ''; update(); input.focus(); };
  }
  return {includes, bind, matchesHours};
})();
