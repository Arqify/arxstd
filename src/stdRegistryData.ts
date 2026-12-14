export type OfficialStdPackageId =
  | 'std_motion'
  | 'std_font'
  | 'std_icon'
  | 'std_commerce'
  | 'std_video_fx'
  | 'std_website';

export interface OfficialStdPackageDef {
  id: OfficialStdPackageId;
  aliases: string[];
  version: string;
  category: 'animation' | 'typography' | 'icons' | 'commerce' | 'video' | 'web';
  description: string;
  arxStub: string;
  runtimeJs: string;
}

const STD_MOTION_RUNTIME = `const std_motion=(function(){
  var EASINGS={
    "out-expo":"cubic-bezier(0.16, 1, 0.3, 1)",
    "out-back":"cubic-bezier(0.34, 1.56, 0.64, 1)",
    "in-out-cubic":"cubic-bezier(0.65, 0, 0.35, 1)",
    "spring":"cubic-bezier(0.22, 1.4, 0.36, 1)",
    "linear":"linear"
  };
  function els(target){
    if(typeof target==="string")return Array.prototype.slice.call(document.querySelectorAll(target));
    if(target&&target.nodeType===1)return [target];
    return Array.isArray(target)?target:[];
  }
  function to(target,props,opts){
    var o=opts||{};
    var dur=o.duration!=null?o.duration:600;
    var delay=o.delay!=null?o.delay:0;
    var ease=EASINGS[o.ease||"out-expo"]||o.ease||EASINGS["out-expo"];
    els(target).forEach(function(el,idx){
      var d=delay+(o.stagger?idx*o.stagger:0);
      el.style.transition="all "+dur+"ms "+ease+" "+d+"ms";
      Object.keys(props||{}).forEach(function(k){el.style[k]=String(props[k]);});
    });
  }
  function fromTo(target,fromProps,toProps,opts){
    els(target).forEach(function(el){
      el.style.transition="none";
      Object.keys(fromProps||{}).forEach(function(k){el.style[k]=String(fromProps[k]);});
    });
    requestAnimationFrame(function(){requestAnimationFrame(function(){to(target,toProps,opts);});});
  }
  function scrollReveal(selector,opts){
    var o=opts||{};
    var y=o.y!=null?o.y:28;
    var dur=o.duration!=null?o.duration:700;
    var ease=EASINGS[o.ease||"out-expo"]||EASINGS["out-expo"];
    var list=els(selector);
    list.forEach(function(el){
      el.style.opacity="0";
      el.style.transform="translate3d(0,"+y+"px,0)";
      el.style.transition="opacity "+dur+"ms "+ease+", transform "+dur+"ms "+ease;
    });
    if(typeof IntersectionObserver==="undefined"){
      list.forEach(function(el){el.style.opacity="1";el.style.transform="translate3d(0,0,0)";});
      return;
    }
    var io=new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(entry.isIntersecting){
          entry.target.style.opacity="1";
          entry.target.style.transform="translate3d(0,0,0)";
          if(o.once!==false)io.unobserve(entry.target);
        }
      });
    },{threshold:o.threshold||0.12});
    list.forEach(function(el){io.observe(el);});
  }
  function parallax(selector,speed){
    var s=typeof speed==="number"?speed:0.25;
    var list=els(selector);
    if(list.length===0)return;
    var ticking=false;
    function update(){
      ticking=false;
      var sy=window.scrollY||window.pageYOffset||0;
      list.forEach(function(el){
        var offset=(sy*s).toFixed(2);
        el.style.transform="translate3d(0,"+offset+"px,0)";
        el.style.willChange="transform";
      });
    }
    window.addEventListener("scroll",function(){if(!ticking){ticking=true;requestAnimationFrame(update);}},{passive:true});
    update();
  }
  function timeline(){
    var steps=[];
    var api={
      to:function(t,p,o){steps.push({t:t,p:p,o:o||{}});return api;},
      play:function(){
        var acc=0;
        steps.forEach(function(s){
          var delay=(s.o.delay||0)+acc;
          to(s.t,s.p,Object.assign({},s.o,{delay:delay}));
          acc+=(s.o.duration||500);
        });
      }
    };
    return api;
  }
  return {to:to,fromTo:fromTo,scrollReveal:scrollReveal,parallax:parallax,timeline:timeline,EASINGS:EASINGS};
})();`;

