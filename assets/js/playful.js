// Small scripts: the phone number, playful touches and the console message.
(function () {
  // Contact options: show the phone number after a click.
  document.querySelectorAll('.show-phone').forEach(function (button) {
    button.addEventListener('click', function () {
      var number = atob(button.dataset.phone).split('').reverse().join('');
      var link = document.createElement('a');
      link.href = 'tel:' + number;
      link.textContent = number;
      button.replaceWith(link);
      link.focus();
    });
  });

  // Homepage: from wish to working product.
  var wishes = document.querySelectorAll('.translator-wishes button');
  var steps = document.querySelector('.translator-steps');
  wishes.forEach(function (button) {
    button.addEventListener('click', function () {
      wishes.forEach(function (b) { b.setAttribute('aria-pressed', b === button); });
      steps.querySelector('[data-step=wish]').textContent = button.textContent;
      steps.querySelector('[data-step=ask]').textContent = '“' + button.dataset.ask + '”';
      steps.querySelector('[data-step=build]').textContent = button.dataset.build;
      steps.classList.remove('play');
      void steps.offsetWidth; // restart the animation
      steps.classList.add('play');
    });
  });

  // Homepage: wave back.
  var wave = document.querySelector('.wave');
  if (wave) {
    var reply = document.querySelector('.wave-reply');
    var greetings = ['Ciao!', 'Hoi!', 'Hello!', 'Hallo!', 'G’day!', 'Bon bini!'];
    var next = 0;
    wave.addEventListener('click', function () {
      reply.textContent = greetings[next++ % greetings.length];
      [wave, reply].forEach(function (el) { el.classList.remove('play'); void el.offsetWidth; el.classList.add('play'); });
    });
  }

  // Every page: launch the rocket. It comes back by itself.
  var rocket = document.querySelector('.rocket');
  if (rocket) {
    rocket.addEventListener('click', function () { rocket.classList.add('launched'); });
    rocket.addEventListener('animationend', function () { rocket.classList.remove('launched'); });
  }

  // For people who look under the hood.
  var build = JSON.parse(document.currentScript.dataset.build);
  function showFacts() {
    setTimeout(function () {
      var page = performance.getEntriesByType('navigation')[0];
      var files = performance.getEntriesByType('resource').concat(page || []);
      var kb = Math.round(files.reduce(function (sum, f) { return sum + (f.encodedBodySize || 0); }, 0) / 1024);
      var facts = [
        ['Built with', 'Hugo ' + build.hugo + ', plain HTML, CSS and JavaScript'],
        ['Theme', 'PaperMod, customised'],
        ['Hosted on', 'Netlify, deployed from GitHub on every merge'],
        ['This build', build.commit + ', ' + build.date],
        ['Frameworks', '0'],
        ['Cookies', '0 (analytics by Plausible)'],
        ['Languages', 'English and Dutch, plus ' + build.pages + ' blog posts'],
        ['CV', 'HTML turned into a PDF by a small script'],
        ['This page', files.length + ' files, ' + kb + ' KB' + (page ? loaded(page) : '')],
        ['Source code', 'https://github.com/gcb2018/carlobloks']
      ];
      var label = 'color:#ee9c51;font-weight:bold', plain = 'color:inherit;font-weight:normal';
      var text = '%cLooking under the hood? 👋\n\n', styles = ['font-size:18px;font-weight:bold;color:#ee9c51;line-height:1.6'];
      facts.forEach(function (f) { text += '%c' + f[0].padEnd(13) + '%c' + f[1] + '\n'; styles.push(label, plain); });
      text += '\n%cI’m not a developer, but I always want to know how it works too.\nLet’s talk: hi@carlobloks.com';
      console.log.apply(console, [text].concat(styles, plain));
    });
  }
  function loaded(page) {
    var ms = Math.round(page.loadEventEnd - (page.activationStart || 0));
    return ms > 0 ? ', loaded in ' + ms + ' ms' : ', ready before you clicked';
  }
  // A page loaded ahead of the click waits until it is really shown.
  addEventListener('load', function () {
    if (document.prerendering) document.addEventListener('prerenderingchange', showFacts, { once: true });
    else showFacts();
  });
})();
