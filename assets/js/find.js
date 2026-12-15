// Finding things for the command menu (menu.js): quick answers (data/answers.yaml) and the text of
// every page (layouts/partials/search-index.html). No server and no AI: everything runs here.
// Tested in test/find.test.mjs.
(function (root) {
  // Words that say nothing about what someone looks for, in English and Dutch.
  var STOP = ('a an and are as at be can could do does for from has have he her him his how i if in is it its me my of on or ' +
    'our she so that the their them there they this to was we what which will with would you your about any some ' +
    'carlo carlos bloks een het de en of is zijn ben bent je jij jou jouw hij zij ze wat hoe kan kun kunt ik mij me mijn ' +
    'van in op voor met heb hebt heeft er over welke welk die dat dit ook nog al wel om te bij naar als dan').split(' ');
  var stop = {};
  STOP.forEach(function (w) { stop[w] = true; });

  function normalize(text) {
    return String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+#]+/g, ' ').trim();
  }
  function words(text) { return normalize(text).split(' ').filter(Boolean); }
  // The words of a question that matter. If all of them are small words, keep them all.
  function meaningful(text) {
    var all = words(text), kept = all.filter(function (w) { return !stop[w]; });
    return kept.length ? kept : all;
  }

  // Edit distance, only as far as needed: returns max + 1 once it is clearly further.
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    // Two letters swapped ("magneto") count as one mistake.
    var before = [], prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var best = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1);
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      before = prev;
      prev = cur;
    }
    return prev[b.length];
  }
  function allowed(word) { return word.length >= 8 ? 2 : word.length >= 5 ? 1 : 0; }

  // How well one typed word matches one known word: 2 the same, 1.5 the start of it or a typo.
  function closeness(typed, known) {
    if (typed === known) return 2;
    if ((typed.length >= 3 && known.indexOf(typed) === 0) || (known.length >= 4 && typed.indexOf(known) === 0)) return 1.5;
    var max = Math.min(allowed(typed), allowed(known));
    return max && distance(typed, known, max) <= max ? 1.5 : 0;
  }

  // Quick answers. Each answer: { id, q, a, u, keys: [] }.
  function prepareAnswers(list) {
    return list.map(function (answer) {
      var known = {};
      words((answer.keys || []).join(' ') + ' ' + answer.q).forEach(function (w) { if (!stop[w]) known[w] = true; });
      return { answer: answer, known: Object.keys(known) };
    });
  }
  // The best one or two answers, or none when nothing matches well enough.
  function answers(prepared, query) {
    var typed = meaningful(query).filter(function (w) { return !stop[w]; });
    if (!typed.length) return [];
    var scored = prepared.map(function (entry) {
      var score = 0;
      typed.forEach(function (w) {
        var best = 0;
        entry.known.forEach(function (k) { var c = closeness(w, k); if (c > best) best = c; });
        score += best;
      });
      return { answer: entry.answer, score: score };
    }).filter(function (x) { return x.score >= 1.5; });
    scored.sort(function (a, b) { return b.score - a.score; });
    if (!scored.length) return [];
    var top = scored[0].score;
    return scored.filter(function (x) { return x.score >= top * 0.75; }).slice(0, 2).map(function (x) { return x.answer; });
  }

  // The text of the pages. Each section: { t: page title, h: heading, u: link, x: text }.
  function prepareText(sections) {
    var vocabulary = {};
    var entries = sections.map(function (s) {
      // "Pi-hole" can also be found as "pihole".
      var joined = (s.t + ' ' + s.h + ' ' + s.x).match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+/gu) || [];
      var head = ' ' + normalize(s.t + ' ' + s.h) + ' ', body = ' ' + normalize(s.x + ' ' + joined.join(' ').replace(/-/g, '')) + ' ';
      (head + body).split(' ').forEach(function (w) { if (w.length > 2) vocabulary[w] = true; });
      return { section: s, head: head, body: body };
    });
    return { entries: entries, vocabulary: Object.keys(vocabulary) };
  }
  // A typed word that is in no text is probably a typo: use the closest word that is.
  function correct(index, word) {
    var known = index.vocabulary;
    for (var i = 0; i < known.length; i++) if (known[i].indexOf(word) === 0) return word;
    var max = allowed(word), best = word, bestDistance = max + 1;
    if (!max) return word;
    known.forEach(function (k) {
      var d = distance(word, k, max);
      if (d < bestDistance) { bestDistance = d; best = k; }
    });
    return best;
  }
  // Sections that contain every word, best first: words in the heading count more.
  function search(index, query, limit) {
    var typed = meaningful(query).map(function (w) { return correct(index, w); });
    if (!typed.length || typed.join('').length < 2) return [];
    var found = [];
    index.entries.forEach(function (entry, order) {
      var score = 0;
      for (var i = 0; i < typed.length; i++) {
        var w = ' ' + typed[i];
        var inHead = entry.head.indexOf(w) > -1, inBody = entry.body.indexOf(w) > -1;
        if (!inHead && !inBody) return;
        score += (inHead ? 3 : 0) + (inBody ? 1 : 0) + (entry.body.indexOf(w + ' ') > -1 || entry.head.indexOf(w + ' ') > -1 ? 1 : 0);
      }
      found.push({ score: score, order: order, entry: entry });
    });
    found.sort(function (a, b) { return b.score - a.score || a.order - b.order; });
    return found.slice(0, limit || 6).map(function (f) { return { section: f.entry.section, words: typed }; });
  }

  // A short piece of the text around the first word found, cut at spaces.
  function snippet(text, found, size) {
    size = size || 150;
    var lower = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), at = -1;
    found.forEach(function (w) {
      var re = new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), m = re.exec(lower);
      if (m && (at < 0 || m.index < at)) at = m.index + m[1].length;
    });
    if (at < 0 || text.length <= size) at = 0;
    var start = Math.max(0, at - 40), end = Math.min(text.length, start + size);
    if (start > 0) { var space = text.indexOf(' ', start); if (space > -1 && space < at) start = space + 1; }
    if (end < text.length) { var back = text.lastIndexOf(' ', end); if (back > start) end = back; }
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }

  // Splits a piece of text into parts, marking the parts that start with a word that was searched for.
  function highlight(text, found) {
    if (!found.length) return [{ text: text }];
    var escaped = found.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    var re = new RegExp('(^|[^\\p{L}\\p{N}])((?:' + escaped.join('|') + ')[\\p{L}\\p{N}]*)', 'giu'), parts = [], last = 0, m;
    var plain = text.normalize('NFD').replace(/[̀-ͯ]/g, '');
    // Only search in a copy without accents when that keeps every letter in its place.
    var source = plain.length === text.length ? plain : text;
    while ((m = re.exec(source))) {
      var from = m.index + m[1].length, to = from + m[2].length;
      if (from > last) parts.push({ text: text.slice(last, from) });
      parts.push({ text: text.slice(from, to), mark: true });
      last = to;
    }
    if (last < text.length) parts.push({ text: text.slice(last) });
    return parts;
  }

  root.Find = { normalize: normalize, prepareAnswers: prepareAnswers, answers: answers, prepareText: prepareText, search: search, snippet: snippet, highlight: highlight };
})(typeof window !== 'undefined' ? window : globalThis);