const STD_FONT_RUNTIME = `const std_font=(function(){
  var loaded={};
  function load(family,weights){
    if(!family||loaded[family])return family;
    loaded[family]=true;
    var w=Array.isArray(weights)&&weights.length>0?weights.join(";"):"400;500;600;700";
    var clean=String(family).trim().replace(/\\s+/g,"+");
    var href="https://fonts.googleapis.com/css2?family="+clean+":wght@"+w+"&display=swap";
    var link=document.createElement("link");
    link.rel="stylesheet";
    link.href=href;
    document.head.appendChild(link);
    return family;
  }
  function apply(family,role){
    load(family);
    var cssVar=role==="display"?"--font-display":role==="mono"?"--font-mono":"--font-sans";
    document.documentElement.style.setProperty(cssVar,"'"+family+"',system-ui,sans-serif");
    if(!role||role==="sans")document.body.style.fontFamily="'"+family+"',system-ui,sans-serif";
  }
  function loadLocal(family,url,weight){
    if(!family||!url)return family;
    var key="local:"+family+":"+(weight||"400");
    if(loaded[key])return family;
    loaded[key]=true;
    var ext=String(url).split(".").pop().toLowerCase();
    var fmt=ext==="woff2"?"woff2":ext==="woff"?"woff":ext==="otf"?"opentype":"truetype";
    var style=document.createElement("style");
    style.textContent="@font-face{font-family:'"+family+"';src:url('"+url+"') format('"+fmt+"');font-weight:"+(weight||"100 900")+";font-style:normal;font-display:swap;}";
    document.head.appendChild(style);
    return family;
  }
  return {load:load,apply:apply,loadLocal:loadLocal};
})();`;

const STD_ICON_RUNTIME = `const std_icon=(function(){
  var PATHS={
    "arrow-right":"M5 12h14M13 5l7 7-7 7",
    "arrow-up-right":"M7 17L17 7M7 7h10v10",
    "check":"M20 6L9 17l-5-5",
    "x":"M18 6L6 18M6 6l12 12",
    "menu":"M4 6h16M4 12h16M4 18h16",
    "search":"M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm10 2l-4.35-4.35",
    "bag":"M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0",
    "heart":"M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z",
    "star":"M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
    "play":"M5 3l14 9-14 9V3z",
    "pause":"M6 4h4v16H6zM14 4h4v16h-4z",
    "download":"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
    "globe":"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20",
    "zap":"M13 2L3 14h9l-1 8 10-12h-9l1-8z",
    "shield":"M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
    "plus":"M12 5v14M5 12h14",
    "minus":"M5 12h14",
    "film":"M2 4h20v16H2zM7 4v16M17 4v16M2 12h20"
  };
  function svg(name,size,color){
    var d=PATHS[name]||PATHS["star"];
    var s=size||18;
    var c=color||"currentColor";
    return '<svg xmlns="http://www.w3.org/2000/svg" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="'+c+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
  }
  function hydrate(){
    document.querySelectorAll("[data-std-icon]").forEach(function(el){
      var n=el.getAttribute("data-std-icon");
      var s=Number(el.getAttribute("data-size")||18);
      el.innerHTML=svg(n,s);
    });
  }
  function register(name,pathData){
    if(name&&pathData)PATHS[String(name)]=String(pathData);
  }
  function loadLocal(selector,url){
    if(!url)return Promise.resolve();
    return fetch(String(url)).then(function(r){return r.text();}).then(function(raw){
      var safe=raw.replace(new RegExp("<script[\\\\s\\\\S]*?</script>","gi"),"").replace(new RegExp("<foreignObject[\\\\s\\\\S]*?</foreignObject>","gi"),"").replace(new RegExp("\\\\son[a-z]+\\\\s*=\\\\s*[\\\"'][^\\\"']*[\\\"']","gi"),"");
      document.querySelectorAll(selector).forEach(function(el){el.innerHTML=safe;});
    }).catch(function(){});
  }
  function list(){return Object.keys(PATHS);}
  return {svg:svg,hydrate:hydrate,register:register,loadLocal:loadLocal,list:list};
})();`;

