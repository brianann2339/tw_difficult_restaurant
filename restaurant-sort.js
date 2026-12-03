const RestaurantSort = (() => {
  const names = new Intl.Collator('zh-Hant-TW', {numeric:true});
  let select, distanceOption, awardNote;

  function mode() { return select?.value || 'default'; }

  function selectDistance() {
    select.value = 'distance';
  }

  function sync() {
    if (!select) return;
    const located = DistanceFilter.hasPosition();
    if (!located && mode() === 'distance') select.value = 'default';
    distanceOption.disabled = !located;
    distanceOption.textContent = located ? '距離由近到遠' : '距離由近到遠（請先定位）';
    awardNote.hidden = mode() !== 'awards';
  }

  function bind(render) {
    const root = document.getElementById('sortControl');
    root.innerHTML = `<label for="restaurantSort">排序</label>
      <select id="restaurantSort">
        <option value="default">預設排序</option>
        <option value="distance" disabled>距離由近到遠（請先定位）</option>
        <option value="name">店名順序</option>
        <option value="awards">500 系列入選次數（多到少）</option>
      </select>
      <small hidden>500 盤、500 碗、500 甜，每個榜單每屆各計一次。</small>`;
    select = root.querySelector('select');
    distanceOption = select.querySelector('[value="distance"]');
    awardNote = root.querySelector('small');
    select.onchange = render;
    sync();
  }

  function appearances(store) {
    return new Set(store.p500).size + new Set(store.b500).size + new Set(store.s500).size;
  }

  function sortByNumber(list, score) {
    const values = new Map(list.map(store => [store, score(store)]));
    return list.sort((a,b) => {
      const left = values.get(a), right = values.get(b);
      return left === right ? 0 : left - right;
    });
  }

  function apply(list, scope) {
    switch (mode()) {
      case 'name':
        return list.sort((a,b) => names.compare(a.name,b.name));
      case 'awards':
        return sortByNumber(list, store => -appearances(store));
      case 'distance':
        return sortByNumber(list, store => {
          const area = typeof scope === 'function' ? scope(store) : scope;
          return DistanceFilter.nearestKm(store,area) ?? Infinity;
        });
      default:
        return list;
    }
  }

  return {bind, sync, mode, apply, selectDistance};
})();
