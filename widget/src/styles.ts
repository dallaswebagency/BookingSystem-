// Lives inside the widget's Shadow DOM, so nothing here can leak into, or be broken by, the host site.
// Google Sans by default. A site can keep its own font with data-font="inherit" on the form's div.
export const css = /* css */ `
:host{all:initial;display:block;font-family:inherit;color-scheme:light}
/* The host element counts as focused while a field inside is; stop themes drawing an outline around the whole form. */
:host,:host(:focus),:host(:focus-within){outline:none!important;box-shadow:none!important}
*{box-sizing:border-box;min-width:0}
.cb{--brand:#0f766e;--brand-ink:#fff;--ink:#141a2b;--muted:#667085;--line:#e4e7ee;--soft:#f5f6fa;--bad:#b42318;--good:#067647;--r:16px;
  container-type:inline-size;font:16px/1.5 var(--cb-font,'Google Sans',ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif);color:var(--ink);background:#fff;border:1px solid var(--line);border-radius:24px;overflow:clip;position:relative;box-shadow:0 1px 2px rgba(16,24,40,.04),0 12px 32px -12px rgba(16,24,40,.10)}
.cb *:focus-visible{outline:3px solid color-mix(in srgb,var(--brand) 45%,transparent);outline-offset:2px}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
.rail{padding:22px 24px 6px}
.rail ol{list-style:none;margin:0;padding:0;display:flex;align-items:flex-start;gap:0}
.rail li{flex:1;position:relative;display:flex;justify-content:center}
.rail li:not(:last-child)::after{content:"";position:absolute;top:17px;left:calc(50% + 24px);right:calc(-50% + 24px);height:2px;border-radius:2px;background:var(--line)}
.rail li.r-done:not(:last-child)::after{background:var(--brand)}
.rail button,.rail .st{all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:7px;text-align:center;cursor:default}
.rail button{cursor:pointer}
.rail .dot{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-size:14px;font-weight:700;background:#fff;border:2px solid var(--line);color:var(--muted);transition:all .2s}
.rail .nm{font-size:12.5px;font-weight:600;color:var(--muted);line-height:1.2;max-width:110px}
.rail .r-done .dot{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
.rail .r-done .dot svg{width:16px;height:16px}
.rail .r-done button:hover .dot{box-shadow:0 0 0 5px color-mix(in srgb,var(--brand) 16%,transparent)}
.rail .r-now .dot{border-color:var(--brand);color:var(--brand);box-shadow:0 0 0 5px color-mix(in srgb,var(--brand) 14%,transparent)}
.rail .r-now .nm,.rail .r-done .nm{color:var(--ink)}
.qs{display:grid;gap:14px}
.q .inp{margin-top:0}
.seg.yn{max-width:260px;grid-template-columns:1fr 1fr}
.railm{display:none;margin:12px 0 0;font-size:13.5px;color:var(--muted)}
.railm b{color:var(--brand);font-weight:700;margin-right:6px}
.body{display:grid;grid-template-columns:minmax(0,1fr)}
.main{padding:14px 22px 28px}
h2{font-size:clamp(23px,4cqi,30px);line-height:1.15;margin:6px 0 6px;letter-spacing:-.02em;font-weight:750;text-wrap:balance}
.lede{margin:0 0 22px;color:var(--muted);font-size:15px}
h3{font-size:13px;margin:28px 0 12px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.hint{font-size:14px;color:var(--muted);margin:-4px 0 12px}
label.f{display:block;font-size:14px;font-weight:600;margin:0 0 6px}
.inp{width:100%;height:50px;border:1.5px solid var(--line);border-radius:14px;padding:0 16px;background:var(--soft);font-size:16px;transition:border-color .15s,background .15s}
.inp:hover{border-color:#cfd4de}
textarea.inp{height:auto;min-height:84px;padding:12px 14px;resize:vertical}
.inp:focus{border-color:var(--brand);background:#fff;outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--brand) 18%,transparent)}
.inp.err{border-color:var(--bad)}
.err-t{color:var(--bad);font-size:13.5px;margin:6px 0 0}
.ok-t{color:var(--good);font-size:14px;margin:8px 0 0;display:flex;gap:6px;align-items:center;font-weight:600}
.row{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.postal{display:flex;gap:8px;max-width:420px}
.postal .inp{text-transform:uppercase;letter-spacing:.04em;flex:1 1 auto;min-width:0;width:auto}
.postal .btn{flex:0 0 auto}
.btn{height:50px;padding:0 24px;border-radius:999px;border:0;background:var(--brand);color:var(--brand-ink);font-weight:700;font-size:16px;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:8px;transition:transform .15s,box-shadow .15s,filter .15s}
.btn:not(:disabled):hover{filter:brightness(1.05);box-shadow:0 8px 20px -8px color-mix(in srgb,var(--brand) 70%,transparent)}
.btn:not(:disabled):active{transform:translateY(1px)}
.btn.next{padding:0 26px 0 30px;box-shadow:0 10px 24px -10px color-mix(in srgb,var(--brand) 75%,transparent)}
.btn.back{background:transparent;color:var(--muted);padding:0 14px 0 8px;gap:4px}
.btn.back:hover{color:var(--ink);background:var(--soft);box-shadow:none}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.ghost{background:#fff;color:var(--ink);border:1.5px solid var(--line)}
.btn.ghost:hover{border-color:var(--ink);box-shadow:none}
.cards{display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}
.card{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;text-align:left;width:100%;padding:16px 18px;border:1.5px solid var(--line);border-radius:var(--r);background:#fff;position:relative;transition:border-color .15s,box-shadow .15s,transform .15s}
.card:not(:disabled):hover{border-color:color-mix(in srgb,var(--brand) 50%,var(--line));box-shadow:0 6px 18px -10px rgba(16,24,40,.25)}
.card[aria-pressed=true]{border-color:var(--brand);box-shadow:0 0 0 1px var(--brand) inset,0 10px 24px -14px color-mix(in srgb,var(--brand) 80%,transparent);background:#fff}
.card:disabled{opacity:.45;cursor:not-allowed}
.card b{display:block;font-size:16px}
.card small{display:block;color:var(--muted);font-size:13.5px;margin-top:2px}
.card .price{display:block;margin-top:auto;padding-top:12px;font-size:13px;color:var(--muted)}
.card .price em{font-style:normal;font-size:18px;font-weight:750;color:var(--ink);letter-spacing:-.01em}
.svc .card{padding-right:46px;min-height:150px}
.svc .card b{font-size:17px}
.radio{position:absolute;top:16px;right:16px;width:22px;height:22px;border-radius:50%;border:2px solid #cfd4de;background:#fff;transition:all .15s}
.card[aria-pressed=true] .radio{border-color:var(--brand);border-width:7px}
.svc .card[aria-pressed=true] .price em{color:var(--brand)}
.card .badge{display:inline-block;align-self:flex-start;margin-top:6px;font-size:12.5px;font-weight:650;padding:2px 8px;border-radius:99px;background:color-mix(in srgb,var(--brand) 12%,#fff);color:var(--brand)}
.card .pop{position:absolute;top:-10px;right:12px;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--brand);color:var(--brand-ink)}
.seg{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:4px;padding:4px;background:var(--soft);border-radius:16px;border:1px solid var(--line)}
.seg .card{text-align:center;padding:11px 8px;align-items:center;justify-content:center;border:0;border-radius:12px;background:transparent;box-shadow:none}
.seg .card:not(:disabled):hover{box-shadow:none;background:#fff}
.seg .card[aria-pressed=true]{background:#fff;box-shadow:0 1px 3px rgba(16,24,40,.12),0 0 0 1.5px var(--brand) inset;color:var(--brand)}
.seg .card b{font-size:15px;line-height:1.25}
.counter{display:flex;align-items:center;justify-content:space-between;border:1.5px solid var(--line);border-radius:var(--r);padding:8px 8px 8px 16px;min-height:62px;background:#fff}
.counter .lab{font-weight:600}
.counter .lab small{display:block;font-weight:400;color:var(--muted);font-size:13px}
.counter .ctl{display:flex;align-items:center;gap:6px}
.counter output{min-width:46px;font-size:18px;text-align:center;font-weight:650;font-variant-numeric:tabular-nums}
.round{width:42px;height:42px;border-radius:50%;border:1.5px solid var(--line);background:#fff;font-size:20px;line-height:1;display:grid;place-items:center;color:var(--ink);transition:all .15s}
.round:not(:disabled):hover{border-color:var(--brand);color:var(--brand)}
.round:disabled{opacity:.35;cursor:not-allowed}
.tiles{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}
.tile{border:1.5px solid var(--line);border-radius:var(--r);background:#fff;padding:18px 10px 14px;transition:border-color .15s,box-shadow .15s;text-align:center;display:flex;flex-direction:column;align-items:center;gap:4px;position:relative;color:var(--ink)}
.tile .ic{color:var(--brand);height:46px;width:46px;border-radius:14px;display:grid;place-items:center;background:color-mix(in srgb,var(--brand) 9%,#fff);margin-bottom:4px}
.tile .ic svg{width:26px;height:26px}
.tile:hover{border-color:color-mix(in srgb,var(--brand) 50%,var(--line))}
.tile span{font-size:14px;font-weight:600;line-height:1.25}
.tile em{font-style:normal;font-size:13.5px;color:var(--muted);font-variant-numeric:tabular-nums}
.tile[aria-pressed=true]{border-color:var(--brand);box-shadow:0 0 0 1px var(--brand) inset}
.tile[aria-pressed=true] .ic{background:var(--brand);color:var(--brand-ink)}
.tile[aria-pressed=true] em{color:var(--brand);font-weight:650}
.tile .tick{position:absolute;top:8px;right:8px;width:22px;height:22px;border-radius:50%;background:var(--brand);color:#fff;display:none;place-items:center}
.tile[aria-pressed=true] .tick{display:grid}
.qty{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:2px}
.qty button{width:30px;height:30px;border-radius:8px;border:0;background:var(--soft);font-size:18px;line-height:1}
.check{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border:1.5px solid var(--line);border-radius:var(--r);cursor:pointer;margin-bottom:8px}
.check input{width:20px;height:20px;margin:2px 0 0;accent-color:var(--brand);flex:none}
.check b{font-weight:600;display:block}
.check small{color:var(--muted);font-size:13.5px}
.check .amt{margin-left:auto;font-weight:650;white-space:nowrap;font-variant-numeric:tabular-nums}
.cal{border:1.5px solid var(--line);border-radius:20px;padding:14px 16px 16px}
.cal-h{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
.cal-h b{font-size:16px}
.cal-h b{font-size:17px}
.cal-h button{width:40px;height:40px;border:1.5px solid var(--line);border-radius:50%;background:#fff;display:grid;place-items:center}
.cal-h button:disabled{opacity:.35;cursor:not-allowed}
.grid7{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center}
.grid7 .dow{font-size:12px;color:var(--muted);padding:4px 0}
.day{height:46px;width:46px;max-width:100%;margin:0 auto;border-radius:50%;border:0;background:transparent;font-variant-numeric:tabular-nums;font-weight:600}
.day.av{background:#fff;color:var(--ink);box-shadow:0 0 0 1.5px color-mix(in srgb,var(--brand) 35%,var(--line)) inset}
.day.av:hover{background:color-mix(in srgb,var(--brand) 10%,#fff)}
.day:disabled{color:#b4bdbb;font-weight:400;cursor:default}
.day[aria-pressed=true]{background:var(--brand);color:var(--brand-ink);box-shadow:0 8px 18px -8px color-mix(in srgb,var(--brand) 80%,transparent)}
.day.today::before{content:"";position:absolute;top:5px;left:50%;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--brand)}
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
.wins{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(170px,1fr))}
.win b{display:flex;align-items:center;gap:7px}
.win b svg{color:var(--brand)}
.win:disabled b svg{color:inherit}
.win small.last{color:#b54708;font-weight:600}
.loading{color:var(--muted);font-size:14px;padding:18px 0}
.sum{padding:0 22px 22px}
.sumcard{border:1px solid var(--line);border-radius:20px;overflow:hidden;background:#fff}
.sumtop{padding:18px 20px 16px;background:linear-gradient(135deg,var(--brand),color-mix(in srgb,var(--brand) 70%,#000));color:var(--brand-ink)}
.sumtop small{display:block;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;opacity:.8}
.sumtop strong{display:block;font-size:34px;line-height:1.1;letter-spacing:-.02em;font-weight:800;font-variant-numeric:tabular-nums;margin-top:4px}
.sumtop .rec{color:inherit;opacity:.85;margin-top:6px}
.sumtop .rec b{color:inherit}
.sumbody{padding:16px 20px 18px}
.sum h4{margin:0 0 10px;font-size:16px;display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.sum h4 span{font-size:12px;font-weight:700;padding:3px 9px;border-radius:99px;background:color-mix(in srgb,var(--brand) 10%,#fff);color:var(--brand)}
.sum .meta{display:grid;gap:7px;font-size:14px;color:var(--muted);margin-bottom:12px}
.sum .meta div{display:flex;gap:8px;align-items:center}
.sum .meta svg{color:var(--brand)}
.lines{border-top:1px dashed var(--line);padding-top:10px}
.ln{display:flex;justify-content:space-between;gap:12px;font-size:14px;padding:3px 0}
.ln span:last-child{font-variant-numeric:tabular-nums;white-space:nowrap}
.ln.disc span:last-child{color:var(--good)}
.tot{display:none}
.rec{font-size:13.5px;color:var(--muted);margin-top:6px}
.rec b{color:var(--ink)}
.trust{list-style:none;margin:0;padding:14px 20px 16px;background:var(--soft);border-top:1px solid var(--line);display:grid;gap:10px}
.trust li{display:flex;gap:10px;font-size:13px;line-height:1.4;color:var(--muted)}
.trust svg{flex:none;color:var(--brand);margin-top:1px}
.nav{display:flex;gap:10px;justify-content:space-between;align-items:center;margin-top:30px;padding-top:20px;border-top:1px solid var(--line)}
.bar{position:sticky;bottom:0;display:flex;align-items:center;gap:12px;padding:12px 16px;background:rgba(255,255,255,.96);backdrop-filter:blur(8px);border-top:1px solid var(--line);z-index:2;box-shadow:0 -8px 24px -12px rgba(16,24,40,.18)}
.bar .t{flex:1;line-height:1.2}
.bar .t small{display:block;color:var(--muted);font-size:12.5px}
.bar .t strong{font-size:22px;font-weight:800;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.bar .btn{padding:0 18px}
.link{border:0;background:none;color:var(--brand);font-weight:600;padding:0;text-decoration:underline;text-underline-offset:3px;font-size:14px}
.rev{border:1.5px solid var(--line);border-radius:20px;padding:4px 18px;margin-bottom:16px}
.rev div{display:flex;gap:12px;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--line);font-size:14.5px}
.rev div:last-child{border:0}
.rev dt{color:var(--muted);flex:none;width:96px}
.rev dd{margin:0;flex:1}
.pay{border:1.5px dashed var(--line);border-radius:var(--r);padding:14px 16px;margin:8px 0 14px;font-size:14px;display:flex;gap:10px;color:var(--muted)}
.pay b{color:var(--ink)}
.pay svg,.sum .meta svg,.ok-t svg{flex:none}
.notice{border-radius:12px;padding:12px 14px;font-size:14px;margin:12px 0;background:#fef3f2;color:var(--bad)}
.notice.info{background:color-mix(in srgb,var(--brand) 8%,#fff);color:var(--ink)}
.done{text-align:center;padding:44px 22px 48px;color:var(--brand);background:radial-gradient(circle at 50% 0,color-mix(in srgb,var(--brand) 10%,#fff),#fff 60%)}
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
  .body{grid-template-columns:minmax(0,1fr) 320px}
  .sum{padding:14px 24px 24px 0;position:sticky;top:0;align-self:start}
  .bar{display:none}
  .cards.three{grid-template-columns:repeat(3,minmax(0,1fr))}
  .main{padding:8px 28px 32px}
}
@container (max-width:859px){
  .sum{display:none}
  .sum.open{display:block;position:sticky;bottom:76px;z-index:3;max-height:62vh;overflow:auto;padding:0 8px}
  .sum.open .sumcard{box-shadow:0 -10px 30px rgba(16,24,40,.18)}
  .nav .btn.next{display:none}
}
@container (max-width:639px){
  .rail{padding:18px 18px 2px}
  .rail .nm{display:none}
  .rail .dot{width:30px;height:30px;font-size:13px}
  .rail li:not(:last-child)::after{top:14px;left:calc(50% + 19px);right:calc(-50% + 19px)}
  .railm{display:block}
  .main{padding:12px 18px 24px}
  .svc .card{min-height:0}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;
