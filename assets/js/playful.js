// Small playful touches. The site works fine without them.
(function () {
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
  console.log('%cHi there 👋', 'font-size:20px;font-weight:bold;color:#ee9c51');
  console.log('Looking under the hood? I like that. I’m not a developer, but I always want to know how it works too.\nLet’s talk: hi@carlobloks.com');
})();
