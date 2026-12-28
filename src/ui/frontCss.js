/** Look of the menus. Every length is in --n, a unit that follows the window height. */
const raw = `
.fe{position:absolute;inset:0;z-index:40;pointer-events:auto;color:#f2f5f6;font-family:var(--ff);--n:calc(1.14px*var(--k));--gold:#ffc23a;--pl:rgba(11,14,17,.78);--hi:rgba(44,52,58,.92);--dim:rgba(242,245,246,.7);text-transform:none;letter-spacing:.01em;font-size:17n;background:linear-gradient(90deg,rgba(5,7,9,.66),rgba(5,7,9,0) 46%),linear-gradient(0deg,rgba(5,7,9,.7),rgba(5,7,9,0) 26%),linear-gradient(180deg,rgba(5,7,9,.82),rgba(5,7,9,0) 15%)}
.fe[hidden]{display:none}
.fe button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;text-align:left;pointer-events:auto;padding:0;letter-spacing:inherit}
.fe button:focus-visible,.fe input:focus-visible,.fe select:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.fe img{display:block}
.fe b,.fe h1,.fe h2,.fe h3{font-family:var(--fd);font-weight:700;line-height:1.05}
.fe h1{font-size:58n;letter-spacing:.02em}.fe h2{font-size:40n;letter-spacing:.02em}.fe h3{font-size:22n;letter-spacing:.03em}
.fe small{font-size:16n;color:var(--dim);display:block;line-height:1.4}
.fe header{position:absolute;left:0;right:0;top:0;height:78n;padding:0 40n;display:flex;align-items:center;gap:32n}
.fe .logo{font:700 30n/1 var(--fd);letter-spacing:.05em;white-space:nowrap}.fe .logo i{font-style:normal;color:var(--gold)}
.fe nav{display:flex;gap:24n;height:100%}
.fe nav button{font:700 19n/1 var(--fd);letter-spacing:.05em;color:rgba(242,245,246,.66);position:relative;white-space:nowrap}
.fe nav button:hover,.fe nav button.on{color:#fff}
.fe nav button.on::after{content:'';position:absolute;left:0;right:0;bottom:0;height:4n;background:var(--gold)}
.fe sup.dot{position:absolute;top:19n;right:-11n;width:8n;height:8n;border-radius:50%;background:var(--gold)}
.fe .me{margin-left:auto;display:flex;align-items:center;gap:14n;white-space:nowrap}
.fe .me svg{width:42n;height:42n;display:block}.fe .me b{font-size:20n}.fe .me .cp{font:700 21n/1 var(--fd);color:var(--gold)}
.fe .me .who{display:flex;align-items:center;gap:10n}.fe .me .who small{font-size:15n;line-height:1.2}
.fe .me .gear{width:38n;height:38n;padding:7n!important}.fe .me .gear svg{width:100%;height:100%}.fe .me .gear.on,.fe .me .gear:hover{background:#f2f5f6;color:#0d1114}
.fe .bar{height:5n;background:rgba(255,255,255,.2);position:relative;overflow:hidden}.fe .bar i{position:absolute;left:0;top:0;bottom:0;background:var(--gold)}
.fe main{position:absolute;left:40n;right:40n;top:104n;bottom:34n;pointer-events:none}
.fe main>*{pointer-events:auto}
.fe .col{position:absolute;left:0;top:0;bottom:0;width:420n;display:flex;flex-direction:column;gap:8n}
.fe .right{left:auto;right:0;width:350n;overflow:auto}
.fe .panel{background:var(--pl);padding:18n}
.fe .row{display:flex;align-items:center;gap:10n}.fe .row.sp{justify-content:space-between}.fe .row .r{margin-left:auto}
.fe .head{display:flex;align-items:center;gap:18n;margin-bottom:16n;height:46n}
.fe .btn{background:var(--pl);padding:12n 18n!important;font-size:17n!important;white-space:nowrap}
.fe .btn:hover{background:var(--hi)}.fe .btn.on{background:#f2f5f6;color:#0d1114}.fe .btn:disabled{opacity:.45;cursor:default}
.fe .gold{background:var(--gold)!important;color:#15110a!important;font-weight:700!important}.fe .gold:hover{background:#ffd672!important}.fe .gold small{color:rgba(21,17,10,.75)}
.fe .pic{position:relative;overflow:hidden;background:#12171b center/cover;display:flex!important;flex-direction:column;justify-content:flex-end;padding:16n!important;width:100%}
.fe .pic::before{content:'';position:absolute;inset:0;background:linear-gradient(0deg,rgba(5,7,9,.92),rgba(5,7,9,.18) 70%)}
.fe .pic>*{position:relative}.fe .pic:hover::before{background:linear-gradient(0deg,rgba(5,7,9,.86),rgba(5,7,9,0) 70%)}
.fe .pic.on,.fe .it.on,.fe .op.on{box-shadow:inset 0 0 0 3n var(--gold)}
.fe .pic b{font-size:28n;letter-spacing:.02em}
.fe .mode{height:232n;flex:none}.fe .mode b{font-size:44n}.fe .mode small{color:#dfe5e8}
.fe .play{margin-top:auto;height:88n;flex:none;text-align:center!important;font:700 44n/1 var(--fd)!important;letter-spacing:.06em!important}
.fe .seg{display:flex;gap:4n}.fe .seg button{flex:1;background:rgba(255,255,255,.1);padding:10n 6n;text-align:center;font-size:16n}.fe .seg button:hover{background:rgba(255,255,255,.2)}.fe .seg button.on{background:#f2f5f6;color:#0d1114}
.fe .cards{display:grid;gap:8n;grid-template-columns:repeat(3,1fr);grid-auto-rows:206n;overflow:auto;position:absolute;left:0;right:0;top:62n;bottom:0;align-content:start}
.fe .cards.tall{grid-auto-rows:320n}
.fe .goal{padding:11n 0;border-top:1px solid rgba(255,255,255,.14)}.fe .goal:first-of-type{border-top:0}
.fe .goal p{margin:0 0 7n;display:flex;justify-content:space-between;gap:12n;line-height:1.3}.fe .goal p span:last-child{white-space:nowrap}
.fe .goal .bar{margin-bottom:6n}.fe .goal.done{opacity:.5}.fe .goal .btn{padding:7n 14n!important;margin-top:4n}
.fe .tag{position:absolute;transform:translate(-50%,-100%);text-align:center;font:700 19n/1.1 var(--fd);letter-spacing:.03em;text-shadow:0 1px 4px #000,0 0 12px rgba(0,0,0,.8);white-space:nowrap;pointer-events:none}
.fe .classes{position:absolute;left:0;top:0;bottom:0;width:230n;display:flex;flex-direction:column;gap:4n}
.fe .classes button{background:var(--pl);padding:0 16n;height:58n;display:flex;align-items:center;gap:14n;font:700 21n/1 var(--fd);letter-spacing:.03em}
.fe .classes button u{text-decoration:none;opacity:.55;font-size:16n}.fe .classes button:hover{background:var(--hi)}.fe .classes button.on{background:#f2f5f6;color:#0d1114}
.fe .kit{position:absolute;left:246n;top:0;width:640n;display:grid;grid-template-columns:repeat(6,1fr);gap:6n}
.fe .it{background:var(--pl);padding:14n!important;position:relative;min-height:122n;display:flex!important;flex-direction:column;justify-content:flex-end;grid-column:span 2;overflow:hidden}
.fe .it:hover{background:var(--hi)}.fe .it.fixed:hover{background:var(--pl)}
.fe .it>u{position:absolute;left:14n;top:11n;text-decoration:none;font-size:15.500n;color:var(--dim)}
.fe .it .ic{width:40n;height:40n;margin:18n 0 auto}.fe .it b{font-size:21n;letter-spacing:.02em}
.fe .gunp{grid-column:span 3;background:var(--pl);display:flex;flex-direction:column}
.fe .gunp .it{min-height:196n;background:none;flex:1}.fe .gunp:hover{background:var(--hi)}
.fe .it img.g{position:absolute;left:7%;top:20%;width:86%;height:50%;object-fit:contain}
.fe .gunp .edit{border-top:1px solid rgba(255,255,255,.14);padding:11n 14n;display:flex;align-items:center;justify-content:space-between}.fe .gunp .edit:hover{background:#f2f5f6;color:#0d1114}
.fe .pips{display:flex;gap:4n}.fe .pips i{width:15n;height:5n;background:rgba(255,255,255,.25)}.fe .pips i.on{background:var(--gold)}
.fe .pick{position:absolute;left:246n;top:62n;bottom:0;width:640n;overflow:auto;display:grid;grid-template-columns:repeat(2,1fr);gap:6n;align-content:start}
.fe .pick .it{grid-column:auto;min-height:174n}.fe .pick .it.gunc{min-height:320n;justify-content:flex-end}.fe .pick .it.gunc img.g{top:3%;height:28%}
.fe .st{display:grid;grid-template-columns:auto 1fr;gap:5n 12n;font-size:15.500n;align-items:center;color:var(--dim)}
.fe .st .bar i{background:#f2f5f6}.fe .st .bar u{position:absolute;top:0;bottom:0}.fe .st .up{background:#63d471}.fe .st .dn{background:#ff6b57}
.fe .smith{position:absolute;left:0;right:0;bottom:0}
.fe .slots{display:grid;grid-template-columns:repeat(5,1fr);gap:6n;margin-top:8n}
.fe .slots button{background:var(--pl);padding:12n 14n;min-height:64n}.fe .slots button:hover{background:var(--hi)}.fe .slots button.on{background:#f2f5f6;color:#0d1114}.fe .slots button.on small{color:rgba(13,17,20,.7)}.fe .slots b{font-size:19n;display:block}
.fe .parts{display:grid;grid-template-columns:repeat(5,1fr);gap:6n}.fe .parts .it{grid-column:auto;min-height:104n}.fe .parts b{font-size:18n}
.fe .lock{opacity:.62}.fe .lk{position:absolute;right:10n;top:10n;width:22n;height:22n}
.fe .fins{display:grid;grid-template-columns:repeat(5,1fr);gap:6n}.fe .fins button{aspect-ratio:1.35;position:relative}.fe .fins button.on{box-shadow:0 0 0 3n var(--gold)}.fe .fins svg{position:absolute;inset:26%;width:48%;height:48%;filter:drop-shadow(0 0 3px #000)}
.fe .ops{position:absolute;left:0;top:0;bottom:0;width:640n;overflow:auto;display:grid;grid-template-columns:repeat(5,1fr);gap:6n;align-content:start}
.fe .op{position:relative;height:186n;background:#161c20 center/cover;overflow:hidden}.fe .op span{position:absolute;left:0;right:0;bottom:0;padding:22n 9n 8n;background:linear-gradient(0deg,rgba(5,7,9,.94),rgba(5,7,9,0));font:700 17n/1.05 var(--fd)}
.fe .op:hover{filter:brightness(1.25)}.fe .op.on span{color:var(--gold)}
.fe .info{position:absolute;right:0;top:0;bottom:0;width:372n;display:flex;flex-direction:column;gap:8n;overflow:auto}
.fe .info.low{top:auto;max-height:100%}
.fe .fit{display:flex!important;align-items:center;gap:12n;background:var(--pl);padding:7n 12n 7n 7n!important}.fe .fit:hover{background:var(--hi)}.fe .fit.on{background:#f2f5f6;color:#0d1114}.fe .fit.on small{color:rgba(13,17,20,.7)}
.fe .fit i{width:46n;height:46n;flex:none;background:#20272c center 12%/170%}.fe .fit b{font-size:18n;flex:1}.fe .fit small{font-size:15n}
.fe .grid2{display:grid;grid-template-columns:1fr 1fr;gap:5n}
.fe .shop{position:absolute;left:0;top:62n;bottom:0;width:760n;overflow:auto;display:grid;grid-template-columns:repeat(3,1fr);gap:8n;align-content:start}
.fe .sell{background:var(--pl);text-align:left}.fe .sell:hover{background:var(--hi)}.fe .sell.on{box-shadow:inset 0 0 0 3n var(--gold)}
.fe .art{height:132n;background:#1a2126 center/cover;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden}.fe .art svg{height:82%}.fe .art.fitart{background-position:center 14%}
.fe .sell .tx{padding:11n 14n 13n;display:block}.fe .sell b{font-size:20n;display:block}.fe .sell .pr{color:var(--gold);font-weight:600}
.fe .bundle{grid-column:span 3;display:grid!important;grid-template-columns:1fr 1.25fr;min-height:158n}.fe .bundle .set{display:grid;grid-template-columns:repeat(3,1fr);gap:2n}.fe .bundle .art{height:100%}.fe .bundle .tx{padding:18n 20n;display:flex;flex-direction:column;justify-content:center;gap:5n}.fe .bundle b{font-size:32n}
.fe .strip{position:absolute;left:0;right:0;bottom:0;display:flex;gap:6n;overflow-x:auto;padding-bottom:12n}
.fe .tier{flex:0 0 158n;height:216n;background:var(--pl);display:flex!important;flex-direction:column;position:relative}.fe .tier:hover{background:var(--hi)}.fe .tier.on{box-shadow:inset 0 0 0 3n var(--gold)}
.fe .tier .art{height:112n;width:100%;flex:none}.fe .tier u{position:absolute;left:10n;top:8n;text-decoration:none;font:700 22n/1 var(--fd);z-index:1;text-shadow:0 1px 4px #000}.fe .tier .tx{padding:9n 10n;line-height:1.15;font-size:16n}.fe .tier .tx small{font-size:15n;margin-top:4n}
.fe .tier.off .art{filter:grayscale(.75) brightness(.55)}.fe .tier.can{background:rgba(86,66,18,.9)}.fe .tier .cpv{font:700 34n/1 var(--fd);color:var(--gold)}
.fe .three{position:absolute;inset:62n 0 0;align-items:start;display:grid;grid-template-columns:repeat(3,1fr);gap:10n}.fe .three .panel{overflow:auto;max-height:100%}.fe .three h3{margin-bottom:4n}
.fe .plate{position:relative;background:#151b1f center/cover;height:190n;display:flex;align-items:flex-end;gap:16n;padding:16n}.fe .plate::before{content:'';position:absolute;inset:0;background:linear-gradient(0deg,rgba(5,7,9,.85),rgba(5,7,9,0) 75%)}.fe .plate>*{position:relative}.fe .plate svg{width:84n;height:84n}.fe .plate b{font-size:32n;display:block}.fe .plate small{color:#e4e9eb}
.fe .body{position:absolute;left:446n;right:0;top:0;bottom:0;display:flex;flex-direction:column}.fe .body>.fill{flex:1;min-height:0;overflow:auto}
.fe .nums{display:grid;grid-template-columns:repeat(4,1fr);gap:6n;margin-bottom:8n}.fe .nums div{background:var(--pl);padding:14n 16n}.fe .nums b{font-size:32n;display:block}
.fe table{width:100%;border-collapse:collapse;background:var(--pl);font-size:17n}.fe th{font-weight:500;color:var(--dim);text-align:left;font-size:15.500n}.fe th,.fe td{padding:11n 14n;border-bottom:1px solid rgba(255,255,255,.1);white-space:nowrap}.fe td.n,.fe th.n{text-align:right}.fe td .bar{width:120n;display:inline-block;vertical-align:middle;margin-right:10n}
.fe .ranks{display:flex;gap:4n;margin-top:8n}.fe .ranks span{flex:1;font-size:15n;color:var(--dim);border-top:4n solid rgba(255,255,255,.2);padding-top:6n}.fe .ranks span.got{border-color:var(--gold);color:#fff}
.fe .choose{display:grid;grid-template-columns:repeat(4,1fr);gap:6n}.fe .choose.em{grid-template-columns:repeat(8,1fr)}.fe .choose button{height:84n;background:#1a2126 center/cover;position:relative;display:flex;align-items:flex-end;padding:8n;font:700 16n/1 var(--fd);text-shadow:0 1px 4px #000}.fe .choose.em button{align-items:center;justify-content:center}.fe .choose.em svg{height:88%}.fe .choose button.on{box-shadow:inset 0 0 0 3n var(--gold)}.fe .choose .lock{opacity:.4}
.fe label{display:block;font-size:16n;color:var(--dim)}.fe input,.fe select,.fe textarea{font:inherit;font-size:17n;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.28);color:#fff;padding:10n 12n;width:100%;pointer-events:auto;margin-top:5n;border-radius:0;letter-spacing:0}
.fe select option{background:#12171b}
.fe input[type=range]{padding:0;accent-color:var(--gold);border:0;background:none}
.fe .rooms{position:absolute;left:0;top:62n;bottom:0;width:640n;overflow:auto}.fe .room{display:flex;align-items:center;justify-content:space-between;gap:12n;background:var(--pl);padding:14n 16n;margin-bottom:5n}.fe .room b{font-size:21n}
.fe .chat{height:260n;overflow:auto;background:rgba(0,0,0,.35);padding:10n 12n;line-height:1.5;user-select:text}.fe .chat i{font-style:normal;color:var(--gold)}
.fe .set{position:relative}.fe .opts{position:absolute;left:0;top:62n;bottom:0;width:600n;overflow:auto;display:flex;flex-direction:column;gap:5n}
.fe .o{background:var(--pl);padding:12n 18n;display:grid;grid-template-columns:200n 1fr 62n;align-items:center;gap:16n;min-height:58n;flex:none}.fe .o .seg{grid-column:2/4}.fe .o input{margin:0}.fe .o em{font-style:normal;text-align:right}
.fe .keys{position:absolute;left:620n;right:0;top:62n;bottom:0;overflow:auto;columns:2;column-gap:8n}.fe .keys p{margin:0;background:var(--pl);padding:9n 14n;display:flex;justify-content:space-between;gap:12n;break-inside:avoid;border-bottom:1px solid rgba(255,255,255,.08)}.fe .keys kbd{font:700 17n/1.2 var(--fd);color:var(--gold)}
.fe .toast{position:absolute;left:50%;top:92n;transform:translateX(-50%);background:#f2f5f6;color:#0d1114;padding:13n 24n;font-size:18n;font-weight:600;z-index:5;pointer-events:none}
.fe .ask{position:absolute;inset:0;background:rgba(5,7,9,.72);display:flex;align-items:center;justify-content:center;z-index:6}.fe .ask>div{background:#151b1f;padding:30n;width:460n}.fe .ask .row{margin-top:22n}.fe .ask .btn{flex:1;text-align:center;background:rgba(255,255,255,.14)}
.fe .load{position:absolute;inset:0;background:#0a0d10 center/cover;z-index:8;display:flex;flex-direction:column;justify-content:flex-end;padding:0 60n 54n}.fe .load::before{content:'';position:absolute;inset:0;background:linear-gradient(0deg,rgba(5,7,9,.94),rgba(5,7,9,.1) 60%)}.fe .load>*{position:relative}.fe .load h1{font-size:84n}.fe .load .bar{margin:20n 0 12n;height:6n}.fe .load .bar i{width:35%;animation:fe-run 1.1s linear infinite}
@keyframes fe-run{from{transform:translateX(-100%)}to{transform:translateX(300%)}}
@media (prefers-reduced-motion:reduce){.fe .load .bar i{animation:none;width:100%}}
@media (max-height:540px){
.fe{--n:max(.5px,min(.19vh,.088vw))}
.fe header{height:62n;gap:18n;padding:0 24n}.fe nav{gap:16n}.fe .logo{font-size:0}.fe .logo::before{content:'COD';font-size:24n}.fe nav button{font-size:17n}.fe .me .who div{display:none}
.fe main{top:72n;bottom:14n;left:24n;right:24n}
.fe .mode{height:150n}.fe .col{width:370n;gap:5n}.fe .right{width:310n}.fe .panel{padding:12n 14n}.fe .play{height:66n}
.fe .classes{overflow:auto;width:180n}.fe .classes button{height:48n;flex:none}.fe .kit,.fe .pick{left:190n;width:520n}.fe .gunp .it{min-height:128n}.fe .it{min-height:84n}.fe .it .ic{width:26n;height:26n}
.fe .ops{width:480n;grid-template-columns:repeat(4,1fr)}.fe .op{height:150n}.fe .info{width:300n}.fe .shop{width:560n}.fe .tier{height:186n}.fe .tier .art{height:86n}
.fe .body{left:380n}.fe .rooms{width:480n}.fe .opts{width:480n}.fe .keys{left:496n;columns:1}.fe .parts .it{min-height:76n}.fe .slots button{min-height:52n;padding:7n 10n}
.fe .col{max-height:100%;overflow:auto}.fe .col>*{flex:none}.fe .play{position:sticky;bottom:0}
.fe .turnless .panel{padding:7n 12n}.fe .turnless .panel>small{display:none}.fe .turnless .st{gap:1n 10n;font-size:13n}.fe .turnless{overflow:visible}
.fe .fins{grid-template-columns:repeat(7,1fr);gap:4n}.fe .fins button{min-height:0;min-width:0;aspect-ratio:auto;height:34n}.fe .info{max-height:100%}.fe .tag{font-size:14n}.fe .head[style*="246"]{margin-left:190n!important}
}`;
export const FRONT_CSS = raw.replace(/(-?\d*\.?\d+)n(?=[\s;,)!}/])/g, (_, v) => `calc(${v}*var(--n))`);
