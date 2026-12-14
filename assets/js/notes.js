// Shows the notes from /api/notes: all of them on the Notes page, the newest few on the homepage.
(function () {
  var box = document.querySelector('[data-notes]');
  if (!box) return;
  var nl = document.documentElement.lang === 'nl', home = box.hasAttribute('data-home'), button = document.querySelector('.notes-more'), last;

  var base = nl ? '/nl/notes/' : '/notes/';

  function when(date) {
    var day = new Date(date), thisYear = day.getFullYear() === new Date().getFullYear();
    return day.toLocaleDateString(nl ? 'nl-NL' : 'en-GB', thisYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: '2-digit' });
  }
  function add(parent, tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  function show(note) {
    var row = add(box, 'a', 'note'), thumb, words;
    row.href = base + note.path;
    add(row, 'time', '', when(note.date)).dateTime = note.date;
    if (note.image) {
      thumb = add(row, 'img', 'note-thumb');
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumb.width = 96;
      thumb.height = 72;
      // Netlify makes it small. If that fails: the full picture.
      thumb.onerror = function () { thumb.onerror = null; thumb.src = note.image; };
      thumb.src = '/.netlify/images?url=' + encodeURIComponent(note.image) + '&w=192&h=144&fit=cover';
    } else add(row, 'span', 'note-thumb', note.site ? note.site.charAt(0).toUpperCase() : '✎').setAttribute('aria-hidden', 'true');
    words = add(row, 'span', 'note-words');
    add(words, 'span', 'note-title', note.title);
    if (note.site) add(words, 'span', 'note-site', note.site);
  }
  function load() {
    fetch('/api/notes' + (last ? '?before=' + last : '')).then(function (r) { return r.json(); }).then(function (data) {
      var list = home ? data.notes.slice(0, +box.dataset.notes) : data.notes;
      list.forEach(show);
      if (list.length) last = list[list.length - 1].code;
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
