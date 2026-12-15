// The command menu: Cmd+K (Ctrl+K on Windows) or the button in the header.
(function () {
  var source = document.currentScript.dataset.menu, button = document.querySelector('.menu-button');
  var mac = /Mac|iPhone|iPad/.test(navigator.platform), dialog, input, list, data, answers, text, matches = [], active = 0;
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
    var query = input.value, words = query.toLowerCase().split(/\s+/).filter(Boolean), groups = [];
    var found = data.items.filter(function (item) {
      var text = (item.t + ' ' + item.g + ' ' + (item.k || '')).toLowerCase();
      return words.every(function (word) { return text.indexOf(word) > -1; });
    });
    if (words.length) {
      // A question: quick answers first, then pages and shortcuts, then the text of the site.
      var quick = Find.answers(answers, query);
      if (quick.length) groups.push([data.labels.answers, quick.map(function (a) { return { answer: a }; })]);
      // Titles that match go first.
      var score = function (item) { var t = item.t.toLowerCase(); return t.indexOf(words[0]) === 0 ? 0 : t.indexOf(words[0]) > -1 ? 1 : 2; };
      found = found.map(function (item, i) { return [score(item), i, item]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
      if (found.length) groups.push([data.labels.shortcuts, found]);
      var hits = text ? Find.search(text, query, 6) : [];
      if (hits.length) groups.push([data.labels.found, hits.map(function (hit) { return { hit: hit }; })]);
    } else {
      // Nothing typed: a few example questions, the pages and shortcuts, and only the newest blog posts.
      groups.push([data.labels.suggest, data.answers.filter(function (a) { return a.s; }).map(function (a) { return { suggest: a }; })]);
      var posts = 0;
      found.filter(function (item) { return (item.u || '').indexOf('/blog/') !== 0 || item.u === '/blog/' || posts++ < 3; }).forEach(function (item) {
        var last = groups[groups.length - 1];
        if (last[0] === item.g) last[1].push(item); else groups.push([item.g, [item]]);
      });
    }
    matches = [];
    list.textContent = '';
    if (!groups.length) {
      // No answer: say so, and offer the ways to ask a person or an AI.
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = data.labels.noanswer;
      list.appendChild(empty);
      groups.push(['', data.items.filter(function (item) { return /ask-ai\/$|^mailto:/.test(item.u || ''); })]);
    }
    groups.forEach(function (group) {
      if (group[0]) {
        var title = document.createElement('p');
        title.textContent = group[0];
        title.setAttribute('role', 'presentation');
        list.appendChild(title);
      }
      group[1].forEach(function (item) { option(item, matches.length); matches.push(item); });
    });
    mark(true);
  }

  function line(tag, text) {
    var el = document.createElement(tag);
    el.textContent = text;
    return el;
  }

  function option(item, i) {
    var option = document.createElement('div');
    option.id = 'command-' + i;
    option.setAttribute('role', 'option');
    if (item.answer) {
      option.className = 'answer';
      option.append(line('strong', item.answer.q), line('span', item.answer.a));
    } else if (item.hit) {
      var s = item.hit.section, piece = line('span', '');
      option.className = 'answer';
      Find.highlight(Find.snippet(s.x || s.h, item.hit.words), item.hit.words).forEach(function (part) { piece.append(part.mark ? line('mark', part.text) : part.text); });
      option.append(line('strong', s.h && s.h !== s.t ? s.t + ' › ' + s.h : s.t), piece);
    } else if (item.suggest) {
      option.className = 'suggest';
      option.textContent = item.suggest.q;
    } else {
      option.textContent = item.t;
      if (item.colours) {
        option.dataset.swatch = item.colours;
        if (item.colours === document.documentElement.dataset.colours) option.classList.add('current');
      }
    }
    option.addEventListener('mousemove', function () { if (active !== i) { active = i; mark(); } });
    option.addEventListener('click', function () { run(item, i); });
    list.appendChild(option);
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
    if (item.suggest) {
      // An example question: ask it.
      input.value = item.suggest.q;
      active = 0;
      render();
      input.focus();
      return;
    }
    if (item.answer && window.plausible) plausible('Quick Answer', { props: { answer: item.answer.id } });
    if (item.answer || item.hit) { dialog.close(); return follow(item.answer ? item.answer.u : item.hit.section.u); }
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

  // The text of the site is bigger, so it loads after the menu is open.
  function load() {
    fetch(data.search).then(function (r) { return r.json(); }).then(function (json) {
      text = Find.prepareText(json);
      if (dialog.open && input.value.trim()) render();
    }).catch(function () {});
  }

  function open() {
    if (!data) return fetch(source).then(function (r) { return r.json(); }).then(function (json) { if (!data) { data = json; answers = Find.prepareAnswers(data.answers); build(); load(); } open(); }).catch(function () {});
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
