/* منطق الموقع: تحميل البيانات، الكروت، الفلاتر، واتساب */
(function () {
  "use strict";
  var CFG = window.SITE_CONFIG || {};
  var cache = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return (Number(n) || 0).toLocaleString("en-US"); }
  function arDate(iso) {
    if (!iso) return "";
    var d = new Date(String(iso).length === 10 ? iso + "T00:00:00" : iso);
    if (isNaN(d.getTime())) return String(iso);
    try { return d.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return String(iso); }
  }
  function shortPrice(n) {
    n = Number(n) || 0;
    if (n >= 1000000) { var m = n / 1000000; return (m % 1 === 0 ? m : m.toFixed(2)) + " مليون"; }
    if (n >= 1000) { return Math.round(n / 1000) + " ألف"; }
    return String(n);
  }
  function typeName(v) {
    var t = (CFG.types || []).filter(function (x) { return x.v === v; })[0];
    return t ? t.n : "عقار";
  }
  function areaName(slug) {
    var a = (CFG.areas || []).filter(function (x) { return x.slug === slug; })[0];
    return a ? a.name : "سيدي سالم";
  }
  function norm(s) {
    return String(s == null ? "" : s).toLowerCase()
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/\s+/g, " ").trim();
  }
  function haystack(p) {
    return norm([p.title, areaName(p.area), typeName(p.type), p.finish, p.floor, p.description,
      (p.size || "") + " متر م2", p.beds ? p.beds + " غرف" : "", p.baths ? p.baths + " حمام" : "", p.price].join(" "));
  }
  function ppm(p) { return p.size ? Math.round(p.price / p.size) : null; }
  function waNumber() { return String(CFG.whatsapp || "").replace(/\D/g, ""); }
  function waNumberFor(p) {
    var n = String((p && p.phone) || CFG.whatsapp || "").replace(/\D/g, "");
    return n || waNumber();
  }
  function waLink(text, num) { return "https://wa.me/" + (num || waNumber()) + (text ? "?text=" + encodeURIComponent(text) : ""); }
  function phoneDisplay(p) {
    var raw = String((p && p.phone) || CFG.whatsapp || "").replace(/\D/g, "");
    if (/^20\d{10}$/.test(raw)) raw = "0" + raw.slice(2);
    return raw.replace(/(\d{4})(\d{3})(\d{4})/, "$1 $2 $3");
  }
  function baseUrl() { return location.origin + location.pathname.replace(/[^\/]*$/, ""); }
  function propUrl(id) { return baseUrl() + "property.html?id=" + encodeURIComponent(id); }
  function waPropText(p) {
    return "السلام عليكم، مهتم بـ: " + p.title + "\nالسعر: " + fmt(p.price) + " جنيه\nالمنطقة: " + areaName(p.area) + "\nلينك الإعلان: " + propUrl(p.id);
  }

  function loadData() {
    if (cache) return Promise.resolve(cache);
    return fetch(CFG.dataUrl, { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) {
        cache = { list: (j.properties || []).filter(function (p) { return !p.hidden; }), updated: j.updated || "" };
        return cache;
      });
  }

  function applyConfig() {
    document.title = document.title; // keep per-page title
    document.querySelectorAll("[data-site-name]").forEach(function (el) { el.textContent = CFG.siteName || "عقارات"; });
    document.querySelectorAll("[data-site-sub]").forEach(function (el) { el.textContent = CFG.siteSub || ""; });
    var f = $("#waFloat"); if (f) f.href = waLink("السلام عليكم، عندي استفسار عن عقار في " + (CFG.siteName || ""));
  }

  function card(p) {
    var img = (p.images && p.images[0]) || "";
    var badges = "";
    if (p.demo) badges += '<span class="badge demo">تجريبي</span>';
    if (p.status === "sold") badges += '<span class="badge sold">اتباع</span>';
    return '<a class="card" href="property.html?id=' + encodeURIComponent(p.id) + '">' +
      '<div class="card-img">' +
      (img ? '<img src="' + esc(img) + '" alt="' + esc(p.title) + '" loading="lazy" decoding="async" width="400" height="300">' : '<div class="no-img">بدون صورة</div>') +
      badges + '<span class="badge price">' + fmt(p.price) + ' ج.م</span></div>' +
      '<div class="card-body"><h3>' + esc(p.title) + '</h3>' +
      '<p class="meta">' + typeName(p.type) + ' · ' + fmt(p.size) + '\u00A0م²' + (p.beds ? ' · ' + p.beds + '\u00A0غرف' : '') + '</p>' +
      '<p class="meta area-line">' + esc(areaName(p.area)) + (ppm(p) ? ' · ' + fmt(ppm(p)) + '\u00A0ج/م²' : '') + '</p>' +
      '</div></a>';
  }

  function renderGrid(el, items, emptyMsg) {
    if (!el) return;
    if (!items.length) { el.innerHTML = '<p class="empty">' + (emptyMsg || "مفيش عقارات مطابقة دلوقتي.") + "</p>"; return; }
    el.innerHTML = items.map(card).join("");
  }

  function byNew(a, b) { return String(b.created || "").localeCompare(String(a.created || "")); }

  function areaStats(list) {
    var out = {};
    (CFG.areas || []).forEach(function (a) { out[a.slug] = { slug: a.slug, name: a.name, n: 0, apt: 0, aptPpmSum: 0, land: 0, landPpmSum: 0, min: 0, max: 0 }; });
    list.forEach(function (p) {
      var s = out[p.area]; if (!s) { s = out[p.area] = { slug: p.area, name: areaName(p.area), n: 0, apt: 0, aptPpmSum: 0, land: 0, landPpmSum: 0, min: 0, max: 0 }; }
      s.n++;
      var m = ppm(p);
      if (p.type === "apartment" && m) { s.apt++; s.aptPpmSum += m; }
      if (p.type === "land" && m) { s.land++; s.landPpmSum += m; }
      if (!s.min || p.price < s.min) s.min = p.price;
      if (p.price > s.max) s.max = p.price;
    });
    return out;
  }

  function areaRows(list) {
    var st = areaStats(list), rows = [];
    Object.keys(st).forEach(function (k) {
      var s = st[k];
      s.aptPpm = s.apt ? Math.round(s.aptPpmSum / s.apt) : 0;
      s.landPpm = s.land ? Math.round(s.landPpmSum / s.land) : 0;
      rows.push(s);
    });
    return rows.filter(function (s) { return s.n > 0; }).sort(function (a, b) { return b.n - a.n; });
  }

  function fillSelect(el, items, placeholder) {
    if (!el) return;
    el.innerHTML = '<option value="">' + placeholder + "</option>" + items.map(function (o) {
      return '<option value="' + esc(o.v) + '">' + esc(o.n) + "</option>";
    }).join("");
  }

  /* ---------- الصفحة الرئيسية ---------- */
  function initHome() {
    applyConfig();
    fillSelect($("#qsType"), (CFG.types || []).map(function (t) { return { v: t.v, n: t.n }; }), "كل الأنواع");
    fillSelect($("#qsArea"), (CFG.areas || []).map(function (a) { return { v: a.slug, n: a.name }; }), "كل المناطق");
    var cta = $("#ctaWa"); if (cta) cta.href = waLink("السلام عليكم، عندي عقار عايز أعرضه للبيع");
    loadData().then(function (d) {
      renderGrid($("#latestGrid"), d.list.slice().sort(byNew).slice(0, 6));
      var chips = $("#areaChips");
      if (chips) {
        var rows = areaRows(d.list);
        chips.innerHTML = rows.length ? rows.map(function (s) {
          return '<a class="chip" href="area.html?a=' + encodeURIComponent(s.slug) + '">' + esc(s.name) + ' <span>' + s.n + "</span></a>";
        }).join("") : '<p class="empty">لسه مفيش إعلانات في مناطق.</p>';
      }
      var tbl = $("#homePrices");
      if (tbl) {
        var top = areaRows(d.list).filter(function (s) { return s.aptPpm; }).slice(0, 4);
        tbl.innerHTML = '<thead><tr><th>المنطقة</th><th>متوسط متر الشقق</th><th>عدد الإعلانات</th></tr></thead><tbody>' +
          (top.length ? top.map(function (s) {
            return "<tr><td>" + esc(s.name) + "</td><td>" + fmt(s.aptPpm) + " ج</td><td>" + s.n + "</td></tr>";
          }).join("") : '<tr><td colspan="3">لسه مفيش بيانات كفاية.</td></tr>') + "</tbody>";
      }
      var up = $("#updatedAt"); if (up && d.updated) up.textContent = "آخر تحديث: " + d.updated;
    }).catch(function () {
      $("#latestGrid").innerHTML = '<p class="empty">تعذر تحميل البيانات. جرّب تحديث الصفحة.</p>';
    });
  }

  /* ---------- صفحة العقارات ---------- */
  function initList() {
    applyConfig();
    fillSelect($("#fType"), (CFG.types || []), "كل الأنواع");
    fillSelect($("#fArea"), (CFG.areas || []).map(function (a) { return { v: a.slug, n: a.name }; }), "كل المناطق");
    var params = new URLSearchParams(location.search);
    if (params.get("type")) $("#fType").value = params.get("type");
    if (params.get("area")) $("#fArea").value = params.get("area");
    if (params.get("max")) $("#fMax").value = params.get("max");
    if (params.get("sort")) $("#fSort").value = params.get("sort");
    if (params.get("q")) $("#fQ").value = params.get("q");
    if (params.get("area")) {
      $("#listTitle").textContent = "عقارات للبيع في " + areaName(params.get("area"));
      $("#listSub").textContent = "كل اللي معروض في " + areaName(params.get("area")) + " دلوقتي.";
    }
    loadData().then(function (d) {
      function apply() {
        var type = $("#fType").value, area = $("#fArea").value, beds = Number($("#fBeds").value) || 0,
          max = Number($("#fMax").value) || 0, sort = $("#fSort").value,
          q = ($("#fQ") ? $("#fQ").value : "").trim();
        var toks = q ? norm(q).split(" ").filter(Boolean) : [];
        var items = d.list.filter(function (p) {
          if (type && p.type !== type) return false;
          if (area && p.area !== area) return false;
          if (beds && (Number(p.beds) || 0) < beds) return false;
          if (max && p.price > max) return false;
          if (toks.length) { var h = haystack(p); if (!toks.every(function (t) { return h.indexOf(t) >= 0; })) return false; }
          return true;
        });
        items.sort(function (a, b) {
          if (sort === "cheap") return a.price - b.price;
          if (sort === "expensive") return b.price - a.price;
          if (sort === "big") return (b.size || 0) - (a.size || 0);
          if (sort === "meter") return (ppm(a) || 9e9) - (ppm(b) || 9e9);
          return byNew(a, b);
        });
        renderGrid($("#listGrid"), items);
        $("#resultCount").textContent = items.length
          ? (q ? items.length + " نتيجة عن «" + q + "»" : items.length + " عقار معروض")
          : (q ? "مفيش نتايج عن «" + q + "». جرّب كلمة أعم أو شيل الفلاتر." : "مفيش نتايج بالفلاتر دي");
      }
      ["#fQ", "#fType", "#fArea", "#fBeds", "#fMax", "#fSort"].forEach(function (s) {
        var el = $(s); if (el) { el.addEventListener("change", apply); el.addEventListener("input", apply); }
      });
      $("#filters").addEventListener("submit", function (e) { e.preventDefault(); apply(); });
      $("#fReset").addEventListener("click", function () { setTimeout(apply, 10); });
      apply();
    }).catch(function () {
      $("#listGrid").innerHTML = '<p class="empty">تعذر تحميل البيانات. جرّب تحديث الصفحة.</p>';
    });
  }

  /* ---------- صفحة العقار ---------- */
  function initProperty() {
    applyConfig();
    var id = new URLSearchParams(location.search).get("id");
    loadData().then(function (d) {
      var p = d.list.filter(function (x) { return x.id === id; })[0];
      if (!p) {
        $("#propLoading").innerHTML = 'العقار مش موجود أو اتشال. <a href="properties.html">شوف كل العقارات</a>';
        return;
      }
      $("#propLoading").hidden = true;
      $("#propBody").hidden = false;
      document.title = p.title + " | " + (CFG.siteName || "");
      var meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute("content", p.title + " — " + fmt(p.price) + " جنيه، " + fmt(p.size) + " م²، " + areaName(p.area));

      var imgs = (p.images || []).slice(0, 10);
      var main = $("#mainImg");
      main.src = imgs[0] || "";
      main.alt = p.title;
      if (!imgs.length) main.parentNode.style.display = "none";
      $("#thumbs").innerHTML = imgs.length > 1 ? imgs.map(function (src, i) {
        return '<button type="button" class="thumb' + (i === 0 ? " on" : "") + '" data-src="' + esc(src) + '"><img src="' + esc(src) + '" alt="" loading="lazy" width="120" height="90"></button>';
      }).join("") : "";
      $("#thumbs").addEventListener("click", function (e) {
        var b = e.target.closest(".thumb"); if (!b) return;
        main.src = b.getAttribute("data-src");
        document.querySelectorAll(".thumb").forEach(function (t) { t.classList.remove("on"); });
        b.classList.add("on");
      });

      $("#pTitle").textContent = p.title;
      $("#crumbArea").textContent = areaName(p.area);
      $("#pMeta").textContent = typeName(p.type) + " · " + fmt(p.size) + " م² · " + areaName(p.area) + (p.created ? " · نُشر " + arDate(p.created) : "");
      $("#pPrice").textContent = fmt(p.price) + " ج.م";
      $("#pPpm").textContent = ppm(p) ? fmt(ppm(p)) + " جنيه للمتر" : "";
      if (p.demo) $("#demoBadge").hidden = false;
      if (p.status === "sold") $("#soldBadge").hidden = false;

      var rows = [
        ["النوع", typeName(p.type)],
        ["المساحة", fmt(p.size) + " م²"],
        ["الغرف", p.beds ? p.beds : "—"],
        ["الحمامات", p.baths ? p.baths : "—"],
        ["الدور", p.floor || "—"],
        ["التشطيب", p.finish || "—"],
        ["المنطقة", areaName(p.area)],
        ["الحالة", p.status === "sold" ? "اتباع" : "متاح"]
      ];
      $("#pSpecs").innerHTML = rows.map(function (r) { return "<div><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("");
      if (p.description) { $("#pDesc").textContent = p.description; } else { $("#descBlock").hidden = true; }

      var wa = $("#pWa"); wa.href = waLink(waPropText(p), waNumberFor(p));
      if (p.status === "sold") { wa.textContent = "اسأل عن عقار مشابه"; }

      $("#pShare").addEventListener("click", function () {
        var url = location.href;
        if (navigator.share) { navigator.share({ title: p.title, url: url }).catch(function () { }); return; }
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { $("#pShare").textContent = "تم النسخ ✓"; });
      });

      var sim = d.list.filter(function (x) { return x.id !== p.id && (x.area === p.area || x.type === p.type); }).slice(0, 4);
      renderGrid($("#similar"), sim, "مفيش عقارات مشابهة دلوقتي.");
    }).catch(function () {
      $("#propLoading").innerHTML = 'تعذر تحميل البيانات. <a href="properties.html">ارجع لكل العقارات</a>';
    });
  }

  /* ---------- المناطق ---------- */
  function initAreas() {
    applyConfig();
    loadData().then(function (d) {
      var rows = areaRows(d.list);
      var el = $("#areaGrid");
      if (!rows.length) { el.innerHTML = '<p class="empty">لسه مفيش إعلانات.</p>'; return; }
      el.innerHTML = rows.map(function (s) {
        return '<a class="area-card" href="area.html?a=' + encodeURIComponent(s.slug) + '">' +
          "<b>" + esc(s.name) + "</b>" +
          "<span>" + s.n + " إعلان</span>" +
          (s.aptPpm ? "<em>متوسط متر الشقق " + fmt(s.aptPpm) + " ج</em>" : "<em>لسه مفيش بيانات سعر</em>") +
          "</a>";
      }).join("");
    }).catch(function () { $("#areaGrid").innerHTML = '<p class="empty">تعذر تحميل البيانات.</p>'; });
  }

  function initArea() {
    applyConfig();
    var slug = new URLSearchParams(location.search).get("a");
    var name = areaName(slug);
    $("#areaTitle").textContent = "عقارات للبيع في " + name;
    $("#crumb").textContent = name;
    document.title = "عقارات للبيع في " + name + " | " + (CFG.siteName || "");
    loadData().then(function (d) {
      var items = d.list.filter(function (p) { return p.area === slug; }).sort(byNew);
      $("#areaSub").textContent = items.length ? items.length + " عقار معروض في " + name : "لسه مفيش إعلانات في " + name + ".";
      var rows = areaRows(d.list).filter(function (s) { return s.slug === slug; })[0];
      $("#areaStats").innerHTML = rows ? (
        '<div class="stat"><b>' + rows.n + "</b><span>إعلان</span></div>" +
        (rows.aptPpm ? '<div class="stat"><b>' + fmt(rows.aptPpm) + "</b><span>متوسط متر الشقق</span></div>" : "") +
        (rows.min ? '<div class="stat"><b>' + shortPrice(rows.min) + "</b><span>أقل سعر</span></div>" : "") +
        (rows.max ? '<div class="stat"><b>' + shortPrice(rows.max) + "</b><span>أعلى سعر</span></div>" : "")
      ) : "";
      renderGrid($("#areaGrid"), items, "مفيش عقارات في المنطقة دي دلوقتي.");
    }).catch(function () { $("#areaGrid").innerHTML = '<p class="empty">تعذر تحميل البيانات.</p>'; });
  }

  /* ---------- أسعار المتر ---------- */
  function initPrices() {
    applyConfig();
    loadData().then(function (d) {
      var rows = areaRows(d.list);
      $("#pricesTable").innerHTML = '<thead><tr><th>المنطقة</th><th>الإعلانات</th><th>متر الشقق</th><th>متر الأراضي</th><th>أقل سعر</th></tr></thead><tbody>' +
        (rows.length ? rows.map(function (s) {
          return "<tr><td>" + esc(s.name) + "</td><td>" + s.n + "</td><td>" + (s.aptPpm ? fmt(s.aptPpm) : "—") + "</td><td>" + (s.landPpm ? fmt(s.landPpm) : "—") + "</td><td>" + shortPrice(s.min) + "</td></tr>";
        }).join("") : '<tr><td colspan="5">لسه مفيش بيانات.</td></tr>') + "</tbody>";

      var apts = d.list.filter(function (p) { return p.type === "apartment" && ppm(p); });
      var groups = {};
      apts.forEach(function (p) { (groups[p.area] = groups[p.area] || []).push(p); });
      var keys = Object.keys(groups);
      $("#pricesApartments").innerHTML = '<thead><tr><th>المنطقة</th><th>عدد الشقق</th><th>متوسط المتر</th><th>متوسط سعر الشقة</th><th>أرخص شقة</th></tr></thead><tbody>' +
        (keys.length ? keys.map(function (k) {
          var g = groups[k], sumM = 0, sumP = 0, min = Infinity;
          g.forEach(function (p) { sumM += ppm(p); sumP += p.price; if (p.price < min) min = p.price; });
          return "<tr><td>" + esc(areaName(k)) + "</td><td>" + g.length + "</td><td>" + fmt(Math.round(sumM / g.length)) + "</td><td>" + shortPrice(Math.round(sumP / g.length)) + "</td><td>" + shortPrice(min) + "</td></tr>";
        }).join("") : '<tr><td colspan="5">لسه مفيش شقق معروضة.</td></tr>') + "</tbody>";
      $("#pricesNote").textContent = "آخر تحديث للبيانات: " + (d.updated || "—") + ". الأسعار المطلوبة من البائعين، مش أسعار بيع فعلية.";
    }).catch(function () { $("#pricesTable").innerHTML = '<tbody><tr><td>تعذر تحميل البيانات.</td></tr></tbody>'; });
  }

  function initContact() {
    applyConfig();
    var disp = CFG.whatsappDisplay || waNumber();
    var el = $("#cWa"); if (el) el.textContent = disp;
    var btn = $("#cWaBtn"); if (btn) btn.href = waLink("السلام عليكم، عايز أستفسر عن عقار");
  }

  window.AQ = {
    initHome: initHome, initList: initList, initProperty: initProperty,
    initAreas: initAreas, initArea: initArea, initPrices: initPrices, initContact: initContact,
    waLink: waLink, waNumberFor: waNumberFor, phoneDisplay: phoneDisplay, fmt: fmt, esc: esc, loadData: loadData, propUrl: propUrl, waPropText: waPropText,
    areaName: areaName, typeName: typeName, ppm: ppm, CFG: CFG
  };
})();
