/* GENERATED from js/script.js by tools/build_en_js.py — do not edit by hand. */
/* Marakez website interactions: lead-capture modal, project mini-carousels,
   and the projects gallery (tabs + main stage + thumbs + lightbox).
   Rebuilt from scratch: the original site's JS wasn't present in the saved
   pages, only the markup/CSS hooks it used to drive (data-lead-open,
   .mkz-carousel, .mkzg-section, ...). */

(function () {
  "use strict";

  /* Leads are emailed through Resend by send-lead.php (site root, Hostinger).
     The Resend API key lives in resend-config.php on the server, never here. */
  var LEADS_ENDPOINT = "/send-lead.php";

  /* ---------------- Submit guard (all lead forms) ----------------
     Call after validation passes. Returns false if this form is already
     sending (double click / double Enter), otherwise locks the submit
     button and shows a "sending" state until the redirect happens. */
  function startSending(form) {
    if (form.getAttribute("data-sending") === "1") return false;
    form.setAttribute("data-sending", "1");
    var btn = form.querySelector("[type=submit]");
    if (btn) {
      btn.setAttribute("data-label", btn.innerHTML);
      btn.disabled = true;
      btn.classList.add("is-sending");
      btn.innerHTML = '<span class="send-spinner" aria-hidden="true"></span> Sending…';
    }
    return true;
  }

  function stopSending(form) {
    form.removeAttribute("data-sending");
    var btn = form.querySelector("[type=submit]");
    if (btn && btn.hasAttribute("data-label")) {
      btn.innerHTML = btn.getAttribute("data-label");
      btn.disabled = false;
      btn.classList.remove("is-sending");
    }
  }

  /* Back button can restore the page from cache with the button still
     locked — reset every form that was mid-send. */
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    document.querySelectorAll('form[data-sending="1"]').forEach(stopSending);
  });

  /* POST the lead to send-lead.php. On success go to the thank-you page (the
     GTM conversion fires there); on failure unlock the form and show an
     error so the visitor can retry and the lead isn't lost silently. */
  function sendLead(form, payload) {
    var errEl = form.querySelector(".lead-error");
    if (errEl) errEl.hidden = true;
    fetch(LEADS_ENDPOINT, { method: "POST", body: payload, headers: { "Accept": "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        try { sessionStorage.setItem("mkz_lead_submitted", "1"); } catch (e) {}
        window.location.href = "thank-you";
      })
      .catch(function () {
        stopSending(form);
        if (!errEl) {
          errEl = document.createElement("p");
          errEl.className = "lead-error";
          errEl.setAttribute("role", "alert");
          errEl.textContent = "Something went wrong while sending, please try again in a moment.";
          var btn = form.querySelector("[type=submit]");
          form.insertBefore(errEl, btn ? btn.nextSibling : null);
        }
        errEl.hidden = false;
      });
  }

  /* ---------------- Marketing attribution (gclid / utm_*) ----------------
     The lead email shows these, so we capture them from the URL
     the first time they appear and keep them in sessionStorage for the rest
     of the visit (in case the lead form is submitted from a later page). */
  function captureAttribution() {
    var params = new URLSearchParams(window.location.search);
    var keys = ["gclid", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"];
    var stored = {};
    try { stored = JSON.parse(sessionStorage.getItem("mkz_attribution") || "{}"); } catch (e) {}
    keys.forEach(function (key) {
      var value = params.get(key);
      if (value) stored[key] = value;
    });
    try { sessionStorage.setItem("mkz_attribution", JSON.stringify(stored)); } catch (e) {}
    return stored;
  }

  function getAttribution() {
    try { return JSON.parse(sessionStorage.getItem("mkz_attribution") || "{}"); } catch (e) { return {}; }
  }

  function resolveImageSrc(imgEl) {
    if (imgEl.src && !imgEl.src.startsWith("data:")) return imgEl.src;
    var bg = getComputedStyle(imgEl).backgroundImage;
    var match = /url\((['"]?)(.*?)\1\)/.exec(bg);
    return match ? match[2] : imgEl.src;
  }

  /* ---------------- Lead capture modal ---------------- */
  function initLeadModal() {
    var triggers = document.querySelectorAll("[data-lead-open]");
    if (!triggers.length) return;
    var LEAD_PROJECTS = (document.body.getAttribute("data-lead-projects") || "District 5|Crescent Walk|Ramla|Shams Soma").split("|");

    var overlay = document.createElement("div");
    overlay.className = "lf-overlay";
    overlay.setAttribute("role", "presentation");
    overlay.innerHTML =
      '<div class="lf-modal" role="dialog" aria-modal="true" aria-label="Price list">' +
        '<button type="button" class="lf-close" aria-label="Close">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
        '</button>' +
        '<span class="lf-badge">Price list</span>' +
        '<h2 class="lf-title">Get the price list</h2>' +
        '<p class="lf-context"></p>' +
        '<p class="lf-sub">Leave your details and we will send you the latest prices and payment plans within minutes.</p>' +
        '<form class="lf-form" novalidate>' +
          '<div class="lf-field">' +
            '<label class="lf-label" for="lf-name">Name <span class="lf-req">*</span></label>' +
            '<input class="lf-input" id="lf-name" name="name" type="text" placeholder="Your full name" autocomplete="name" required>' +
          '</div>' +
          '<div class="lf-field">' +
            '<label class="lf-label" for="lf-phone">Mobile number <span class="lf-req">*</span></label>' +
            '<input class="lf-input" id="lf-phone" name="phone" type="tel" placeholder="e.g. +20 100 123 4567" autocomplete="tel" required>' +
          '</div>' +
          '<div class="lf-field lf-field-project">' +
            '<label class="lf-label" for="lf-project">Project of interest <span class="lf-req">*</span></label>' +
            '<select class="lf-input lf-select" id="lf-project" name="project" required>' +
              '<option value="" disabled selected>Select a project</option>' +
              LEAD_PROJECTS.map(function (p) { return '<option value="' + p + '">' + p + '</option>'; }).join("") +
            '</select>' +
          '</div>' +
          '<div class="lf-optional-tag"><span>Optional details that help us recommend the right unit</span></div>' +
          '<div class="lf-row">' +
            '<div class="lf-field">' +
              '<label class="lf-label" for="lf-installment">Monthly installment</label>' +
              '<div class="lf-input-group"><span class="lf-unit">EGP</span><input class="lf-input" id="lf-installment" name="installment" type="text" inputmode="numeric" placeholder="50,000"></div>' +
            '</div>' +
            '<div class="lf-field">' +
              '<label class="lf-label" for="lf-downpayment">Available down payment</label>' +
              '<div class="lf-input-group"><span class="lf-unit">EGP</span><input class="lf-input" id="lf-downpayment" name="downpayment" type="text" inputmode="numeric" placeholder="1,000,000"></div>' +
            '</div>' +
          '</div>' +
          '<button class="lf-submit" type="submit">Get the price list</button>' +
          '<p class="lf-privacy">By submitting you agree to the <a href="privacy-policy">Privacy Policy</a>. Your data is safe and shared only with the relevant developer.</p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(overlay);

    var modal = overlay.querySelector(".lf-modal");
    var closeBtn = overlay.querySelector(".lf-close");
    var form = overlay.querySelector("form");
    var projectSelect = overlay.querySelector("#lf-project");
    var badgeEl = overlay.querySelector(".lf-badge");
    var titleEl = overlay.querySelector(".lf-title");
    var contextEl = overlay.querySelector(".lf-context");
    var subEl = overlay.querySelector(".lf-sub");
    var submitBtn = overlay.querySelector(".lf-submit");
    var defaults = { badge: badgeEl.textContent, title: titleEl.textContent, sub: subEl.textContent, submit: submitBtn.textContent };
    var currentUnit = "";
    var currentForm = "";
    var lastFocused = null;

    /* unit: set when opened from a unit-type card ([data-unit]) — switches the
       form to a short name + phone version; project and unit are still sent. */
    function open(projectName, unit) {
      lastFocused = document.activeElement;
      if (projectName) {
        var hasOption = Array.prototype.some.call(projectSelect.options, function (o) {
          return o.value === projectName;
        });
        projectSelect.value = hasOption ? projectName : "";
      } else {
        projectSelect.value = "";
      }
      var compact = !!(unit && projectSelect.value);
      currentUnit = compact ? unit : "";
      modal.classList.toggle("lf-compact", compact);
      badgeEl.textContent = compact ? "Prices & payment plans" : defaults.badge;
      titleEl.textContent = compact ? "Prices and payment plans" : defaults.title;
      contextEl.textContent = compact ? projectSelect.value + " · " + unit : "";
      subEl.textContent = compact ? "Leave your name and number and we will send you prices and payment plans within minutes." : defaults.sub;
      submitBtn.textContent = compact ? "Send me prices and payment plans" : defaults.submit;
      overlay.classList.remove("is-closing");
      overlay.classList.add("is-open");
      document.documentElement.style.overflow = "hidden";
      setTimeout(function () {
        overlay.querySelector("#lf-name").focus();
      }, 50);
    }

    function close() {
      overlay.classList.add("is-closing");
      document.documentElement.style.overflow = "";
      setTimeout(function () {
        overlay.classList.remove("is-open", "is-closing");
        if (lastFocused) lastFocused.focus();
      }, 260);
    }

    triggers.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var label = btn.getAttribute("aria-label") || "";
        var project = btn.getAttribute("data-project") || LEAD_PROJECTS.find(function (p) {
          return label.indexOf(p) !== -1;
        });
        currentForm = btn.getAttribute("data-form") || "";
        open(project, btn.getAttribute("data-unit") || "");
      });
    });

    closeBtn.addEventListener("click", close);
    overlay.addEventListener("click", function (e) {
      if (e.target === overlay) close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && overlay.classList.contains("is-open")) close();
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      if (!startSending(form)) return;

      var attribution = getAttribution();
      var payload = new URLSearchParams({
        name: form.name.value.trim(),
        phone: form.phone.value.trim(),
        project: form.project.value,
        unitType: currentUnit,
        downPayment: form.downpayment.value.trim(),
        installment: form.installment.value.trim(),
        gclid: attribution.gclid || "",
        utmSource: attribution.utm_source || "",
        utmMedium: attribution.utm_medium || "",
        utmCampaign: attribution.utm_campaign || "",
        utmTerm: attribution.utm_term || "",
        utmContent: attribution.utm_content || "",
        pageUrl: window.location.href,
        language: "en",
        formType: (currentForm ? currentForm + "_" : currentUnit ? "unit_card_" : "lead_form_") + currentPageKey()
      });

      sendLead(form, payload);
    });
  }

  /* ---------------- Project mini-carousels (.mkz-carousel) ---------------- */
  function initMiniCarousels() {
    document.querySelectorAll(".mkz-carousel").forEach(function (carousel) {
      var track = carousel.querySelector(".mkz-slides");
      var slides = Array.prototype.slice.call(carousel.querySelectorAll(".mkz-slide"));
      var dots = Array.prototype.slice.call(carousel.querySelectorAll(".mkz-dot"));
      var prevBtn = carousel.querySelector(".mkz-prev");
      var nextBtn = carousel.querySelector(".mkz-next");
      if (!track || slides.length < 2) return;

      var current = Math.max(0, dots.findIndex(function (d) { return d.classList.contains("is-active"); }));
      var autoplayMs = parseInt(carousel.dataset.autoplay, 10) || 0;
      var timer = null;

      function render() {
        track.style.transform = "translateX(-" + current * 100 + "%)";
        dots.forEach(function (d, i) { d.classList.toggle("is-active", i === current); });
      }

      function goTo(index) {
        current = (index + slides.length) % slides.length;
        render();
      }

      function next() { goTo(current + 1); }
      function prev() { goTo(current - 1); }

      function startAutoplay() {
        if (!autoplayMs) return;
        stopAutoplay();
        timer = setInterval(next, autoplayMs);
      }
      function stopAutoplay() {
        if (timer) clearInterval(timer);
        timer = null;
      }

      if (nextBtn) nextBtn.addEventListener("click", function () { next(); startAutoplay(); });
      if (prevBtn) prevBtn.addEventListener("click", function () { prev(); startAutoplay(); });
      dots.forEach(function (dot, i) {
        dot.addEventListener("click", function () { goTo(i); startAutoplay(); });
      });

      carousel.addEventListener("mouseenter", stopAutoplay);
      carousel.addEventListener("mouseleave", startAutoplay);

      var touchStartX = null;
      carousel.addEventListener("touchstart", function (e) {
        touchStartX = e.touches[0].clientX;
        stopAutoplay();
      }, { passive: true });
      carousel.addEventListener("touchend", function (e) {
        if (touchStartX === null) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(dx) > 40) {
          if (dx < 0) next(); else prev();
        }
        touchStartX = null;
        startAutoplay();
      });

      render();
      startAutoplay();
    });
  }

  /* ---------------- Projects gallery (.mkzg-section) ---------------- */
  function initGallery() {
    var section = document.querySelector(".mkzg-section");
    if (!section) return;

    var tabs = Array.prototype.slice.call(section.querySelectorAll(".mkzg-tab"));
    var thumbs = Array.prototype.slice.call(section.querySelectorAll(".mkzg-thumb"));
    var mainImg = section.querySelector(".mkzg-main");
    var prevBtn = section.querySelector(".mkzg-prev");
    var nextBtn = section.querySelector(".mkzg-next");
    var curEl = section.querySelector(".mkzg-cur");
    var totalEl = section.querySelector(".mkzg-total");
    var expandBtn = section.querySelector(".mkzg-expand");
    var stage = section.querySelector(".mkzg-stage");
    if (!thumbs.length || !mainImg) return;

    var items = thumbs.map(function (thumb) {
      var img = thumb.querySelector("img");
      return { src: resolveImageSrc(img), alt: img.alt, thumb: thumb };
    });

    var visibleIndexes = items.map(function (_, i) { return i; });
    var current = 0;

    function applyFilter(project) {
      visibleIndexes = [];
      items.forEach(function (item, i) {
        var show = project === "All" || item.alt === project;
        item.thumb.style.display = show ? "" : "none";
        if (show) visibleIndexes.push(i);
      });
      showItem(visibleIndexes[0] || 0);
    }

    function showItem(index) {
      current = index;
      var item = items[current];
      mainImg.src = item.src;
      mainImg.alt = item.alt;
      thumbs.forEach(function (t, i) { t.classList.toggle("is-active", i === current); });
      if (curEl) curEl.textContent = String(visibleIndexes.indexOf(current) + 1);
      if (totalEl) totalEl.textContent = String(visibleIndexes.length);
    }

    function step(dir) {
      var pos = visibleIndexes.indexOf(current);
      var nextPos = (pos + dir + visibleIndexes.length) % visibleIndexes.length;
      showItem(visibleIndexes[nextPos]);
    }

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        tabs.forEach(function (t) { t.classList.remove("is-active"); });
        tab.classList.add("is-active");
        applyFilter(tab.textContent.trim());
      });
    });

    thumbs.forEach(function (thumb, i) {
      thumb.addEventListener("click", function () { showItem(i); });
    });

    if (prevBtn) prevBtn.addEventListener("click", function () { step(-1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { step(1); });

    if (stage) {
      var touchStartX = null;
      stage.addEventListener("touchstart", function (e) { touchStartX = e.touches[0].clientX; }, { passive: true });
      stage.addEventListener("touchend", function (e) {
        if (touchStartX === null) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
        touchStartX = null;
      });
    }

    /* Lightbox */
    var lb = section.querySelector(".mkzg-lb") || (function () {
      var el = document.querySelector(".mkzg-lb");
      return el;
    })();
    if (lb) {
      lb.innerHTML =
        '<div class="mkzg-lb-stage">' +
          '<button type="button" class="mkzg-lb-close" aria-label="Close">' +
            '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
          '</button>' +
          '<button type="button" class="mkzg-lb-nav mkzg-lb-prev" aria-label="Previous"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg></button>' +
          '<img class="mkzg-lb-img" alt="">' +
          '<button type="button" class="mkzg-lb-nav mkzg-lb-next" aria-label="Next"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></button>' +
          '<span class="mkzg-lb-counter"></span>' +
        '</div>';

      var lbImg = lb.querySelector(".mkzg-lb-img");
      var lbCounter = lb.querySelector(".mkzg-lb-counter");
      var lbClose = lb.querySelector(".mkzg-lb-close");
      var lbPrev = lb.querySelector(".mkzg-lb-prev");
      var lbNext = lb.querySelector(".mkzg-lb-next");

      function syncLightbox() {
        var item = items[current];
        lbImg.src = item.src;
        lbImg.alt = item.alt;
        lbCounter.textContent = (visibleIndexes.indexOf(current) + 1) + " / " + visibleIndexes.length;
      }

      function openLightbox() {
        syncLightbox();
        lb.classList.remove("is-closing");
        lb.classList.add("is-open");
        document.documentElement.style.overflow = "hidden";
      }
      function closeLightbox() {
        lb.classList.add("is-closing");
        document.documentElement.style.overflow = "";
        setTimeout(function () { lb.classList.remove("is-open", "is-closing"); }, 220);
      }

      mainImg.style.cursor = "zoom-in";
      mainImg.addEventListener("click", openLightbox);
      if (expandBtn) expandBtn.addEventListener("click", openLightbox);

      lbClose.addEventListener("click", closeLightbox);
      lb.addEventListener("click", function (e) { if (e.target === lb) closeLightbox(); });
      lbPrev.addEventListener("click", function () { step(-1); syncLightbox(); });
      lbNext.addEventListener("click", function () { step(1); syncLightbox(); });

      document.addEventListener("keydown", function (e) {
        if (!lb.classList.contains("is-open")) return;
        if (e.key === "Escape") closeLightbox();
        if (e.key === "ArrowLeft") { step(-1); syncLightbox(); }
        if (e.key === "ArrowRight") { step(1); syncLightbox(); }
      });

      var lbTouchStartX = null;
      lb.addEventListener("touchstart", function (e) { lbTouchStartX = e.touches[0].clientX; }, { passive: true });
      lb.addEventListener("touchend", function (e) {
        if (lbTouchStartX === null) return;
        var dx = e.changedTouches[0].clientX - lbTouchStartX;
        if (Math.abs(dx) > 40) { step(dx < 0 ? 1 : -1); syncLightbox(); }
        lbTouchStartX = null;
      });
    }

    showItem(0);
  }

  /* ---------------- Cookie / privacy notice ----------------
     Informational only (no tracking is tied to it). Shows once per
     browser session: dismissing it (X or "OK") hides it for the rest
     of this session, and it shows again on the next new session (new
     tab/window), auto-hiding on its own after a while either way. */
  function initCookieBanner() {
    if (sessionStorage.getItem("mkz_cookie_notice_dismissed") === "1") return;

    var banner = document.createElement("div");
    banner.className = "ck-banner";
    banner.dir = "rtl";
    banner.lang = "ar";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-label", "Cookie notice");
    banner.innerHTML =
      '<span class="ck-icon" aria-hidden="true">🍪</span>' +
      '<p class="ck-text">We use cookies to improve your experience and measure site performance. <a class="ck-link" href="privacy-policy">Privacy Policy</a></p>' +
      '<button type="button" class="ck-accept">OK</button>' +
      '<button type="button" class="ck-close" aria-label="Close">' +
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
      '</button>';
    document.body.appendChild(banner);

    var autoHideTimer = setTimeout(dismiss, 10000);

    function dismiss() {
      clearTimeout(autoHideTimer);
      banner.classList.add("is-hiding");
      sessionStorage.setItem("mkz_cookie_notice_dismissed", "1");
      setTimeout(function () { banner.remove(); }, 260);
    }

    banner.querySelector(".ck-accept").addEventListener("click", dismiss);
    banner.querySelector(".ck-close").addEventListener("click", dismiss);

    requestAnimationFrame(function () { banner.classList.add("is-visible"); });
  }

  /* ---------------- Scroll-triggered quick-capture popup ----------------
     Shows after the visitor scrolls halfway down the page, offering to
     send current offers in exchange for name + phone. Unlike
     the main lead modal it can reappear (with a cooldown) if dismissed,
     but stops for good once a lead is submitted anywhere on the page. */
  /* Scroll-popup copy per page (key = page URL without .html). The project is
     also sent with the lead. Pages not listed fall back to POPUP_DEFAULT. */
  var POPUP_PAGES = {
    "district-5": { project: "District 5", title: "Your ready-to-move apartment in the heart of New Cairo", sub: "We will send you District 5 prices and payment plans" },
    "crescent-walk": { project: "Crescent Walk", title: "Apartments and villas in the heart of the 6th Settlement", sub: "We will send you Crescent Walk prices and payment plans" },
    "ramla": { project: "Ramla", title: "Your fully finished home on the Ras El Hekma coast", sub: "We will send you Ramla prices and payment plans" },
    "shams-soma": { project: "Shams Soma", title: "Reserve early at Shams Soma on the Red Sea", sub: "We will send you unit details and payment plans" },
  };
  var POPUP_DEFAULT = { project: "", title: "Get the current offers", sub: "" };

  function currentPageKey() {
    var slug = window.location.pathname.split("/").pop().replace(/\.html$/, "");
    return slug || "index";
  }

  function initQuickPopup() {
    var SCROLL_THRESHOLD = 0.5;
    var COOLDOWN_MS = 45000;
    var PHONE_RE = /^\+?\d{8,15}$/;

    if (document.body.hasAttribute("data-no-popup")) return;
    if (sessionStorage.getItem("mkz_lead_submitted") === "1") return;

    var nextEligibleAt = 0;
    var visible = false;

    var offerEls = document.querySelectorAll(".mkz-offer-text");
    var offerText = offerEls.length === 1 ? offerEls[0].textContent.trim() : "";
    var pageKey = currentPageKey();
    var copy = POPUP_PAGES[pageKey] || POPUP_DEFAULT;

    var overlay = document.createElement("div");
    overlay.className = "qp-overlay";
    overlay.innerHTML =
      '<div class="qp-popup" role="dialog" aria-modal="true" aria-label="Get the current offers">' +
        '<button type="button" class="qp-close" aria-label="Close">' +
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
        '</button>' +
        (offerText ? '<span class="qp-offer">' + offerText + '</span>' : '') +
        '<p class="qp-title">' + copy.title + '</p>' +
        (copy.sub ? '<p class="qp-sub">' + copy.sub + '</p>' : '') +
        '<form class="qp-form" novalidate>' +
          '<div class="qp-row">' +
            '<input class="qp-input" name="name" type="text" placeholder="Name" autocomplete="name" required>' +
            '<input class="qp-input" name="phone" type="tel" placeholder="Mobile number" autocomplete="tel" required>' +
          '</div>' +
          '<button type="submit" class="qp-submit">Send me the offers</button>' +
          '<p class="qp-note">By submitting you agree to the <a href="privacy-policy">Privacy Policy</a></p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(overlay);

    var form = overlay.querySelector(".qp-form");
    var phoneInput = form.phone;

    function show() {
      if (visible) return;
      visible = true;
      overlay.classList.remove("is-hiding");
      overlay.classList.add("is-visible");
    }

    function hide() {
      visible = false;
      nextEligibleAt = Date.now() + COOLDOWN_MS;
      overlay.classList.add("is-hiding");
      setTimeout(function () { overlay.classList.remove("is-visible", "is-hiding"); }, 260);
    }

    overlay.querySelector(".qp-close").addEventListener("click", hide);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) hide(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && overlay.classList.contains("is-visible")) hide();
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = form.name.value.trim();
      var phone = phoneInput.value.trim().replace(/[\s-]/g, "");
      if (!name) { form.name.focus(); return; }
      if (!PHONE_RE.test(phone)) {
        phoneInput.setCustomValidity("Please enter a valid phone number, including the country code if you are outside Egypt");
        phoneInput.reportValidity();
        return;
      }
      phoneInput.setCustomValidity("");
      if (!startSending(form)) return;

      var attribution = getAttribution();
      var payload = new URLSearchParams({
        name: name,
        phone: phone,
        project: copy.project,
        downPayment: "",
        installment: "",
        gclid: attribution.gclid || "",
        utmSource: attribution.utm_source || "",
        utmMedium: attribution.utm_medium || "",
        utmCampaign: attribution.utm_campaign || "",
        utmTerm: attribution.utm_term || "",
        utmContent: attribution.utm_content || "",
        pageUrl: window.location.href,
        language: "en",
        formType: "scroll_popup_" + pageKey
      });

      sendLead(form, payload);
    });

    window.addEventListener("scroll", function () {
      if (sessionStorage.getItem("mkz_lead_submitted") === "1") return;
      if (visible || Date.now() < nextEligibleAt) return;
      var doc = document.documentElement;
      var scrolled = (window.scrollY + window.innerHeight) / doc.scrollHeight;
      if (scrolled >= SCROLL_THRESHOLD) show();
    }, { passive: true });
  }

  /* ---------------- Floating lead-form button ----------------
     Only on pages whose <body> has data-float-form. Appears once the visitor
     scrolls past the hero and opens the lead modal. Must run before
     initLeadModal so it is picked up as a trigger. */
  function initFloatingForm() {
    if (!document.body.hasAttribute("data-float-form")) return;

    var project = (POPUP_PAGES[currentPageKey()] || POPUP_DEFAULT).project;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fc-form";
    btn.setAttribute("data-lead-open", "");
    btn.setAttribute("data-form", "floating");
    if (project) btn.setAttribute("data-project", project);
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="8" y1="13" x2="16" y2="13"></line><line x1="8" y1="17" x2="13" y2="17"></line></svg>' +
      '<span>Get prices</span>';
    document.body.appendChild(btn);

    var hero = document.querySelector(".hr-hero");
    function update() {
      var threshold = hero ? hero.offsetTop + hero.offsetHeight * 0.6 : 300;
      btn.classList.toggle("is-visible", window.scrollY > threshold);
    }
    window.addEventListener("scroll", update, { passive: true });
    update();
  }

  /* ---------------- Payment-plan teaser ([data-pay-calc]) ----------------
     Built from the page's own unit cards (.mkzu-card name + start price), so
     it follows the cards when prices change. Shows the minimum down payment;
     the installment is deliberately left hidden (it depends on the down
     payment chosen) — the CTA asks for the full plan via the short lead form.
     Must run before initLeadModal so its CTA is picked up as a trigger. */
  function initPayCalc() {
    var box = document.querySelector("[data-pay-calc]");
    if (!box) return;

    var units = Array.prototype.map.call(document.querySelectorAll(".mkzu-card"), function (card) {
      var nameEl = card.querySelector(".mkzu-name");
      var priceEl = card.querySelector(".mkzu-price-num");
      var cta = card.querySelector("[data-lead-open]");
      return {
        name: nameEl ? nameEl.textContent.trim() : "",
        price: priceEl ? parseInt(priceEl.textContent.replace(/[^\d]/g, ""), 10) : 0,
        label: cta ? cta.getAttribute("aria-label") || "" : ""
      };
    }).filter(function (u) { return u.name && u.price; });
    if (!units.length) return;

    /* Payment plans: data-plans (JSON list) when a page has more than one,
       otherwise a single plan from data-down-pct / data-years. The first
       plan is selected by default. "hot" plans get the highlighted style. */
    var plans;
    try { plans = JSON.parse(box.getAttribute("data-plans") || "null"); } catch (e) { plans = null; }
    if (!plans || !plans.length) {
      plans = [{ down: parseFloat(box.getAttribute("data-down-pct")) || 5, years: box.getAttribute("data-years") || "" }];
    }
    var LOCK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 018 0v4"></path></svg>';
    function fmt(n) { return Math.round(n).toLocaleString("en-US"); }

    box.innerHTML =
      '<div class="pc-card">' +
        '<div class="pc-head">' +
          '<span class="pc-eyebrow">Payment plan</span>' +
          '<h2 class="pc-title"></h2>' +
          '<p class="pc-sub">' + (units.length > 1 ? 'Pick a unit type to see the starting down payment' : 'See the starting down payment') + '</p>' +
        '</div>' +
        (plans.length > 1 ? '<div class="pc-plans" role="tablist" aria-label="Payment plan">' + plans.map(function (p, i) {
          return '<button type="button" class="pc-plan' + (p.hot ? ' pc-plan--hot' : '') + '" role="tab" data-p="' + i + '">' +
            '<b>' + p.label + '</b><span>' + p.down + '% down — ' + p.years + ' years</span></button>';
        }).join("") + '</div>' : '') +
        (units.length > 1 ? '<div class="pc-tabs" role="tablist" aria-label="Unit type">' + units.map(function (u, i) {
          return '<button type="button" class="pc-tab" role="tab" data-i="' + i + '">' + u.name + '</button>';
        }).join("") + '</div>' : '') +
        '<div class="pc-rows">' +
          '<div class="pc-row"><span>Price from</span><strong class="pc-price"></strong></div>' +
          '<div class="pc-row pc-row--hi"><span class="pc-down-lbl"></span><strong class="pc-down"></strong></div>' +
          '<div class="pc-row pc-row--locked"><span class="pc-inst-lbl"></span>' +
            '<strong><i class="pc-blur" aria-hidden="true">000,000</i> EGP' + LOCK + '</strong></div>' +
          '<p class="pc-note">The installment depends on your down payment and the plan length</p>' +
        '</div>' +
        '<button type="button" class="pc-cta" data-lead-open data-form="calculator">Request the full payment plan</button>' +
        '<p class="pc-foot">Figures are indicative and subject to change by the developer</p>' +
      '</div>';

    var titleEl = box.querySelector(".pc-title");
    var priceEl = box.querySelector(".pc-price");
    var downLbl = box.querySelector(".pc-down-lbl");
    var downEl = box.querySelector(".pc-down");
    var instLbl = box.querySelector(".pc-inst-lbl");
    var cta = box.querySelector(".pc-cta");
    var curUnit = 0, curPlan = 0;

    function mark(selector, attr, idx) {
      Array.prototype.forEach.call(box.querySelectorAll(selector), function (t) {
        var on = +t.getAttribute(attr) === idx;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-selected", on);
      });
    }

    function render() {
      var u = units[curUnit], p = plans[curPlan];
      titleEl.textContent = p.title || "Start with the lowest down payment";
      priceEl.textContent = "EGP " + fmt(u.price);
      downLbl.textContent = "Down payment (" + p.down + "%) from";
      downEl.textContent = "EGP " + fmt(u.price * p.down / 100);
      instLbl.textContent = "Installment" + (p.years ? " over " + p.years + " years" : "");
      // The plan travels with the unit type so sales sees it in the lead email
      cta.setAttribute("data-unit", u.name + (p.label ? " — " + p.label : ""));
      cta.setAttribute("aria-label", u.label || "Request the payment plan");
      mark(".pc-tab", "data-i", curUnit);
      mark(".pc-plan", "data-p", curPlan);
    }

    box.addEventListener("click", function (e) {
      var tab = e.target.closest(".pc-tab");
      var plan = e.target.closest(".pc-plan");
      if (tab) { curUnit = +tab.getAttribute("data-i"); render(); }
      if (plan) { curPlan = +plan.getAttribute("data-p"); render(); }
    });
    render();
  }

  /* ---------------- Inline lead form (form[data-inline-lead]) ----------------
     A form placed directly in the page (e.g. the ORA hub's budget form)
     instead of the modal. Sends the same fields to the same endpoint. */
  function initInlineLeadForms() {
    var PHONE_RE = /^\+?\d{8,15}$/;
    document.querySelectorAll("form[data-inline-lead]").forEach(function (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var name = form.name.value.trim();
        var phoneInput = form.phone;
        var phone = phoneInput.value.trim().replace(/[\s-]/g, "");
        if (!name) { form.name.focus(); return; }
        if (!PHONE_RE.test(phone)) {
          phoneInput.setCustomValidity("Please enter a valid phone number, including the country code if you are outside Egypt");
          phoneInput.reportValidity();
          return;
        }
        phoneInput.setCustomValidity("");

        var attribution = getAttribution();
        var payload = new URLSearchParams({
          name: name,
          phone: phone,
          project: form.project ? form.project.value : "",
          downPayment: form.downpayment ? form.downpayment.value.trim() : "",
          installment: form.installment ? form.installment.value.trim() : "",
          gclid: attribution.gclid || "",
          utmSource: attribution.utm_source || "",
          utmMedium: attribution.utm_medium || "",
          utmCampaign: attribution.utm_campaign || "",
          utmTerm: attribution.utm_term || "",
          utmContent: attribution.utm_content || "",
          pageUrl: window.location.href,
        language: "en",
          formType: "inline_form_" + currentPageKey()
        });

        if (!startSending(form)) return;
        sendLead(form, payload);
      });
      form.phone.addEventListener("input", function () { form.phone.setCustomValidity(""); });
    });
  }

  captureAttribution();

  document.addEventListener("DOMContentLoaded", function () {
    initPayCalc();
    initFloatingForm();
    initLeadModal();
    initMiniCarousels();
    initGallery();
    initCookieBanner();
    initQuickPopup();
    initInlineLeadForms();
  });
})();
