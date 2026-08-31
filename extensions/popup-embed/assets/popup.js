(function () {
  if (window.__EMAIL_POPUP_BOOTED__) return;
  window.__EMAIL_POPUP_BOOTED__ = true;

  if (window.Shopify && window.Shopify.designMode) return;

  var shop = window.__EMAIL_POPUP_SHOP__;
  var proxy = window.__EMAIL_POPUP_PROXY__ || "/apps/capture";
  var shopTz = window.__EMAIL_POPUP_TZ__ || "UTC";
  if (!shop) return;

  var STATE_KEY = "__ep_state";

  function loadState() {
    try {
      var raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          parsed.campaigns = parsed.campaigns || {};
          return parsed;
        }
      }
    } catch (e) {
      /* private browsing / blocked storage */
    }
    return { campaigns: {} };
  }

  function saveState(state) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (e) {
      /* private browsing / blocked storage */
    }
  }

  function shopCalendarDay(ms) {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: shopTz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(ms));
    } catch (e) {
      return new Date(ms).toISOString().slice(0, 10);
    }
  }

  function shouldCountUnique(campaignId) {
    var state = loadState();
    var row = state.campaigns[campaignId];
    if (!row || !row.lastSeenAt) return true;
    return shopCalendarDay(row.lastSeenAt) < shopCalendarDay(Date.now());
  }

  function markCampaignSeen(campaignId) {
    var state = loadState();
    state.campaigns[campaignId] = state.campaigns[campaignId] || {};
    state.campaigns[campaignId].lastSeenAt = Date.now();
    saveState(state);
  }

  function trackVisible(campaignId) {
    try {
      track(campaignId, "impression");
      if (shouldCountUnique(campaignId)) {
        track(campaignId, "unique");
      }
      markCampaignSeen(campaignId);
    } catch (e) {
      /* never break the storefront */
    }
  }

  function onPopupPainted(overlay, campaignId) {
    var sent = false;
    function fire() {
      if (sent) return;
      sent = true;
      trackVisible(campaignId);
    }
    requestAnimationFrame(function () {
      try {
        if (typeof IntersectionObserver === "undefined") {
          fire();
          return;
        }
        var observer = new IntersectionObserver(
          function (entries) {
            for (var i = 0; i < entries.length; i++) {
              if (entries[i].isIntersecting) {
                observer.disconnect();
                fire();
                return;
              }
            }
          },
          { threshold: 0.01 },
        );
        observer.observe(overlay);
        setTimeout(fire, 1000);
      } catch (e) {
        fire();
      }
    });
  }

  function seenKey(id) {
    return "email_popup_seen_" + id;
  }

  function wasSeen(id, days) {
    try {
      var raw = localStorage.getItem(seenKey(id));
      if (!raw) return false;
      var ts = Number(raw);
      if (!ts) return false;
      return Date.now() - ts < days * 86400000;
    } catch (e) {
      return false;
    }
  }

  function markSeen(id) {
    try {
      localStorage.setItem(seenKey(id), String(Date.now()));
    } catch (e) {
      /* private browsing / blocked storage */
    }
  }

  function track(campaignId, event) {
    fetch(proxy + "/track?shop=" + encodeURIComponent(shop), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId: campaignId, event: event }),
      keepalive: true,
    }).catch(function () {});
  }

  function css(config) {
    var d = config.design || {};
    return (
      ".ac-overlay{position:fixed;inset:0;background:" +
      (d.overlay || "rgba(0,0,0,.45)") +
      ";z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px}" +
      ".ac-card{width:min(440px,100%);background:" +
      (d.background || "#fff") +
      ";color:" +
      (d.text || "#111") +
      ";border-radius:16px;padding:28px 24px 24px;position:relative;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.25)}" +
      ".ac-close{position:absolute;top:10px;right:12px;border:0;background:transparent;color:inherit;font-size:22px;cursor:pointer;line-height:1}" +
      ".ac-h{margin:0 0 8px;font-size:24px;line-height:1.2}" +
      ".ac-p{margin:0 0 18px;opacity:.8;font-size:15px;line-height:1.45}" +
      ".ac-field{width:100%;box-sizing:border-box;margin:0 0 10px;padding:12px 14px;border:1px solid rgba(0,0,0,.15);border-radius:10px;font-size:15px}" +
      ".ac-btn{width:100%;border:0;border-radius:10px;padding:13px 16px;font-size:16px;font-weight:700;cursor:pointer;background:" +
      (d.accent || "#111") +
      ";color:#fff}" +
      ".ac-err{color:#b42318;font-size:13px;margin:0 0 10px}" +
      ".ac-ok{font-size:16px;line-height:1.5}" +
      ".ac-wheel{width:120px;height:120px;margin:0 auto 16px;border-radius:50%;border:8px dashed " +
      (d.accent || "#f59e0b") +
      ";display:flex;align-items:center;justify-content:center;font-weight:800}"
    );
  }

  function render(campaign) {
    var config = campaign.config || {};
    var overlay = document.createElement("div");
    overlay.className = "ac-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");

    var style = document.createElement("style");
    style.textContent = css(config);
    overlay.appendChild(style);

    var card = document.createElement("div");
    card.className = "ac-card";

    var close = document.createElement("button");
    close.className = "ac-close";
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.textContent = "×";
    close.onclick = function () {
      overlay.remove();
      markSeen(campaign.id);
      track(campaign.id, "close");
    };

    var h = document.createElement("h2");
    h.className = "ac-h";
    h.textContent = config.headline || "Join the list";

    var p = document.createElement("p");
    p.className = "ac-p";
    p.textContent = config.subheadline || "";

    var form = document.createElement("form");
    var err = document.createElement("p");
    err.className = "ac-err";
    err.style.display = "none";

    if (config.collectEmail !== false) {
      var email = document.createElement("input");
      email.className = "ac-field";
      email.type = "email";
      email.name = "email";
      email.required = true;
      email.placeholder = "Email address";
      email.autocomplete = "email";
      form.appendChild(email);
    }
    if (config.collectSms) {
      var phone = document.createElement("input");
      phone.className = "ac-field";
      phone.type = "tel";
      phone.name = "phone";
      phone.placeholder = "Phone (optional)";
      phone.autocomplete = "tel";
      form.appendChild(phone);
    }

    var btn = document.createElement("button");
    btn.className = "ac-btn";
    btn.type = "submit";
    btn.textContent = config.buttonText || "Subscribe";

    form.appendChild(err);
    form.appendChild(btn);

    if ((campaign.name || "").toLowerCase().indexOf("gaming") !== -1 || (config.headline || "").toLowerCase().indexOf("spin") !== -1) {
      var wheel = document.createElement("div");
      wheel.className = "ac-wheel";
      wheel.textContent = "SPIN";
      card.appendChild(wheel);
    }

    form.onsubmit = function (e) {
      e.preventDefault();
      err.style.display = "none";
      btn.disabled = true;
      var fd = new FormData(form);
      fetch(proxy + "/capture?shop=" + encodeURIComponent(shop), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: campaign.id,
          email: fd.get("email"),
          phone: fd.get("phone"),
          emailConsent: true,
          smsConsent: Boolean(fd.get("phone")),
          pageUrl: location.href,
          referrer: document.referrer || "",
        }),
      })
        .then(function (res) {
          return res.json().then(function (json) {
            if (!res.ok) throw new Error(json.error || "Could not subscribe");
            return json;
          });
        })
        .then(function (json) {
          form.remove();
          p.remove();
          var ok = document.createElement("p");
          ok.className = "ac-ok";
          ok.textContent = json.successMessage || "You are in.";
          if (json.discountCode) {
            ok.textContent += " Code: " + json.discountCode;
          }
          card.appendChild(ok);
          markSeen(campaign.id);
        })
        .catch(function (error) {
          err.textContent = error.message || "Try again";
          err.style.display = "block";
          btn.disabled = false;
        });
    };

    card.appendChild(close);
    card.appendChild(h);
    card.appendChild(p);
    card.appendChild(form);
    overlay.appendChild(card);
    overlay.addEventListener("click", function (ev) {
      if (ev.target === overlay) close.click();
    });
    document.body.appendChild(overlay);
    try {
      onPopupPainted(overlay, campaign.id);
    } catch (e) {
      /* never break the storefront */
    }
    try {
      track(campaign.id, "open");
    } catch (e) {
      /* never break the storefront */
    }
  }

  function arm(campaign) {
    var config = campaign.config || {};
    var trigger = config.trigger || { type: "delay", delayMs: 4000 };
    var days = Number(config.frequencyDays || 7);
    if (wasSeen(campaign.id, days)) return;

    function show() {
      if (document.querySelector(".ac-overlay")) return;
      render(campaign);
    }

    if (trigger.type === "exit") {
      document.addEventListener(
        "mouseout",
        function (ev) {
          if (ev.clientY <= 0) show();
        },
        { once: true },
      );
      return;
    }

    if (trigger.type === "scroll") {
      var pct = Number(trigger.scrollPercent || 40);
      window.addEventListener("scroll", function onScroll() {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        if (max > 0 && window.scrollY / max >= pct / 100) {
          window.removeEventListener("scroll", onScroll);
          show();
        }
      });
      return;
    }

    setTimeout(show, Number(trigger.delayMs || 4000));
  }

  fetch(proxy + "/campaigns?shop=" + encodeURIComponent(shop), {
    headers: { Accept: "application/json" },
  })
    .then(function (res) {
      return res.json();
    })
    .then(function (data) {
      if (data && typeof data.timezone === "string" && data.timezone) {
        shopTz = data.timezone;
      }
      var campaigns = (data && data.campaigns) || [];
      if (!campaigns.length) return;
      arm(campaigns[0]);
    })
    .catch(function () {});
})();
