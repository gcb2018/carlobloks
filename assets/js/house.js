// The quiet line below the intro on the homepage, and in the footer elsewhere, with numbers from Carlo's house (netlify/functions/house.mjs).
// It starts with the sun. A click shows yesterday, then the power price. No fresh numbers: no line.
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
    poor: ['Gisteren {day} kWh van het dak. De wolken wonnen.', 'Gisteren {day} kWh van het dak. Het gaat om het gebaar.', 'Gisteren {day} kWh van het dak. Daar praten we verder niet over.'],
    fair: ['Gisteren {day} kWh van het dak. Niet slecht, niet geweldig.', 'Gisteren {day} kWh van het dak. De panelen deden wat ze konden.'],
    good: ['Gisteren {day} kWh van het dak. Een goede dag daarboven.', 'Gisteren {day} kWh van het dak. Iemand had zon besteld.'],
    great: ['Gisteren {day} kWh van het dak. Nu scheppen ze op.', 'Gisteren {day} kWh van het dak. Die panelen hebben een vrije dag verdiend.'],
    free: ['Stroom kost hier nu minder dan niets. Echt.'],
    cheap: ['Stroom kost hier nu {price} cent per kWh. Goed moment voor de vaatwasser.'],
    normal: ['Stroom kost hier nu {price} cent per kWh.'],
    pricey: ['Stroom kost hier nu {price} cent per kWh. De vaatwasser kan wel wachten.']
  } : {
    night: ['🌙 The sun is down, so my solar panels have the night off.'],
    none: ['☁️ My solar panels are waiting for the sun.'],
    little: ['🌥️ My solar panels are doing their best: {sun} watts right now.'],
    some: ['⛅ My solar panels are making {sun} watts right now.'],
    lots: ['☀️ My solar panels are having a great time: {sun} watts right now.'],
    poor: ['{day} kWh from the roof yesterday. The clouds won.', '{day} kWh from the roof yesterday. It’s the thought that counts.', '{day} kWh from the roof yesterday. We don’t talk about it.'],
    fair: ['{day} kWh from the roof yesterday. Not bad, not great.', '{day} kWh from the roof yesterday. The panels did what they could.'],
    good: ['{day} kWh from the roof yesterday. A good day up there.', '{day} kWh from the roof yesterday. Somebody ordered sunshine.'],
    great: ['{day} kWh from the roof yesterday. Now they’re showing off.', '{day} kWh from the roof yesterday. Those panels earned a day off.'],
    free: ['Power costs less than nothing here right now. Really.'],
    cheap: ['Power costs {price} cents per kWh here right now. Good time for the dishwasher.'],
    normal: ['Power costs {price} cents per kWh here right now.'],
    pricey: ['Power costs {price} cents per kWh here right now. The dishwasher can wait.']
  };
  var MINUTE = 60000, shown = 0, lines = [];

  function linesFor(data) {
    var age = Date.now() - data.updated, out = [];
    var number = function (n) { return typeof n === 'number' ? n.toLocaleString(nl ? 'nl-NL' : 'en-GB') : ''; };
    var add = function (kind) {
      var list = texts[kind], text = list[Math.floor(Date.now() / (1440 * MINUTE)) % list.length];
      out.push(text.replace('{sun}', number(data.sun)).replace('{day}', number(data.yesterday)).replace('{price}', data.price));
    };
    if (!data.updated || age > 1440 * MINUTE) return out;
    var fresh = age < 45 * MINUTE;
    if (fresh) add(data.night ? 'night' : data.sun === 0 ? 'none' : data.sun < 300 ? 'little' : data.sun < 2000 ? 'some' : 'lots');
    if (typeof data.yesterday === 'number') add(data.yesterday < 2 ? 'poor' : data.yesterday < 8 ? 'fair' : data.yesterday < 20 ? 'good' : 'great');
    if (fresh) add(data.price < 0 ? 'free' : data.price < 22 ? 'cheap' : data.price < 38 ? 'normal' : 'pricey');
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
