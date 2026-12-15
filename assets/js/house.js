// The quiet line below the intro on the homepage, and in the footer elsewhere, with numbers from Carlo's house (netlify/functions/house.mjs).
// It starts with the sun. Each click shows the next line. No fresh numbers: no line.
(function () {
  var line = document.querySelector('.house-line');
  if (!line) return;
  var nl = document.documentElement.lang === 'nl';
  var texts = nl ? {
    night: ['🌙 De zon is onder, dus mijn zonnepanelen zijn vrij.'],
    none: ['☁️ Mijn zonnepanelen wachten op de zon.'],
    little: ['🌥️ Mijn zonnepanelen doen hun best: nu {sun} watt.'],
    some: ['⛅ Mijn zonnepanelen leveren nu {sun} watt.'],
    lots: ['☀️ Mijn zonnepanelen hebben het naar hun zin: nu {sun} watt.'],
    poor: ['📈 Gisteren {day} kWh van het dak. De wolken wonnen.', '📈 Gisteren {day} kWh van het dak. Het gaat om het gebaar.', '📈 Gisteren {day} kWh van het dak. Daar praten we verder niet over.'],
    fair: ['📈 Gisteren {day} kWh van het dak. Niet slecht, niet geweldig.', '📈 Gisteren {day} kWh van het dak. De panelen deden wat ze konden.'],
    good: ['📈 Gisteren {day} kWh van het dak. Een goede dag daarboven.', '📈 Gisteren {day} kWh van het dak. Iemand had zon besteld.'],
    great: ['📈 Gisteren {day} kWh van het dak. Nu scheppen ze op.', '📈 Gisteren {day} kWh van het dak. Die panelen hebben een vrije dag verdiend.'],
    free: ['🤑 Stroom kost hier nu minder dan niets. Echt.'],
    cheap: ['⚡ Stroom kost hier nu {price} cent per kWh. Goed moment voor de vaatwasser.'],
    normal: ['⚡ Stroom kost hier nu {price} cent per kWh.'],
    pricey: ['⚡ Stroom kost hier nu {price} cent per kWh. De vaatwasser kan wel wachten.'],
    batterySolar: ['🔋 Mijn thuisbatterij staat op {soc}% en laadt op zonlicht.'],
    batteryGrid: ['🔋 Mijn thuisbatterij staat op {soc}% en laadt bij uit het net, nu stroom goedkoop is.'],
    batteryOut: ['🔋 Mijn thuisbatterij staat op {soc}% en levert stroom aan het huis, zodat we geen dure stroom kopen.'],
    batteryFull: ['🔋 Mijn thuisbatterij is vol. Bewaard voor vanavond.'],
    batteryEmpty: ['🪫 Mijn thuisbatterij is zo goed als leeg ({soc}%). Hij wacht op goedkope stroom.'],
    batteryRest: ['🔋 Mijn thuisbatterij staat op {soc}% en neemt even pauze.'],
    payback: ['💶 Mijn thuisbatterij heeft al €{earned} terugverdiend. Nog €{toGo} te gaan. Geduld.', '💶 De thuisbatterij: €{earned} terugverdiend, €{toGo} te gaan. We komen er wel.'],
    gasLess: ['🔥 Nog steeds aardgas, maar minder: {m3} m³ in {month}. Een jaar eerder: {prev}.'],
    gasSame: ['🔥 Nog steeds aardgas: {m3} m³ in {month}, ongeveer evenveel als een jaar eerder. We werken eraan.'],
    gasMore: ['🔥 Nog steeds aardgas: {m3} m³ in {month}, tegen {prev} een jaar eerder. Dat moet beter.'],
    gasBefore: [' Voor de airco was het {old}.'],
    gasYearLess: ['🔥 Aardgas dit jaar tot en met {month}: {ytd} m³. Dezelfde maanden vorig jaar: {prev}. Het gaat de goede kant op.'],
    gasYearMore: ['🔥 Aardgas dit jaar tot en met {month}: {ytd} m³. Dezelfde maanden vorig jaar: {prev}. Daar ben ik niet trots op.'],
    heatAirco: ['🧠 Het is {outdoor}°C buiten. Warmte uit de airco kost nu zo’n {airco} cent per kWh, uit gas {gas} cent. Het huis kiest de airco.'],
    heatGas: ['🧠 Het is {outdoor}°C buiten. Warmte uit gas kost nu zo’n {gas} cent per kWh, uit de airco {airco} cent. Vandaag wint de cv-ketel.'],
    heatCold: ['🧠 Het is {outdoor}°C buiten, te koud voor de airco. De cv-ketel doet het werk.'],
    gridDirty: ['🌍 Het Nederlandse stroomnet draait nu voor {fossil}% op fossiel. De batterij springt bij waar het kan.'],
    gridMixed: ['🌍 Het Nederlandse stroomnet draait nu voor {fossil}% op fossiel.'],
    gridClean: ['🌍 Het Nederlandse stroomnet draait nu maar voor {fossil}% op fossiel. Goed moment om te laden.'],
    tomorrowPoor: ['🔮 Morgen verwachten mijn panelen {tomorrow} kWh. Winter, hè.'],
    tomorrowFair: ['🔮 Morgen verwachten mijn panelen {tomorrow} kWh.'],
    tomorrowGood: ['🔮 Morgen verwachten mijn panelen {tomorrow} kWh. Zonnebril klaarleggen.'],
    uptime: ['🖥️ Home Assistant draait hier al {days} dagen zonder herstart.']
  } : {
    night: ['🌙 The sun is down, so my solar panels have the night off.'],
    none: ['☁️ My solar panels are waiting for the sun.'],
    little: ['🌥️ My solar panels are doing their best: {sun} watts right now.'],
    some: ['⛅ My solar panels are making {sun} watts right now.'],
    lots: ['☀️ My solar panels are having a great time: {sun} watts right now.'],
    poor: ['📈 {day} kWh from the roof yesterday. The clouds won.', '📈 {day} kWh from the roof yesterday. It’s the thought that counts.', '📈 {day} kWh from the roof yesterday. We don’t talk about it.'],
    fair: ['📈 {day} kWh from the roof yesterday. Not bad, not great.', '📈 {day} kWh from the roof yesterday. The panels did what they could.'],
    good: ['📈 {day} kWh from the roof yesterday. A good day up there.', '📈 {day} kWh from the roof yesterday. Somebody ordered sunshine.'],
    great: ['📈 {day} kWh from the roof yesterday. Now they’re showing off.', '📈 {day} kWh from the roof yesterday. Those panels earned a day off.'],
    free: ['🤑 Power costs less than nothing here right now. Really.'],
    cheap: ['⚡ Power costs {price} cents per kWh here right now. Good time for the dishwasher.'],
    normal: ['⚡ Power costs {price} cents per kWh here right now.'],
    pricey: ['⚡ Power costs {price} cents per kWh here right now. The dishwasher can wait.'],
    batterySolar: ['🔋 My home battery is at {soc}% and charging on sunshine.'],
    batteryGrid: ['🔋 My home battery is at {soc}% and charging from the grid while power is cheap.'],
    batteryOut: ['🔋 My home battery is at {soc}% and powering the house, so we don’t buy expensive power.'],
    batteryFull: ['🔋 My home battery is full. Saving it for tonight.'],
    batteryEmpty: ['🪫 My home battery is almost empty ({soc}%). Waiting for cheap power.'],
    batteryRest: ['🔋 My home battery is at {soc}% and taking a break.'],
    payback: ['💶 My home battery has earned back €{earned} so far. €{toGo} to go. Patience.', '💶 The home battery: €{earned} earned back, €{toGo} to go. We’ll get there.'],
    gasLess: ['🔥 Still on gas, but less: {m3} m³ in {month}. A year earlier: {prev}.'],
    gasSame: ['🔥 Still on gas: {m3} m³ in {month}, about the same as a year earlier. Working on it.'],
    gasMore: ['🔥 Still on gas: {m3} m³ in {month}, against {prev} a year earlier. Must do better.'],
    gasBefore: [' Before the airco it was {old}.'],
    gasYearLess: ['🔥 Gas this year up to {month}: {ytd} m³. Same months last year: {prev}. Going the right way.'],
    gasYearMore: ['🔥 Gas this year up to {month}: {ytd} m³. Same months last year: {prev}. Not proud of that one.'],
    heatAirco: ['🧠 It’s {outdoor}°C outside. Heat from the airco costs about {airco} cents per kWh right now, from gas {gas} cents. The house picks the airco.'],
    heatGas: ['🧠 It’s {outdoor}°C outside. Heat from gas costs about {gas} cents per kWh right now, from the airco {airco} cents. The boiler wins today.'],
    heatCold: ['🧠 It’s {outdoor}°C outside, too cold for the airco. The boiler does the work.'],
    gridDirty: ['🌍 The Dutch grid runs on {fossil}% fossil fuel right now. The battery helps out where it can.'],
    gridMixed: ['🌍 The Dutch grid runs on {fossil}% fossil fuel right now.'],
    gridClean: ['🌍 The Dutch grid runs on only {fossil}% fossil fuel right now. Good time to charge.'],
    tomorrowPoor: ['🔮 Tomorrow my panels expect {tomorrow} kWh. Winter, you know.'],
    tomorrowFair: ['🔮 Tomorrow my panels expect {tomorrow} kWh.'],
    tomorrowGood: ['🔮 Tomorrow my panels expect {tomorrow} kWh. Sunglasses ready.'],
    uptime: ['🖥️ Home Assistant has been running here for {days} days without a restart.']
  };
  var MINUTE = 60000, shown = 0, lines = [];
  var locale = nl ? 'nl-NL' : 'en-GB';

  function monthName(month) {
    return new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 15).toLocaleString(locale, { month: 'long' });
  }

  function linesFor(data) {
    var age = Date.now() - data.updated, out = [];
    var number = function (n) { return typeof n === 'number' ? n.toLocaleString(locale) : ''; };
    var pick = function (kind) { var list = texts[kind]; return list[Math.floor(Date.now() / (1440 * MINUTE)) % list.length]; };
    var fill = function (text, values) {
      return text.replace(/\{(\w+)\}/g, function (all, key) { return key in values ? (typeof values[key] === 'number' ? number(values[key]) : values[key]) : all; });
    };
    var add = function (kind, values) { out.push(fill(pick(kind), values || {})); };
    if (!data.updated || age > 1440 * MINUTE) return out;
    var fresh = age < 45 * MINUTE;

    if (fresh) add(data.night ? 'night' : data.sun === 0 ? 'none' : data.sun < 300 ? 'little' : data.sun < 2000 ? 'some' : 'lots', { sun: data.sun });
    if (typeof data.yesterday === 'number') add(data.yesterday < 2 ? 'poor' : data.yesterday < 8 ? 'fair' : data.yesterday < 20 ? 'good' : 'great', { day: data.yesterday });
    if (fresh) out.push(fill(pick(data.price < 0 ? 'free' : data.price < 22 ? 'cheap' : data.price < 38 ? 'normal' : 'pricey'), { price: String(data.price) }));

    var b = data.battery;
    if (b) add(b.state === 'charging' ? (b.source === 'grid' ? 'batteryGrid' : 'batterySolar') : b.state === 'discharging' ? 'batteryOut' : b.soc >= 90 ? 'batteryFull' : b.soc <= 10 ? 'batteryEmpty' : 'batteryRest', b);
    if (data.payback) add('payback', data.payback);

    var g = data.gas;
    if (g && typeof g.yearBefore === 'number') {
      var change = (g.m3 - g.yearBefore) / g.yearBefore;
      var text = fill(pick(change < -0.05 ? 'gasLess' : change > 0.05 ? 'gasMore' : 'gasSame'), { m3: g.m3, prev: g.yearBefore, month: monthName(g.month) });
      if (typeof g.twoYearsBefore === 'number' && g.twoYearsBefore > g.yearBefore && g.twoYearsBefore > g.m3) text += fill(pick('gasBefore'), { old: g.twoYearsBefore });
      out.push(text);
    }
    if (g && typeof g.ytd === 'number' && typeof g.ytdPrev === 'number' && g.ytdPrev > 0) add(g.ytd < g.ytdPrev ? 'gasYearLess' : 'gasYearMore', { ytd: g.ytd, prev: g.ytdPrev, month: monthName(g.month) });

    var h = data.heat;
    if (fresh && h) add(h.airco === null ? 'heatCold' : h.airco <= h.gas ? 'heatAirco' : 'heatGas', h);
    if (fresh && typeof data.fossil === 'number') add(data.fossil >= 50 ? 'gridDirty' : data.fossil <= 25 ? 'gridClean' : 'gridMixed', { fossil: data.fossil });
    if (typeof data.tomorrow === 'number') add(data.tomorrow < 3 ? 'tomorrowPoor' : data.tomorrow < 15 ? 'tomorrowFair' : 'tomorrowGood', { tomorrow: data.tomorrow });
    if (data.upSince) {
      var days = Math.floor((Date.now() - Date.parse(data.upSince)) / (1440 * MINUTE));
      if (days >= 7) add('uptime', { days: days });
    }
    return out;
  }
  function show() {
    line.hidden = !lines.length;
    if (lines.length) line.textContent = lines[shown % lines.length];
  }
  function load() {
    if (document.visibilityState !== 'visible') return;
    fetch('/api/house').then(function (r) { return r.ok ? r.json() : {}; }).then(function (data) { lines = linesFor(data); show(); }).catch(function () {});
  }
  line.addEventListener('click', function () { shown++; show(); });
  load();
  setInterval(load, 5 * MINUTE);
  document.addEventListener('visibilitychange', load);
})();
