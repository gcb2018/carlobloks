// Shows the notes from /api/notes: all of them on the Notes page, the newest few on the homepage.
(function () {
  var box = document.querySelector('[data-notes]');
  if (!box) return;
  var nl = document.documentElement.lang === 'nl', home = box.hasAttribute('data-home'), button = document.querySelector('.notes-more'), last;

  function when(date) {
    var day = function (d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
    var then = new Date(date), days = Math.round((day(new Date()) - day(then)) / 864e5);
    if (days < 7) return new Intl.RelativeTimeFormat(nl ? 'nl' : 'en', { numeric: 'auto' }).format(-days, 'day');
    return then.toLocaleDateString(nl ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function add(parent, tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  function show(note) {
    var el = add(box, 'article', 'note'), foot;
    el.id = note.id;
    if (note.text) add(el, 'p', 'note-text', note.text);
    if (note.photo) {
      var photo = add(el, 'img', 'note-photo');
      photo.loading = 'lazy';
      photo.alt = note.text || (nl ? 'Foto van Carlo' : 'Photo by Carlo');
      photo.src = '/api/notes/photo/' + note.id;
    }
    foot = add(el, 'p', 'note-foot');
    if (note.link && /^https?:\/\//.test(note.link)) {
      var site = new URL(note.link).hostname.replace(/^(www|m|old)\./, ''), link = add(foot, 'a', '', note.title || site);
      link.href = note.link;
      link.target = '_blank';
      link.rel = 'noopener';
      add(foot, 'span', '', (note.title ? site + ' · ' : '') + when(note.date));
    } else add(foot, 'span', '', when(note.date));
  }
  function load() {
    fetch('/api/notes' + (last ? '?before=' + last : '')).then(function (r) { return r.json(); }).then(function (data) {
      var list = home ? data.notes.slice(0, +box.dataset.notes) : data.notes;
      list.forEach(show);
      if (list.length) last = list[list.length - 1].id;
      if (home) box.closest('section').hidden = !list.length;
      else {
        button.hidden = !data.more;
        box.querySelector('.notes-empty').hidden = !!last;
      }
    }).catch(function () {});
  }
  if (button) button.addEventListener('click', load);
  load();
})();
