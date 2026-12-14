// The command menu: Cmd+K (Ctrl+K on Windows) or the button in the header.
(function () {
  var source = document.currentScript.dataset.menu, button = document.querySelector('.menu-button');
  var mac = /Mac|iPhone|iPad/.test(navigator.platform), dialog, input, list, data, matches = [], active = 0;
  button.querySelector('kbd').textContent = mac ? '⌘K' : 'Ctrl K';

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'command-menu';
    dialog.setAttribute('aria-label', data.label);
    dialog.innerHTML = '<input type="text" role="combobox" aria-expanded="true" aria-controls="command-list" aria-autocomplete="list" autocomplete="off" autocapitalize="off" spellcheck="false"><div id="command-list" role="listbox"></div>';
    input = dialog.querySelector('input');
    list = dialog.querySelector('div');
    input.placeholder = data.placeholder;
    input.setAttribute('aria-label', data.placeholder);
    list.setAttribute('aria-label', data.label);
    document.body.appendChild(dialog);
    input.addEventListener('input', function () { active = 0; render(); });
    input.addEventListener('keydown', function (e) {
      var step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && matches.length) { e.preventDefault(); active = (active + step + matches.length) % matches.length; mark(true); }
      if (e.key === 'Enter' && matches[active]) { e.preventDefault(); run(matches[active], active); }
    });
    // A click next to the menu closes it.
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
  }

  function render() {
    var words = input.value.toLowerCase().split(/\s+/).filter(Boolean), group;
    var found = data.items.filter(function (item) {
      var text = (item.t + ' ' + item.g + ' ' + (item.k || '')).toLowerCase();
      return words.every(function (word) { return text.indexOf(word) > -1; });
    });
    // While searching: titles that match go first. Otherwise: only the newest blog posts.
    if (words.length) {
      var score = function (item) { var t = item.t.toLowerCase(); return t.indexOf(words[0]) === 0 ? 0 : t.indexOf(words[0]) > -1 ? 1 : 2; };
      found = found.map(function (item, i) { return [score(item), i, item]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
    } else {
      var posts = 0;
      found = found.filter(function (item) { return (item.u || '').indexOf('/blog/') !== 0 || item.u === '/blog/' || posts++ < 3; });
    }
    matches = found;
    list.textContent = '';
    matches.forEach(function (item, i) {
      if (!words.length && item.g !== group) {
        group = item.g;
        var title = document.createElement('p');
        title.textContent = group;
        title.setAttribute('role', 'presentation');
        list.appendChild(title);
      }
      var option = document.createElement('div');
      option.id = 'command-' + i;
      option.setAttribute('role', 'option');
      option.textContent = item.t;
      if (item.colours) {
        option.dataset.swatch = item.colours;
        if (item.colours === document.documentElement.dataset.colours) option.classList.add('current');
      }
      option.addEventListener('mousemove', function () { if (active !== i) { active = i; mark(); } });
      option.addEventListener('click', function () { run(item, i); });
      list.appendChild(option);
    });
    if (!matches.length) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = data.empty;
      list.appendChild(empty);
    }
    mark(true);
  }

  function mark(scroll) {
    list.querySelectorAll('[role=option]').forEach(function (option, i) {
      option.setAttribute('aria-selected', i === active);
      if (i === active && scroll) option.scrollIntoView({ block: 'nearest' });
    });
    if (matches.length) input.setAttribute('aria-activedescendant', 'command-' + active);
    else input.removeAttribute('aria-activedescendant');
    if (scroll && active === 0) list.scrollTop = 0;
  }

  // A real link, so new tabs, Plausible and loading ahead work as on the rest of the site.
  function follow(url) {
    var link = document.createElement('a');
    link.href = url;
    if (/^https?:|\.pdf$/.test(url)) { link.target = '_blank'; link.rel = 'noopener'; }
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function run(item, i) {
    if (item.phone) {
      // First show the number, then call it.
      var number = atob(item.phone).split('').reverse().join('');
      document.getElementById('command-' + i).textContent = number;
      if (window.plausible) plausible('Contact Click');
      matches[i] = { u: 'tel:' + number };
      return;
    }
    if (item.colours) {
      document.documentElement.dataset.colours = item.colours;
      try { localStorage.setItem('pref-colours', item.colours); } catch (e) {}
      list.querySelectorAll('.current').forEach(function (option) { option.classList.remove('current'); });
      document.getElementById('command-' + i).classList.add('current');
      return;
    }
    dialog.close();
    if (item.lang) document.querySelector('.lang-toggle a').click();
    else if (item.rocket) { var rocket = document.querySelector('.rocket'); rocket.scrollIntoView({ block: 'center' }); setTimeout(function () { rocket.click(); }, 500); }
    else follow(item.u);
  }

  function open() {
    if (!data) return fetch(source).then(function (r) { return r.json(); }).then(function (json) { if (!data) { data = json; build(); } open(); }).catch(function () {});
    if (dialog.open) return dialog.close();
    input.value = '';
    active = 0;
    dialog.showModal();
    render();
  }
  button.addEventListener('click', open);
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); }
  });
})();
