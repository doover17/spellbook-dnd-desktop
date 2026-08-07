/*
 * open5e.js — a small client for the Open5e API, spells edition.
 *
 * Written against the conventions the Open5e API actually implements
 * (open5e/open5e-api, Django REST Framework):
 *
 *   Base URL      https://api.open5e.com
 *   Versioning    a version prefix is REQUIRED. v1 is in maintenance and gets
 *                 no new content; v2 is current, so this client targets /v2/.
 *   Spells        GET /v2/spells/          list
 *                 GET /v2/spells/{key}/    retrieve a single spell
 *   Pagination    PageNumberPagination, 50 per page, `page` + `limit`
 *   Filtering     DjangoFilterBackend, exact field lookups declared by
 *                 SpellFilterSet (see FILTERS below)
 *   Searching     SearchFilter via `search`
 *   Ordering      OrderingFilter via `ordering` ("-name" to reverse)
 *   Auth          none — the API is open, send no credentials
 *   CORS          CORS_ORIGIN_ALLOW_ALL, so browsers can call it directly
 *
 * Content is licensed by document. Every spell carries a `document` object;
 * pass it to Open5e.attribution() and show the result wherever you show
 * the spell. Do not strip it.
 *
 * Loads as a plain script (window.Open5e) or via require() in Node 18+.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Open5e = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BASE = 'https://api.open5e.com';
  var VERSION = 'v2';

  /* Field lookups the server declares in SpellFilterSet. Anything not in this
     list is silently ignored by DRF, which looks like a filter that does
     nothing — so we reject unknown keys loudly instead. */
  var FILTERS = [
    'key', 'key__in', 'key__iexact',
    'name', 'name__iexact', 'name__contains', 'name__icontains',
    'document__key', 'document__key__in', 'document__key__iexact',
    'document__gamesystem__key', 'document__gamesystem__key__in',
    'document__gamesystem__key__iexact',
    'classes__key', 'classes__key__in', 'classes__key__iexact',
    'classes__name__in',
    'level', 'level__range', 'level__gt', 'level__gte', 'level__lt', 'level__lte',
    'range', 'range__range', 'range__gt', 'range__gte', 'range__lt', 'range__lte',
    'school__key',
    'school__name', 'school__name__in', 'school__name__iexact',
    'duration', 'duration__in', 'duration__iexact',
    'concentration', 'verbal', 'somatic', 'material', 'material_consumed',
    'casting_time', 'casting_time__in', 'casting_time__iexact',
    // Not filters, but valid query params on the endpoint.
    'search', 'ordering', 'page', 'limit'
  ];

  var CASTING_TIMES = {
    action: '1 action',
    bonus_action: '1 bonus action',
    reaction: '1 reaction',
    minute: '1 minute',
    hour: '1 hour',
    special: 'Special'
  };

  var ORDINALS = ['Cantrip', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];

  function Open5eError(message, status, url) {
    var e = new Error(message);
    e.name = 'Open5eError';
    e.status = status || 0;
    e.url = url || '';
    return e;
  }

  function buildUrl(path, params) {
    var url = BASE + '/' + VERSION + path;
    var pairs = [];
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (v === undefined || v === null || v === '') return;
      if (FILTERS.indexOf(k) === -1) {
        throw Open5eError('Unknown Open5e spell query parameter: ' + k, 0, url);
      }
      // `__in` lookups take a comma-separated list.
      if (Array.isArray(v)) v = v.join(',');
      if (typeof v === 'boolean') v = v ? 'true' : 'false';
      pairs.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    });
    return pairs.length ? url + '?' + pairs.join('&') : url;
  }

  /* --- transport -------------------------------------------------------- */

  var cache = new Map();      // url -> parsed body
  var inFlight = new Map();   // url -> promise, so N callers share one request

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  /* The API publishes no rate limit, so the polite thing is to not hammer it:
     identical URLs are cached for the life of the page, concurrent duplicates
     are deduped, and 429/5xx are retried with backoff rather than in a loop. */
  function request(url, opts) {
    opts = opts || {};
    if (!opts.noCache && cache.has(url)) return Promise.resolve(cache.get(url));
    if (inFlight.has(url)) return inFlight.get(url);

    var attempts = opts.retries === undefined ? 3 : opts.retries;

    var p = (function attempt(n) {
      return fetch(url, {
        headers: { Accept: 'application/json' },
        signal: opts.signal
      }).then(function (res) {
        if (res.status === 404) {
          throw Open5eError('Not found on Open5e.', 404, url);
        }
        if ((res.status === 429 || res.status >= 500) && n > 0) {
          var wait = Number(res.headers.get('Retry-After')) * 1000;
          if (!wait || isNaN(wait)) wait = Math.pow(2, 3 - n) * 500;
          return sleep(wait).then(function () { return attempt(n - 1); });
        }
        if (!res.ok) {
          throw Open5eError('Open5e returned HTTP ' + res.status + '.', res.status, url);
        }
        return res.json();
      });
    }(attempts));

    p = p.then(function (body) {
      inFlight.delete(url);
      if (!opts.noCache) cache.set(url, body);
      return body;
    }, function (err) {
      inFlight.delete(url);
      if (err && err.name === 'AbortError') throw err;
      if (err && err.name === 'Open5eError') throw err;
      throw Open5eError('Could not reach Open5e: ' + (err && err.message), 0, url);
    });

    inFlight.set(url, p);
    return p;
  }

  /* --- endpoints -------------------------------------------------------- */

  /* GET /v2/spells/ — returns the raw page: {count, next, previous, results}. */
  function listSpells(params, opts) {
    return request(buildUrl('/spells/', params || {}), opts);
  }

  /* GET /v2/spells/{key}/ — one spell, by its key ("srd-2024_fireball"). */
  function getSpell(key, opts) {
    if (!key) return Promise.reject(Open5eError('A spell key is required.'));
    return request(buildUrl('/spells/' + encodeURIComponent(key) + '/', {}), opts);
  }

  /* Name-first lookup for humans, who type "fireball", not a key.
     No full-text fallback: /v2/spells/ ignores ?search= and returns the
     whole catalog, which reads as garbage matches in an autocomplete. */
  function searchSpells(text, params, opts) {
    var q = Object.assign({ limit: 20, ordering: 'name' }, params || {});
    q.name__icontains = String(text || '').trim();
    if (!q.name__icontains) return Promise.resolve([]);
    return listSpells(q, opts).then(function (page) {
      return page.results || [];
    });
  }

  /* Walk `next` links and return every result. Bounded so a broad filter
     can't quietly pull thousands of rows. */
  function listAllSpells(params, opts) {
    opts = opts || {};
    var max = opts.maxPages || 10;
    var out = [];
    function page(url) {
      return request(url, opts).then(function (body) {
        out = out.concat(body.results || []);
        if (body.next && --max > 0) return page(body.next);
        return out;
      });
    }
    return page(buildUrl('/spells/', Object.assign({ limit: 50 }, params || {})));
  }

  /* --- presentation ----------------------------------------------------- */

  function components(spell) {
    var c = [];
    if (spell.verbal) c.push('V');
    if (spell.somatic) c.push('S');
    if (spell.material) c.push('M');
    return c.join(', ');
  }

  function range(spell) {
    if (spell.range_text) return spell.range_text;
    if (spell.range === null || spell.range === undefined) return '';
    return spell.range + ' ' + (spell.range_unit || '');
  }

  function castingTime(spell) {
    var t = spell.casting_time || '';
    return CASTING_TIMES[t] || t.replace(/_/g, ' ');
  }

  function levelLabel(spell) {
    return ORDINALS[spell.level] || String(spell.level);
  }

  /* Content is licensed per source document — always show this. */
  function attribution(spell) {
    var doc = spell && spell.document;
    if (!doc) return '';
    var name = doc.display_name || doc.name || doc.key || '';
    return doc.publisher ? name + ' (' + (doc.publisher.name || doc.publisher) + ')' : name;
  }

  /* Map an Open5e v2 spell onto the shape the spellbook stores locally.
     Fields the API has no opinion on (id) are left to the caller. */
  function toSpellbook(spell) {
    var save = spell.saving_throw_ability || '';
    var material = spell.material_specified ? ' (' + spell.material_specified + ')' : '';
    return {
      name: spell.name || '',
      level: typeof spell.level === 'number' ? spell.level : 0,
      school: (spell.school && spell.school.name) || '',
      time: castingTime(spell),
      range: range(spell),
      dur: spell.duration || '',
      comp: components(spell) + material,
      dmg: spell.damage_roll || '',
      save: save ? save.slice(0, 3).toUpperCase() : '',
      atk: spell.attack_roll ? 'yes' : 'no',
      conc: spell.concentration ? 'yes' : 'no',
      desc: spell.desc || '',
      up: spell.higher_level || '',
      source: attribution(spell),
      open5eKey: spell.key || ''
    };
  }

  return {
    BASE: BASE,
    VERSION: VERSION,
    FILTERS: FILTERS.slice(),
    listSpells: listSpells,
    listAllSpells: listAllSpells,
    getSpell: getSpell,
    searchSpells: searchSpells,
    toSpellbook: toSpellbook,
    attribution: attribution,
    components: components,
    castingTime: castingTime,
    levelLabel: levelLabel,
    clearCache: function () { cache.clear(); }
  };
}));