const STD_COMMERCE_RUNTIME = `const std_commerce=(function(){
  var KEY="arx_std_cart_v1";
  var items=[];
  var discountPct=0;
  try{var raw=localStorage.getItem(KEY);if(raw)items=JSON.parse(raw)||[];}catch(_e){}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(items));}catch(_e){}}
  function add(product,qty){
    if(!product||!product.id)return items;
    var q=qty>0?qty:1;
    var found=items.find(function(i){return i.id===product.id;});
    if(found)found.qty+=q; else items.push(Object.assign({},product,{qty:q}));
    save();
    return items;
  }
  function remove(id){items=items.filter(function(i){return i.id!==id;});save();return items;}
  function updateQty(id,qty){
    if(qty<=0)return remove(id);
    items.forEach(function(i){if(i.id===id)i.qty=qty;});
    save();
    return items;
  }
  function clear(){items=[];discountPct=0;save();return items;}
  function applyCoupon(pct){discountPct=Math.max(0,Math.min(90,Number(pct)||0));return discountPct;}
  function count(){return items.reduce(function(s,i){return s+(i.qty||1);},0);}
  function subtotal(){return items.reduce(function(s,i){return s+(Number(i.price)||0)*(i.qty||1);},0);}
  function total(){var sub=subtotal();return Number((sub*(1-discountPct/100)).toFixed(2));}
  function formatPrice(val,symbol){return (symbol||"$")+Number(val||0).toFixed(2);}
  function filter(list,opts){
    var o=opts||{};
    var q=String(o.query||"").toLowerCase();
    return (list||[]).filter(function(p){
      if(o.category&&o.category!=="All"&&p.category!==o.category)return false;
      if(o.minPrice!=null&&Number(p.price)<o.minPrice)return false;
      if(o.maxPrice!=null&&Number(p.price)>o.maxPrice)return false;
      if(q&&String(p.title||p.name||"").toLowerCase().indexOf(q)<0)return false;
      return true;
    });
  }
  return {getItems:function(){return items;},add:add,remove:remove,updateQty:updateQty,clear:clear,applyCoupon:applyCoupon,count:count,subtotal:subtotal,total:total,formatPrice:formatPrice,filter:filter};
})();`;

const STD_VIDEO_FX_RUNTIME = `const std_video_fx=(function(){
  var PRESETS={
    fade:{from:{opacity:"0"},to:{opacity:"1"},duration:600,ease:"out-expo"},
    zoomIn:{from:{opacity:"0",transform:"scale(0.88)"},to:{opacity:"1",transform:"scale(1)"},duration:700,ease:"out-expo"},
    slideUp:{from:{opacity:"0",transform:"translate3d(0,36px,0)"},to:{opacity:"1",transform:"translate3d(0,0,0)"},duration:650,ease:"out-expo"},
    blurIn:{from:{opacity:"0",filter:"blur(14px)"},to:{opacity:"1",filter:"blur(0px)"},duration:750,ease:"out-expo"},
    kineticPop:{from:{opacity:"0",transform:"scale(0.75) translate3d(0,20px,0)"},to:{opacity:"1",transform:"scale(1) translate3d(0,0,0)"},duration:550,ease:"out-back"}
  };
  var GRADES={
    cinematic:"contrast(1.12) saturate(1.08) brightness(0.96)",
    noir:"grayscale(1) contrast(1.35) brightness(0.92)",
    warm:"sepia(0.18) saturate(1.22) contrast(1.05)",
    cool:"hue-rotate(-10deg) saturate(1.12) contrast(1.08)",
    clean:"none"
  };
  function applyPreset(selector,presetName,delayMs){
    var p=PRESETS[presetName]||PRESETS.fade;
    document.querySelectorAll(selector).forEach(function(el){
      el.style.transition="none";
      Object.keys(p.from).forEach(function(k){el.style[k]=p.from[k];});
      requestAnimationFrame(function(){requestAnimationFrame(function(){
        el.style.transition="all "+p.duration+"ms cubic-bezier(0.16,1,0.3,1) "+(delayMs||0)+"ms";
        Object.keys(p.to).forEach(function(k){el.style[k]=p.to[k];});
      });});
    });
  }
  function colorGrade(selector,gradeName){
    var f=GRADES[gradeName]||GRADES.clean;
    document.querySelectorAll(selector).forEach(function(el){el.style.filter=f;});
  }
  function vignette(selector,strength){
    var a=typeof strength==="number"?strength:0.55;
    document.querySelectorAll(selector).forEach(function(el){
      el.style.boxShadow="inset 0 0 140px rgba(0,0,0,"+a+")";
    });
  }
  return {PRESETS:PRESETS,GRADES:GRADES,applyPreset:applyPreset,colorGrade:colorGrade,vignette:vignette};
})();`;

