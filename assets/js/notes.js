// Puts the notes from /api/notes between the articles, on the Blog page and on the homepage.
// Rows look the same as in layouts/partials/post-row.html.
(function () {
  var list = document.querySelector('[data-notes]');
  if (!list) return;
  var locale = document.documentElement.lang === 'nl' ? 'nl-NL' : 'en-GB', show = +list.dataset.show || 0, button = document.querySelector('.notes-more'), last;

  function when(date) {
    var day = new Date(date), thisYear = day.getFullYear() === new Date().getFullYear();
    return day.toLocaleDateString(locale, thisYear ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' });
  }
  function add(parent, tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  // Netlify makes the pictures small. If that fails: the full picture.
  function thumb(img) {
    img.onerror = function () { img.onerror = null; img.src = img.dataset.full; };
    if (img.complete && !img.naturalWidth && img.src) img.onerror();
  }
  function row(note) {
    var el = document.createElement('a'), time, img, words;
    el.className = 'post-row';
    el.href = '/blog/' + note.path;
    time = add(el, 'time', '', when(note.date));
    time.dateTime = note.date;
    if (note.image) {
      img = add(el, 'img', 'post-thumb');
      img.alt = '';
      img.width = 96;
      img.height = 72;
      img.dataset.full = note.image;
      img.src = '/.netlify/images?url=' + encodeURIComponent(note.image) + '&w=192&h=144&fit=cover';
      thumb(img);
    } else {
      var brand = /instagram/.test(note.site) ? 'instagram' : /reddit/.test(note.site) ? 'reddit' : '';
      img = add(el, 'span', 'post-thumb ' + brand, brand === 'reddit' ? 'r/' : brand ? '' : note.site ? note.site.charAt(0).toUpperCase() : '“');
      img.setAttribute('aria-hidden', 'true');
      if (brand === 'instagram') img.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r=".6" fill="currentColor"/></svg>';
    }
    words = add(el, 'span', 'post-words');
    add(words, 'span', 'post-title', note.title);
    add(words, 'span', 'post-kind', note.site || 'Note');
    return el;
  }
  function load() {
    fetch('/api/notes' + (last ? '?before=' + last : '')).then(function (r) { return r.json(); }).then(function (data) {
      // Notes are newest first; on the same day a note goes above an article.
      (show ? data.notes.slice(0, show) : data.notes).forEach(function (note) {
        var rows = [].slice.call(list.children), next = rows.find(function (el) {
          var date = el.querySelector('time').dateTime;
          return date < note.date || (date === note.date && !el.dataset.note);
        });
        var el = row(note);
        el.dataset.note = note.code;
        list.insertBefore(el, next || null);
        last = note.code;
      });
      if (show) while (list.children.length > show) list.lastElementChild.remove();
      if (button) button.hidden = !data.more;
    }).catch(function () {});
  }
  list.querySelectorAll('time').forEach(function (time) { time.textContent = when(time.dateTime); });
  list.querySelectorAll('img').forEach(thumb);
  if (button) button.addEventListener('click', load);
  load();
})();
