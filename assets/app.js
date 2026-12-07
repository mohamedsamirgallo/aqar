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
    try { return d.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return String(iso); }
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
    var meta = [typeName(p.type), fmt(p.size) + "\u00A0م²"];
    if (p.beds) meta.push(p.beds + "\u00A0غرف");
    meta.push(areaName(p.area));
    return '<a class="card" href="property.html?id=' + encodeURIComponent(p.id) + '">' +
      '<div class="card-img">' +
      (img ? '<img src="' + esc(img) + '" alt="' + esc(p.title) + '" loading="lazy" decoding="async" width="800" height="500">' : '<div class="no-img">بدون صورة</div>') +
      badges + '</div>' +
      '<div class="card-body"><h3>' + esc(p.title) + '</h3>' +
      '<p class="meta">' + meta.join(' · ') + '</p>' +
      '<p class="card-price">' + fmt(p.price) + ' ج.م' + (ppm(p) ? '<span>' + fmt(ppm(p)) + '\u00A0ج/م²</span>' : '') + '</p>' +
      '</div></a>';
  }

  function renderGrid(el, items, emptyMsg) {
    if (!el) return;
    if (!items.length) { el.innerHTML = '<p class="empty">' + (emptyMsg || "مفيش عقارات مطابقة دلوقتي.") + "</p>"; return; }
    el.innerHTML = items.map(card).join("");
  }

  function byNew(a, b) { return String(b.created || "").localeCompare(String(a.created || "")); }

  function fillSelect(el, items, placeholder) {
    if (!el) return;
    el.innerHTML = '<option value="">' + placeholder + "</option>" + items.map(function (o) {
      return '<option value="' + esc(o.v) + '">' + esc(o.n) + "</option>";
    }).join("");
  }

  /* ---------- الصفحة الرئيسية ---------- */
  function initHome() {
    applyConfig();
    var cta = $("#ctaWa"); if (cta) cta.href = waLink("السلام عليكم، عندي عقار عايز أعرضه للبيع");
    loadData().then(function (d) {
      renderGrid($("#latestGrid"), d.list.slice().sort(byNew).slice(0, 6));
      var up = $("#updatedAt"); if (up && d.updated) up.textContent = "آخر تحديث: " + d.updated;
    }).catch(function () {
      $("#latestGrid").innerHTML = '<p class="empty">تعذر تحميل البيانات. جرّب تحديث الصفحة.</p>';
    });
  }

  /* ---------- صفحة العقارات ---------- */
  function initList() {
    applyConfig();
    var q = (new URLSearchParams(location.search).get("q") || "").trim();
    loadData().then(function (d) {
      var items = d.list.slice().sort(byNew);
      if (q) {
        var toks = norm(q).split(" ").filter(Boolean);
        items = items.filter(function (p) {
          var h = haystack(p);
          return toks.every(function (t) { return h.indexOf(t) >= 0; });
        });
        $("#listBar").hidden = false;
        $("#searchNote").textContent = "نتايج البحث عن «" + q + "»";
        document.title = "بحث: " + q + " | " + (CFG.siteName || "");
        var meta = document.querySelector('meta[name="description"]');
        if (meta) meta.setAttribute("content", "نتايج البحث عن " + q + " في عقارات سيدي سالم.");
      }
      renderGrid($("#listGrid"), items, q ? "مفيش نتايج عن «" + q + "». جرّب كلمة تانية أو امسح البحث." : "مفيش عقارات منشورة دلوقتي.");
      $("#resultCount").textContent = items.length ? items.length + (q ? " نتيجة" : " عقار معروض") : "";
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
      $("#pMeta").textContent = typeName(p.type) + " · " + fmt(p.size) + " م² · " + areaName(p.area);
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
      if (p.created) rows.push(["تاريخ النشر", arDate(p.created), true]);
      $("#pSpecs").innerHTML = rows.map(function (r) { return "<div" + (r[2] ? ' class="wide"' : "") + "><dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd></div>"; }).join("");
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

  function initContact() {
    applyConfig();
    var disp = CFG.whatsappDisplay || waNumber();
    var el = $("#cWa"); if (el) el.textContent = disp;
    var btn = $("#cWaBtn"); if (btn) btn.href = waLink("السلام عليكم، عايز أستفسر عن عقار");
    var call = $("#cCall"); if (call) call.href = "tel:+" + waNumber();
    var phone = $("#cWa"); if (phone) phone.href = "tel:+" + waNumber();
  }

  window.AQ = {
    initHome: initHome, initList: initList, initProperty: initProperty,
    initContact: initContact,
    waLink: waLink, waNumberFor: waNumberFor, phoneDisplay: phoneDisplay, fmt: fmt, esc: esc, loadData: loadData, propUrl: propUrl, waPropText: waPropText,
    areaName: areaName, typeName: typeName, ppm: ppm, CFG: CFG
  };
})();