const STD_WEBSITE_RUNTIME = `const std_website=(function(){
  function smoothScroll(selector){
    var el=document.querySelector(selector);
    if(el&&el.scrollIntoView)el.scrollIntoView({behavior:"smooth",block:"start"});
  }
  function copyText(text){
    if(navigator&&navigator.clipboard)return navigator.clipboard.writeText(String(text||""));
    return Promise.resolve();
  }
  function toast(msg,durationMs){
    var div=document.createElement("div");
    div.textContent=String(msg||"");
    div.style.cssText="position:fixed;bottom:24px;right:24px;z-index:9999;background:#111111;color:#ffffff;padding:12px 18px;border-radius:4px;font-size:13px;font-family:Inter,system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.25);";
    document.body.appendChild(div);
    setTimeout(function(){if(div.parentNode)div.parentNode.removeChild(div);},durationMs||2400);
  }
  function setMeta(opts){
    var o=opts||{};
    if(o.title)document.title=String(o.title);
    if(o.description){
      var m=document.querySelector('meta[name="description"]');
      if(!m){m=document.createElement("meta");m.setAttribute("name","description");document.head.appendChild(m);}
      m.setAttribute("content",String(o.description));
    }
  }
  return {smoothScroll:smoothScroll,copyText:copyText,toast:toast,setMeta:setMeta};
})();`;

export const OFFICIAL_STD_PACKAGES: Record<OfficialStdPackageId, OfficialStdPackageDef> = {
  std_motion: {
    id: 'std_motion',
    aliases: ['std/motion', 'motion', 'gsap'],
    version: '1.3.0',
    category: 'animation',
    description: 'GSAP-inspired web animation, scrollReveal, 60fps parallax, stagger, and chained timelines.',
    arxStub: '// std_motion v1.3.0 - GSAP-inspired animation, scrollReveal, parallax & timelines\n',
    runtimeJs: STD_MOTION_RUNTIME,
  },
  std_font: {
    id: 'std_font',
    aliases: ['std/font', 'std/fonts', 'std_fonts', 'font'],
    version: '1.3.0',
    category: 'typography',
    description: 'Zero-config font loader & CSS variable typography system (Inter, Space Grotesk, Playfair, Mono).',
    arxStub: '// std_font v1.3.0 - Typography & Google Font loader\n',
    runtimeJs: STD_FONT_RUNTIME,
  },
  std_icon: {
    id: 'std_icon',
    aliases: ['std/icon', 'std/icons', 'std_icons', 'icons'],
    version: '1.3.0',
    category: 'icons',
    description: 'Zero-dependency crisp architectural SVG icon library with data-std-icon hydration.',
    arxStub: '// std_icon v1.3.0 - Crisp zero-dependency SVG icon set\n',
    runtimeJs: STD_ICON_RUNTIME,
  },
  std_commerce: {
    id: 'std_commerce',
    aliases: ['std/commerce', 'commerce', 'shop', 'cart'],
    version: '1.3.0',
    category: 'commerce',
    description: 'Persistent shopping cart, coupons, price formatting, and live catalog filtering.',
    arxStub: '// std_commerce v1.3.0 - Persistent cart, coupons & catalog filter engine\n',
    runtimeJs: STD_COMMERCE_RUNTIME,
  },
  std_video_fx: {
    id: 'std_video_fx',
    aliases: ['std/video_fx', 'std/fx', 'video_fx', 'fx'],
    version: '1.3.0',
    category: 'video',
    description: 'Special effects & transitions for @video and motion scenes (fade, zoomIn, blurIn, kineticPop, colorGrade, vignette).',
    arxStub: '// std_video_fx v1.3.0 - Motion & @video special effects presets\n',
    runtimeJs: STD_VIDEO_FX_RUNTIME,
  },
  std_website: {
    id: 'std_website',
    aliases: ['std/website', 'website', 'web'],
    version: '1.3.0',
    category: 'web',
    description: 'Smooth scroll, clipboard copy, architectural toasts, and dynamic SEO meta tags.',
    arxStub: '// std_website v1.3.0 - Smooth scroll, toasts, clipboard & SEO meta helpers\n',
    runtimeJs: STD_WEBSITE_RUNTIME,
  },
};

export function resolveOfficialStdPackage(rawName: string): OfficialStdPackageDef | null {
  const norm = rawName.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(OFFICIAL_STD_PACKAGES, norm)) {
    return OFFICIAL_STD_PACKAGES[norm as OfficialStdPackageId];
  }
  for (const pkg of Object.values(OFFICIAL_STD_PACKAGES)) {
    if (pkg.aliases.includes(norm)) return pkg;
  }
  return null;
}
