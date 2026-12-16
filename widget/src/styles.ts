// Lives inside the widget's Shadow DOM, so nothing here can leak into, or be broken by, the host site.
// Google Sans by default. A site can keep its own font with data-font="inherit" on the form's div.
export const css = /* css */ `
:host{all:initial;display:block;font-family:inherit;color-scheme:light}
/* The host element counts as focused while a field inside is; stop themes drawing an outline around the whole form. */
:host,:host(:focus),:host(:focus-within){outline:none!important;box-shadow:none!important}
*{box-sizing:border-box;min-width:0}
.cb{--brand:#0f766e;--brand-ink:#fff;--ink:#16211f;--muted:#5b6866;--line:#dfe5e3;--soft:#f4f7f6;--bad:#b42318;--good:#067647;--r:14px;
  container-type:inline-size;font:16px/1.5 var(--cb-font,'Google Sans',ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif);color:var(--ink);background:#fff;border:1px solid var(--line);border-radius:18px;overflow:clip;position:relative}
.cb *:focus-visible{outline:3px solid color-mix(in srgb,var(--brand) 45%,transparent);outline-offset:2px}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
.prog{display:flex;gap:6px;padding:18px 22px 0}
.prog span{flex:1;height:5px;border-radius:9px;background:var(--line);transition:background .3s}
.prog span.on{background:var(--brand)}
.stepname{padding:10px 22px 0;font-size:13px;color:var(--muted)}
.body{display:grid;grid-template-columns:minmax(0,1fr)}
.main{padding:8px 22px 28px}
h2{font-size:clamp(22px,4cqi,28px);line-height:1.15;margin:6px 0 18px;letter-spacing:-.01em;text-wrap:balance}
h3{font-size:15px;margin:26px 0 10px;font-weight:650}
.hint{font-size:14px;color:var(--muted);margin:-4px 0 12px}
label.f{display:block;font-size:14px;font-weight:600;margin:0 0 6px}
.inp{width:100%;height:48px;border:1.5px solid var(--line);border-radius:12px;padding:0 14px;background:#fff;font-size:16px}
textarea.inp{height:auto;min-height:84px;padding:12px 14px;resize:vertical}
.inp:focus{border-color:var(--brand);outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--brand) 18%,transparent)}
.inp.err{border-color:var(--bad)}
.err-t{color:var(--bad);font-size:13.5px;margin:6px 0 0}
.ok-t{color:var(--good);font-size:14px;margin:8px 0 0;display:flex;gap:6px;align-items:center;font-weight:600}
.row{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.postal{display:flex;gap:8px;max-width:420px}
.postal .inp{text-transform:uppercase;letter-spacing:.04em;flex:1 1 auto;min-width:0;width:auto}
.postal .btn{flex:0 0 auto}
.btn{height:48px;padding:0 22px;border-radius:12px;border:0;background:var(--brand);color:var(--brand-ink);font-weight:650;font-size:16px;white-space:nowrap}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.ghost{background:var(--soft);color:var(--ink)}
.cards{display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}
.card{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;text-align:left;width:100%;padding:14px 16px;border:1.5px solid var(--line);border-radius:var(--r);background:#fff;position:relative;transition:border-color .15s,box-shadow .15s}
.card:hover{border-color:color-mix(in srgb,var(--brand) 50%,var(--line))}
.card[aria-pressed=true]{border-color:var(--brand);box-shadow:0 0 0 1px var(--brand) inset;background:color-mix(in srgb,var(--brand) 5%,#fff)}
.card:disabled{opacity:.45;cursor:not-allowed}
.card b{display:block;font-size:16px}
.card small{display:block;color:var(--muted);font-size:13.5px;margin-top:2px}
.card .price{display:block;margin-top:auto;padding-top:8px;font-size:14px;font-weight:650;color:var(--brand)}
.card .badge{display:inline-block;align-self:flex-start;margin-top:6px;font-size:12.5px;font-weight:650;padding:2px 8px;border-radius:99px;background:color-mix(in srgb,var(--brand) 12%,#fff);color:var(--brand)}
.card .pop{position:absolute;top:-10px;right:12px;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--brand);color:var(--brand-ink)}
.seg{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px}
.seg .card{text-align:center;padding:11px 8px;align-items:center;justify-content:center}
.seg .card b{font-size:15px;line-height:1.25}
.counter{display:flex;align-items:center;justify-content:space-between;border:1.5px solid var(--line);border-radius:12px;padding:6px 6px 6px 14px;min-height:56px}
.counter .lab{font-weight:600}
.counter .lab small{display:block;font-weight:400;color:var(--muted);font-size:13px}
.counter .ctl{display:flex;align-items:center;gap:6px}
.counter output{min-width:58px;text-align:center;font-weight:650;font-variant-numeric:tabular-nums}
.round{width:44px;height:44px;border-radius:10px;border:0;background:var(--soft);font-size:22px;line-height:1;display:grid;place-items:center}
.round:disabled{opacity:.35;cursor:not-allowed}
.tiles{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}
.tile{border:1.5px solid var(--line);border-radius:var(--r);background:#fff;padding:14px 10px 12px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:4px;position:relative;color:var(--ink)}
.tile .ic{color:var(--brand);height:30px}
.tile span{font-size:14px;font-weight:600;line-height:1.25}
.tile em{font-style:normal;font-size:13.5px;color:var(--muted);font-variant-numeric:tabular-nums}
.tile[aria-pressed=true]{border-color:var(--brand);box-shadow:0 0 0 1px var(--brand) inset;background:color-mix(in srgb,var(--brand) 6%,#fff)}
.tile[aria-pressed=true] em{color:var(--brand);font-weight:650}
.tile .tick{position:absolute;top:8px;right:8px;width:22px;height:22px;border-radius:50%;background:var(--brand);color:#fff;display:none;place-items:center}
.tile[aria-pressed=true] .tick{display:grid}
.qty{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:2px}
.qty button{width:30px;height:30px;border-radius:8px;border:0;background:var(--soft);font-size:18px;line-height:1}
.check{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border:1.5px solid var(--line);border-radius:12px;cursor:pointer;margin-bottom:8px}
.check input{width:20px;height:20px;margin:2px 0 0;accent-color:var(--brand);flex:none}
.check b{font-weight:600;display:block}
.check small{color:var(--muted);font-size:13.5px}
.check .amt{margin-left:auto;font-weight:650;white-space:nowrap;font-variant-numeric:tabular-nums}
.cal{border:1.5px solid var(--line);border-radius:var(--r);padding:12px}
.cal-h{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
.cal-h b{font-size:16px}
.cal-h button{width:44px;height:44px;border:0;border-radius:10px;background:var(--soft);display:grid;place-items:center}
.cal-h button:disabled{opacity:.35;cursor:not-allowed}
.grid7{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center}
.grid7 .dow{font-size:12px;color:var(--muted);padding:4px 0}
.day{height:44px;border-radius:10px;border:0;background:transparent;font-variant-numeric:tabular-nums;font-weight:600}
.day.av{background:color-mix(in srgb,var(--brand) 9%,#fff);color:var(--ink)}
.day.av:hover{background:color-mix(in srgb,var(--brand) 18%,#fff)}
.day:disabled{color:#b4bdbb;font-weight:400;cursor:default}
.day[aria-pressed=true]{background:var(--brand);color:var(--brand-ink)}
.day.today{text-decoration:underline;text-underline-offset:4px}
.day{position:relative}
.day .off{position:absolute;left:0;right:0;bottom:2px;font-style:normal;font-size:9.5px;font-weight:700;color:#047857;line-height:1}
.day[aria-pressed=true] .off{color:var(--brand-ink)}
.day.wl{background:#f5f3ff;color:#6d28d9;font-weight:500}
.codebox{margin:16px 0 4px;max-width:420px}
.photo-cta{all:unset;box-sizing:border-box;cursor:pointer;display:flex;gap:12px;align-items:center;width:100%;margin-top:14px;padding:14px 16px;border:1.5px dashed color-mix(in srgb,var(--brand) 45%,#cbd5e1);border-radius:14px;background:color-mix(in srgb,var(--brand) 5%,#fff)}
.photo-cta:hover{border-color:var(--brand)}.photo-cta span{display:flex;flex-direction:column;gap:2px}.photo-cta small{color:var(--muted);font-size:13.5px}.photo-cta svg{color:var(--brand);flex:none}
.photo-box{margin-top:14px;padding:14px 16px;border:1px solid var(--line,#e5e7eb);border-radius:14px;background:#fff}
.thumbs{display:flex;flex-wrap:wrap;gap:8px}.thumb{position:relative;width:76px;height:76px;border-radius:10px;overflow:hidden;background:#f1f5f9}
.thumb img{width:100%;height:100%;object-fit:cover}.thumb button{position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;border:0;background:rgba(15,23,42,.7);color:#fff;cursor:pointer;line-height:20px;padding:0}
.thumb.add{display:grid;place-items:center;font-size:28px;color:var(--muted);cursor:pointer;border:1.5px dashed #cbd5e1;background:#fff}
.wins{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(180px,1fr))}
.win small.last{color:#b54708;font-weight:600}
.loading{color:var(--muted);font-size:14px;padding:18px 0}
.sum{border-top:1px solid var(--line);background:var(--soft);padding:20px 22px}
.sum h4{margin:0 0 10px;font-size:15px}
.sum .meta{display:grid;gap:6px;font-size:14px;color:var(--muted);margin-bottom:12px}
.sum .meta div{display:flex;gap:8px;align-items:center}
.ln{display:flex;justify-content:space-between;gap:12px;font-size:14px;padding:3px 0}
.ln span:last-child{font-variant-numeric:tabular-nums;white-space:nowrap}
.ln.disc span:last-child{color:var(--good)}
.tot{display:flex;justify-content:space-between;align-items:baseline;border-top:1px solid var(--line);margin-top:8px;padding-top:10px}
.tot b{font-size:15px}
.tot strong{font-size:26px;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.rec{font-size:13.5px;color:var(--muted);margin-top:4px}
.rec b{color:var(--ink)}
.nav{display:flex;gap:10px;justify-content:space-between;align-items:center;margin-top:28px}
.bar{position:sticky;bottom:0;display:flex;align-items:center;gap:12px;padding:12px 16px;background:#fff;border-top:1px solid var(--line);z-index:2}
.bar .t{flex:1;line-height:1.2}
.bar .t small{display:block;color:var(--muted);font-size:12.5px}
.bar .t strong{font-size:20px;font-variant-numeric:tabular-nums}
.bar .btn{padding:0 18px}
.link{border:0;background:none;color:var(--brand);font-weight:600;padding:0;text-decoration:underline;text-underline-offset:3px;font-size:14px}
.rev{border:1.5px solid var(--line);border-radius:var(--r);padding:4px 16px;margin-bottom:14px}
.rev div{display:flex;gap:12px;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--line);font-size:14.5px}
.rev div:last-child{border:0}
.rev dt{color:var(--muted);flex:none;width:96px}
.rev dd{margin:0;flex:1}
.pay{border:1.5px dashed var(--line);border-radius:var(--r);padding:14px 16px;margin:8px 0 14px;font-size:14px;display:flex;gap:10px;color:var(--muted)}
.pay b{color:var(--ink)}
.pay svg,.sum .meta svg,.ok-t svg{flex:none}
.notice{border-radius:12px;padding:12px 14px;font-size:14px;margin:12px 0;background:#fef3f2;color:var(--bad)}
.notice.info{background:color-mix(in srgb,var(--brand) 8%,#fff);color:var(--ink)}
.done{text-align:center;padding:36px 22px 40px;color:var(--brand)}
.done h2{color:var(--ink);margin-top:10px}
.done p{color:var(--muted);margin:0 auto 6px;max-width:440px}
.done .refbox{display:inline-block;margin:14px 0 18px;padding:10px 18px;border-radius:12px;background:var(--soft);color:var(--ink);font-weight:650;letter-spacing:.04em}
.done ol{text-align:left;max-width:420px;margin:12px auto 0;color:var(--ink);padding-left:22px}
.done li{margin:6px 0}
.demo{font-size:12.5px;color:#93370d;background:#fffaeb;border-bottom:1px solid #fedf89;padding:6px 22px}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.sumtoggle{display:none}
@container (min-width:640px){
  .cards.two{grid-template-columns:repeat(2,minmax(0,1fr))}
  .row.two{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@container (min-width:860px){
  .body{grid-template-columns:minmax(0,1fr) 300px}
  .sum{border-top:0;border-left:1px solid var(--line);position:sticky;top:0;align-self:start;min-height:100%}
  .bar{display:none}
  .cards.three{grid-template-columns:repeat(3,minmax(0,1fr))}
  .main{padding:8px 28px 32px}
}
@container (max-width:859px){
  .sum{display:none}
  .sum.open{display:block;position:sticky;bottom:72px;z-index:3;max-height:62vh;overflow:auto;border:1px solid var(--line);border-radius:16px 16px 0 0;box-shadow:0 -10px 30px rgba(16,24,40,.14);margin:0 8px}
  .nav .btn.next{display:none}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;
