const DistanceFilter = (() => {
  let position = null, range = 'all', locations = null;
  let cache = new WeakMap();

  function distanceKm(lat, lng) {
    const rad = Math.PI / 180;
    const a = Math.sin((lat - position.latitude) * rad / 2) ** 2
      + Math.cos(position.latitude * rad) * Math.cos(lat * rad)
      * Math.sin((lng - position.longitude) * rad / 2) ** 2;
    return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  }

  function pointsFor(store) {
    if (!cache.has(store)) {
      const points = (locations[store.id] || []).map(([lat, lng, index = 0, area, city = store.city]) =>
        ({km:distanceKm(lat, lng), hours:store.hours?.[index], area, city}));
      points.sort((a,b) => a.km - b.km);
      cache.set(store, points);
    }
    return cache.get(store);
  }

  function nearest(store, scope) {
    const points = pointsFor(store);
    if (typeof scope === 'string') return points.find(p => p.city === scope && HoursFilter.matchesHours(p.hours));
    const scoped = scope && points.some(p => p.area);
    return points.find(p => HoursFilter.matchesHours(p.hours) &&
      (!scoped || (Array.isArray(scope) ? scope.includes(p.area) : scope.has(p.area))));
  }

  function active() { return !!position && range !== 'all'; }

  function hasPosition() { return !!position; }

  function nearestKm(store, scope) {
    if (!position) return null;
    return nearest(store, scope === '全部' ? undefined : scope)?.km ?? null;
  }

  function inRange(km) {
    return km <= Number(range);
  }

  function includes(store, scope) {
    if (!active()) return true;
    const closest = nearest(store, scope);
    return !!closest && inRange(closest.km);
  }

  function inCity(store, city) {
    if (!active()) return city === '全部' || store.city === city;
    return includes(store, city === '全部' ? undefined : city);
  }

  function cityNames(stores) {
    const names = new Set(stores.map(s => s.city).filter(Boolean));
    if (active()) for (const s of stores) for (const p of pointsFor(s)) if (p.city) names.add(p.city);
    return names;
  }

  function cityLabel(store, city, byDistance = false) {
    if (!position || (!active() && !byDistance)) return store.city;
    return nearest(store, city === '全部' ? undefined : city)?.city || store.city;
  }

  function areas(store) {
    if (!active()) return null;
    const points = pointsFor(store);
    if (!points.some(p => p.area)) return null;
    const nearestByArea = new Map();
    for (const p of points) {
      if (p.area && !nearestByArea.has(p.area) && HoursFilter.matchesHours(p.hours)) nearestByArea.set(p.area, p.km);
    }
    return Array.from(nearestByArea).filter(([,km]) => inRange(km)).map(([area]) => area);
  }

  function formatDistance(km) {
    if (km < 1) return Math.round(km * 1000) + ' 公尺';
    return Number(km.toFixed(km < 10 ? 2 : 1)) + ' km';
  }

  function label(store, scope) {
    if (!position) return '';
    const closest = nearest(store, scope === '全部' ? undefined : scope);
    if (!closest) return '距離待確認';
    const branch = closest.hours?.branch;
    return '距離約 ' + formatDistance(closest.km) + (branch ? ' · ' + branch : '');
  }

  function bind(render, onLocated) {
    const root = document.getElementById('distanceFilter');
    root.innerHTML = `<label for="distanceRange">距離</label>
      <button type="button" id="locateDistance">精準定位</button>
      <select id="distanceRange" aria-describedby="distanceStatus" disabled>
        <option value="all">不限距離</option><option value="1">1 km 以內</option>
        <option value="3">3 km 以內</option><option value="5">5 km 以內</option>
        <option value="10">10 km 以內</option>
      </select>
      <button type="button" id="clearDistance" hidden>清除定位</button>
      <small id="distanceStatus" role="status" aria-live="polite"></small>`;
    const locate = root.querySelector('#locateDistance'), select = root.querySelector('select');
    const clear = root.querySelector('#clearDistance'), status = root.querySelector('small');
    let request = 0;
    function showState() {
      locate.disabled = false;
      locate.textContent = position ? '重新定位' : '精準定位';
      select.disabled = !position;
      select.value = range;
      clear.hidden = !position;
    }
    function showAccuracy() {
      const accuracy = Number.isFinite(position.accuracy) ? ' · 定位精度約 ' + formatDistance(position.accuracy / 1000) : '';
      status.textContent = '直線距離' + accuracy + (active() ? ' · 僅列有座標的門市' : '');
    }
    function fail(id, message) {
      if (id !== request) return;
      showState();
      status.textContent = message + (position ? '目前沿用上次定位。' : '');
    }
    locate.onclick = () => {
      const id = ++request;
      if (!navigator.geolocation || !window.isSecureContext) {
        fail(id, '此瀏覽器無法取得定位，請以支援定位的瀏覽器開啟 HTTPS 網站。');
        return;
      }
      locate.disabled = true;
      clear.hidden = false;
      select.disabled = true;
      status.textContent = '正在取得裝置位置…';
      navigator.geolocation.getCurrentPosition(async ({coords}) => {
        if (id !== request) return;
        if (!Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) {
          fail(id, '未取得有效位置，請重試。');
          return;
        }
        if (!locations) {
          status.textContent = '正在載入餐廳座標…';
          try {
            const response = await fetch('restaurant-locations.json', {cache:'no-cache', signal:globalThis.AbortSignal?.timeout?.(15000)});
            if (!response.ok) throw new Error();
            const data = await response.json();
            if (id !== request) return;
            locations = data;
          } catch {
            fail(id, '餐廳座標載入失敗，請重試。');
            return;
          }
        }
        if (!position) range = '3';
        position = coords;
        cache = new WeakMap();
        showState();
        showAccuracy();
        onLocated?.();
        render();
      }, error => {
        const message = error.code === 1 ? '未取得定位權限。可於瀏覽器設定允許位置後重試。'
          : error.code === 3 ? '定位逾時，請重試。' : '目前無法取得位置，請確認裝置定位已開啟後重試。';
        fail(id, message);
      }, {enableHighAccuracy:true, timeout:15000, maximumAge:0});
    };
    select.onchange = () => {
      range = select.value;
      showAccuracy();
      render();
    };
    clear.onclick = () => {
      request++;
      position = null;
      range = 'all';
      cache = new WeakMap();
      showState();
      status.textContent = '已清除定位。';
      locate.focus();
      render();
    };
  }
  return {bind, active, hasPosition, nearestKm, includes, label, areas, inCity, cityNames, cityLabel};
})();
