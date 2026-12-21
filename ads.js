(() => {
  const WAIT = 4; // عدد ثواني الإعلان عند كل خسارة
  let count = 0;
  let open = false;

  window.showLossAd = (done) => {
    if (open) return;
    open = true;
    count++;

    const box = document.createElement("div");
    box.style.cssText =
      "position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.92);color:#fff;display:grid;place-items:center;font-family:system-ui,sans-serif;text-align:center;padding:16px";
    box.innerHTML = `
      <div style="background:#18181b;border:1px solid #3f3f46;border-radius:14px;padding:22px;max-width:340px;width:100%">
        <div style="font-size:12px;color:#a1a1aa">AD • خسارة #${count}</div>
        <div id="ad-slot" style="margin:12px 0;padding:18px;border:1px dashed #52525b;border-radius:10px;background:#09090b">
          <!-- ضع كود إعلان الشبكة هنا لاحقاً إذا أردت ربحاً حقيقياً -->
          <h3 style="margin:0 0 6px">إعلان سريع</h3>
          <p style="margin:0;font-size:12px;color:#a1a1aa">يظهر عند كل خسارة على الهاتف والكمبيوتر.</p>
        </div>
        <button id="closeAd" disabled style="width:100%;padding:12px;border:0;border-radius:8px;font-weight:700;background:#3f3f46;color:#d4d4d8;cursor:not-allowed">
          انتظر ${WAIT} ث
        </button>
      </div>`;
    document.body.appendChild(box);

    let s = WAIT;
    const btn = box.querySelector("#closeAd");
    const timer = setInterval(() => {
      s--;
      if (s > 0) {
        btn.textContent = `انتظر ${s} ث`;
      } else {
        clearInterval(timer);
        btn.disabled = false;
        btn.textContent = "متابعة";
        btn.style.background = "#22c55e";
        btn.style.color = "#000";
        btn.style.cursor = "pointer";
      }
    }, 1000);

    btn.onclick = () => {
      if (btn.disabled) return;
      clearInterval(timer);
      box.remove();
      open = false;
      if (typeof done === "function") done();
    };
  };
})();
