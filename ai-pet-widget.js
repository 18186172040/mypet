/**
 * AI 桌宠 · 全局组件 v3 - 高级美化版
 * 特性：精致渐变光晕、粒子装饰、流畅动画、高级毛玻璃效果
 */
(function () {
  if (window.__AIPetLoaded) return;
  window.__AIPetLoaded = true;

  /* ================================================================
     样式
  ================================================================ */
  var CSS = [
    '*,*::before,*::after{margin:0;padding:0;box-sizing:border-box}',
    ':root{',
    '  --pbg:rgba(255,255,255,0.92);',
    '  --pbdr:rgba(255,255,255,0.7);',
    '  --pshd:0 25px 80px rgba(139,92,246,0.25),0 8px 30px rgba(0,0,0,0.12);',
    '  --ptx:#1a1a2e;--ptxd:#64748b;--pacc:#8b5cf6;--pacc2:#ec4899;',
    '  --pbub:#faf5ff;--ptxb:#1e1b4b;--pinp:#f8f7ff;--pinpb:#e9d5ff;',
    '  --puis:#f3f0ff;--pui:#ddd6fe;--pacc3:#06b6d4;',
    '  --pg1:#f5f3ff;--pg2:#ede9fe;',
    '}',
    '[data-pd="1"]{',
    '  --pbg:rgba(15,15,35,0.95);--pbdr:rgba(139,92,246,0.25);',
    '  --pshd:0 25px 80px rgba(139,92,246,0.35),0 8px 30px rgba(0,0,0,0.5);',
    '  --ptx:#e2e8f0;--ptxd:#94a3b8;--pacc:#a78bfa;--pacc2:#f472b6;',
    '  --pbub:rgba(88,28,135,0.4);--ptxb:#f5f3ff;--pinp:rgba(30,27,75,0.8);--pinpb:rgba(139,92,246,0.3);',
    '  --puis:rgba(109,40,217,0.3);--pui:rgba(139,92,246,0.2);--pacc3:#22d3ee;',
    '  --pg1:#1e1b4b;--pg2:#312e81;',
    '}',
    /* 核心动画 */
    '@keyframes pf{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-6px) scale(1.02)}}',
    '@keyframes pb{0%,88%,100%{transform:scaleY(1)}93%{transform:scaleY(0.04)}}',
    '@keyframes pwalk{0%{transform:translateX(0) rotate(0)}25%{transform:translateX(7px) rotate(5deg)}75%{transform:translateX(-7px) rotate(-5deg)}100%{transform:translateX(0) rotate(0)}}',
    '@keyframes pjump{0%,100%{transform:translateY(0) scaleX(1) scaleY(1)}25%{transform:translateY(-25px) scaleX(0.85) scaleY(1.1)}50%{transform:translateY(-15px) scaleX(0.95) scaleY(1.05)}75%{transform:translateY(-5px) scaleX(1.02)}}',
    '@keyframes pseek{0%,100%{transform:rotate(0) scale(1) translateX(0)}20%{transform:rotate(-12deg) scale(1.1) translateX(-3px)}40%{transform:rotate(8deg) scale(1.05) translateX(2px)}60%{transform:rotate(-8deg) scale(1.08) translateX(-2px)}80%{transform:rotate(5deg) scale(1.03) translateX(1px)}}',
    '@keyframes peata{0%{transform:rotate(0) translateY(0)}15%{transform:rotate(-15deg) translateY(-3px)}30%{transform:rotate(0) translateY(0)}45%{transform:rotate(15deg) translateY(3px)}60%{transform:rotate(0) translateY(0)}100%{transform:rotate(0) translateY(0)}}',
    '@keyframes pzzz{0%,100%{transform:translateY(0) rotate(0) scale(1)}25%{transform:translateY(-2px) rotate(-3deg) scale(0.98)}75%{transform:translateY(-4px) rotate(3deg) scale(0.96)}}',
    '@keyframes psp{0%,100%{transform:scale(1);filter:saturate(1)}50%{transform:scale(1.18);filter:saturate(1.3)}}',
    '@keyframes pspin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}',
    '@keyframes pbeat{0%,100%{transform:scale(1)}15%{transform:scale(1.15)}30%{transform:scale(1)}45%{transform:scale(1.12)}60%{transform:scale(1)}}',
    /* 气泡动画 */
    '@keyframes bin{0%{opacity:0;transform:scale(0.3) translateY(20px) rotate(-10deg)}60%{transform:scale(1.1) translateY(-5px) rotate(3deg)}100%{opacity:1;transform:scale(1) translateY(0) rotate(0)}}',
    '@keyframes bup{0%{opacity:1;transform:scale(1) translateY(0) rotate(0)}100%{opacity:0;transform:scale(0.6) translateY(-40px) rotate(15deg)}}',
    '@keyframes bpop{0%{opacity:0;transform:scale(0.4) rotate(-20deg);transform-origin:bottom left}50%{transform:scale(1.15) rotate(5deg);transform-origin:bottom left}100%{opacity:1;transform:scale(1) rotate(0deg);transform-origin:bottom left}}',
    '@keyframes bpopr{0%{opacity:0;transform:scale(0.4) rotate(20deg);transform-origin:bottom right}50%{transform:scale(1.15) rotate(-5deg);transform-origin:bottom right}100%{opacity:1;transform:scale(1) rotate(0deg);transform-origin:bottom right}}',
    '@keyframes curl{0%,100%{opacity:1}50%{opacity:0}}',
    '@keyframes sdot{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.4;transform:scale(0.7)}}',
    '@keyframes pdrop{0%{opacity:0;transform:translateY(-10px) scale(0.7);filter:blur(4px)}100%{opacity:1;transform:translateY(0) scale(1);filter:blur(0)}}',
    '@keyframes shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}',
    '@keyframes float{0%,100%{transform:translateY(0) rotate(0deg)}33%{transform:translateY(-8px) rotate(5deg)}66%{transform:translateY(4px) rotate(-3deg)}}',
    '@keyframes pulse-ring{0%{transform:scale(1);opacity:0.6}100%{transform:scale(1.8);opacity:0}}',
    '@keyframes star-twinkle{0%,100%{opacity:0.3;transform:scale(0.8) rotate(0deg)}50%{opacity:1;transform:scale(1.2) rotate(180deg)}}',
    '@keyframes bubble-rise{0%{opacity:0;transform:translateY(0) scale(0.5)}50%{opacity:0.6}100%{opacity:0;transform:translateY(-60px) scale(1.2)}}',
    '@keyframes gradient-shift{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}',
    '@keyframes border-glow{0%,100%{box-shadow:0 0 20px rgba(139,92,246,0.3),0 0 40px rgba(139,92,246,0.1),inset 0 0 20px rgba(139,92,246,0.05)}50%{box-shadow:0 0 30px rgba(139,92,246,0.5),0 0 60px rgba(139,92,246,0.2),inset 0 0 30px rgba(139,92,246,0.1)}}',
    '@keyframes typing-dots{0%,20%{opacity:0.2;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}60%,100%{opacity:0.2;transform:translateY(0)}}',
    '@keyframes slide-up{0%{opacity:0;transform:translateY(20px) scale(0.95)}100%{opacity:1;transform:translateY(0) scale(1)}}',
    '@keyframes sparkle{0%,100%{opacity:0;transform:scale(0) rotate(0deg)}50%{opacity:1;transform:scale(1) rotate(180deg)}}',
    /* 主挂件容器 */
    '#pwg{position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:"Nunito","Outfit","Noto Sans SC",system-ui,sans-serif;user-select:none;direction:ltr}',
    /* 悬浮宠物按钮 - 增强光晕 */
    '#ptog{position:fixed;width:120px;height:120px;border-radius:50%;background:radial-gradient(circle at 30% 30%,rgba(255,255,255,0.95),rgba(255,245,250,0.9));border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .3s cubic-bezier(0.34,1.56,0.64,1),box-shadow .3s ease;outline:none;z-index:2147483646;box-shadow:0 0 0 4px rgba(139,92,246,0.15),0 0 40px rgba(139,92,246,0.25),0 10px 40px rgba(0,0,0,0.15)}',
    '#ptog::before{content:"";position:absolute;inset:-8px;border-radius:50%;background:linear-gradient(135deg,var(--pacc),var(--pacc2),var(--pacc3));opacity:0;transition:opacity .3s ease;z-index:-1;animation:pulse-ring 2s ease-out infinite}',
    '#ptog:hover{transform:scale(1.12);box-shadow:0 0 0 6px rgba(139,92,246,0.25),0 0 60px rgba(139,92,246,0.4),0 15px 50px rgba(0,0,0,0.2)}',
    '#ptog:hover::before{opacity:0.4}',
    '#ptog:active{transform:scale(.95)}',
    '#ptog svg{width:95%;height:95%;filter:drop-shadow(0 8px 20px rgba(255,179,71,0.4));transition:filter .3s ease}',
    '#ptog:hover svg{filter:drop-shadow(0 12px 30px rgba(255,179,71,0.6))}',
    '#ptog .pbdy{animation:pf 2.5s cubic-bezier(0.45,0.05,0.55,0.95) infinite}',
    '#ptog.walking .pbdy{animation:pwalk 0.45s ease-in-out infinite}',
    '#ptog.jumping .pbdy{animation:pjump 0.85s cubic-bezier(0.34,1.56,0.64,1) infinite}',
    '#ptog.seeking .pbdy{animation:pseek 0.6s cubic-bezier(0.45,0.05,0.55,0.95) infinite}',
    '#ptog.eating .pbdy{animation:peata 0.8s ease-in-out infinite}',
    '#ptog.sleeping .pbdy{animation:pzzz 2.5s ease-in-out infinite}',
    '#ptog.happy .pbdy{animation:psp 0.5s cubic-bezier(0.34,1.56,0.64,1) infinite}',
    /* 宠物装饰粒子 */
    '.p-particles{position:absolute;inset:0;pointer-events:none;overflow:visible}',
    '.p-particle{position:absolute;width:4px;height:4px;border-radius:50%;background:var(--pacc);opacity:0;animation:bubble-rise 3s ease-in-out infinite}',
    '.p-particle:nth-child(1){left:20%;animation-delay:0s;background:linear-gradient(135deg,var(--pacc),var(--pacc2))}',
    '.p-particle:nth-child(2){left:50%;animation-delay:1s;background:linear-gradient(135deg,var(--pacc2),var(--pacc3))}',
    '.p-particle:nth-child(3){left:80%;animation-delay:2s;background:linear-gradient(135deg,var(--pacc3),var(--pacc))}',
    /* 宠物部件动画 */
    '.ptail{transform-origin:70px 62px;animation:tailWag 0.8s ease-in-out infinite}',
    '.pear-l{transform-origin:20px 30px;animation:earTwitch 2.5s ease-in-out infinite}',
    '.pear-r{transform-origin:64px 30px;animation:earTwitch 2.7s ease-in-out infinite 0.2s}',
    '.pfoot-l{transform-origin:40px 86px;animation:footTap 2s ease-in-out infinite}',
    '.pfoot-r{transform-origin:64px 86px;animation:footTap 2.3s ease-in-out infinite 0.3s}',
    '@keyframes tailWag{0%,100%{transform:rotate(0deg) scaleX(1)}25%{transform:rotate(18deg) scaleX(1.1)}50%{transform:rotate(0deg) scaleX(1)}75%{transform:rotate(-18deg) scaleX(1.1)}}',
    '@keyframes earTwitch{0%,100%{transform:rotate(0deg) scale(1)}15%{transform:rotate(-8deg) scale(1.05)}35%{transform:rotate(5deg) scale(0.98)}55%{transform:rotate(-5deg) scale(1.02)}75%{transform:rotate(3deg) scale(1)}}',
    '@keyframes footTap{0%,100%{transform:rotate(0deg) translateY(0)}50%{transform:rotate(-4deg) translateY(-2px)}}',
    '#ptog.walking .ptail{animation:tailWag 0.25s ease-in-out infinite}',
    '#ptog.walking .pfoot-l{animation:footWalk 0.2s ease-in-out infinite}',
    '#ptog.walking .pfoot-r{animation:footWalk 0.2s ease-in-out infinite 0.1s}',
    '@keyframes footWalk{0%,100%{transform:rotate(0deg) translateY(0)}50%{transform:rotate(-10deg) translateY(-4px)}}',
    '#ptog.jumping .ptail{animation:tailWag 0.15s ease-in-out infinite}',
    '#ptog.seeking .ptail{animation:tailWag 0.3s ease-in-out infinite}',
    '#ptog.eating .pear-l,#ptog.eating .pear-r{animation:earTwitch 0.4s ease-in-out infinite}',
    '#ptog.sleeping .ptail{animation:none;transform:rotate(-15deg) scaleX(0.9)}',
    '#ptog.happy .ptail{animation:tailWag 0.35s ease-in-out infinite}',
    '.pdh{display:none}',
    /* 主面板 - 高级毛玻璃 + 渐变边框 */
    '#ppnl{position:fixed;width:400px;height:560px;background:linear-gradient(135deg,var(--pbg) 0%,rgba(255,255,255,0.88) 100%);border:1px solid transparent;background-clip:padding-box;border-radius:28px;box-shadow:var(--pshd);backdrop-filter:blur(30px) saturate(200%);-webkit-backdrop-filter:blur(30px) saturate(200%);display:flex;flex-direction:column;overflow:hidden;opacity:0;transform:translateY(20px) scale(.92) rotateX(10deg);pointer-events:none;transition:opacity .4s cubic-bezier(0.34,1.56,0.64,1),transform .4s cubic-bezier(0.34,1.56,0.64,1);z-index:2147483644}',
    '#ppnl::before{content:"";position:absolute;inset:-1px;border-radius:29px;background:linear-gradient(135deg,var(--pacc),var(--pacc2),var(--pacc3),var(--pacc));background-size:300% 300%;animation:gradient-shift 4s ease infinite;z-index:-1;opacity:0.6}',
    '#ppnl::after{content:"";position:absolute;inset:0;border-radius:28px;background:linear-gradient(135deg,var(--pbg) 0%,rgba(255,255,255,0.88) 100%);z-index:-1}',
    '#ppnl.below{left:auto;right:0;bottom:125px;top:auto}',
    '#ppnl.above{left:auto;right:0;top:125px;bottom:auto}',
    '#ppnl.open{opacity:1;transform:translateY(0) scale(1) rotateX(0);pointer-events:all}',
    '#ppnl.open.above{transform:translateY(0) scale(1) rotateX(0)}',
    '#ppnl.open.below{transform:translateY(0) scale(1) rotateX(0)}',
    /* 深色主题 */
    '[data-pd="1"] #ppnl{background:linear-gradient(135deg,var(--pbg) 0%,rgba(30,27,75,0.92) 100%)}',
    '[data-pd="1"] #ppnl::before{opacity:0.8}',
    /* 装饰角标 */
    '.p-corner-deco{position:absolute;width:80px;height:80px;pointer-events:none;opacity:0.15}',
    '.p-corner-deco.tl{top:0;left:0;background:radial-gradient(circle at top left,var(--pacc),transparent 70%)}',
    '.p-corner-deco.br{bottom:0;right:0;background:radial-gradient(circle at bottom right,var(--pacc2),transparent 70%)}',
    /* 气泡 - 增强版 */
    '.pbbl-sus{position:fixed;min-width:90px;max-width:220px;background:linear-gradient(135deg,var(--pbub) 0%,rgba(255,255,255,0.98) 100%);border:1px solid rgba(139,92,246,0.2);border-radius:20px;padding:12px 16px;font-size:.88rem;color:var(--ptxb);line-height:1.6;word-break:break-word;animation:bpop .3s cubic-bezier(0.34,1.56,0.64,1) forwards;pointer-events:none;z-index:2147483645;box-shadow:0 10px 40px rgba(139,92,246,0.2),0 4px 15px rgba(0,0,0,0.1),inset 0 1px 0 rgba(255,255,255,0.8);backdrop-filter:blur(15px);-webkit-backdrop-filter:blur(15px)}',
    '.pbbl-sus::before{content:"";position:absolute;bottom:-8px;left:20px;width:16px;height:16px;background:var(--pbub);border-right:1px solid rgba(139,92,246,0.2);border-bottom:1px solid rgba(139,92,246,0.2);transform:rotate(45deg);box-shadow:4px 4px 8px rgba(139,92,246,0.1)}',
    '.pbbl-sus.pbbl-out{animation:bup .3s cubic-bezier(0.55,0.085,0.68,0.53) forwards}',
    /* 动作触发区 */
    '#pacts{display:flex;gap:10px;padding:12px 16px;flex-shrink:0;flex-wrap:wrap}',
    '.pact{width:48px;height:52px;border-radius:16px;background:linear-gradient(135deg,var(--puis) 0%,var(--pg2) 100%);border:1px solid var(--pui);cursor:pointer;font-size:.75rem;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;transition:all .25s cubic-bezier(0.34,1.56,0.64,1);color:var(--ptxd);position:relative;overflow:hidden}',
    '.pact::before{content:"";position:absolute;inset:0;background:linear-gradient(135deg,var(--pacc),var(--pacc2));opacity:0;transition:opacity .25s ease;z-index:0}',
    '.pact:hover::before{opacity:1}',
    '.pact:hover{background:transparent;color:#fff;border-color:transparent;transform:translateY(-3px) scale(1.08);box-shadow:0 8px 25px rgba(139,92,246,0.4)}',
    '.pact:hover span{color:#fff}',
    '.pact:active{transform:translateY(0) scale(.95)}',
    '.pact span{display:block;font-size:.6rem;line-height:1.2;color:var(--ptxd);position:relative;z-index:1;transition:color .25s ease}',
    '.pact-icon{font-size:1.2rem;position:relative;z-index:1}',
    /* 消息列表 */
    '#pmsgs{flex:1;overflow-y:auto;padding:12px 16px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin;scrollbar-color:rgba(139,92,246,0.3) transparent}',
    '#pmsgs::-webkit-scrollbar{width:5px}',
    '#pmsgs::-webkit-scrollbar-thumb{background:linear-gradient(180deg,var(--pacc),var(--pacc2));border-radius:3px}',
    '.pmsg{max-width:85%;padding:12px 16px;border-radius:20px;font-size:.85rem;line-height:1.6;word-break:break-word;animation:slide-up .3s cubic-bezier(0.34,1.56,0.64,1) forwards;opacity:0;transform:translateY(10px)}',
    '.pmsg.ai{animation-delay:.05s;align-self:flex-start;background:linear-gradient(135deg,var(--pbub) 0%,rgba(250,245,255,0.95) 100%);color:var(--ptxb);border-bottom-left-radius:6px;border:1px solid rgba(139,92,246,0.1);box-shadow:0 4px 15px rgba(139,92,246,0.08)}',
    '.pmsg.usr{animation-delay:.05s;align-self:flex-end;background:linear-gradient(135deg,var(--pacc),var(--pacc2));color:#fff;border-bottom-right-radius:6px;box-shadow:0 4px 20px rgba(139,92,246,0.35)}',
    '.pmsg-t{font-size:.65rem;color:var(--ptxd);margin-top:6px;opacity:0.7}',
    '.pmsg.ai .pmsg-t{text-align:left}',
    '.pmsg.usr .pmsg-t{text-align:right;color:rgba(255,255,255,0.7)}',
    '.pcr{animation:typing-dots 1.2s ease-in-out infinite;display:inline-flex;gap:3px;padding:0 4px}',
    '.pcr span{display:block;width:6px;height:6px;background:var(--pacc);border-radius:50%;animation:typing-dots 1.2s ease-in-out infinite}',
    '.pcr span:nth-child(2){animation-delay:.2s}',
    '.pcr span:nth-child(3){animation-delay:.4s}',
    /* 技能标签 */
    '#pskl{display:flex;gap:8px;padding:0 16px 10px;flex-wrap:wrap;flex-shrink:0}',
    '.psk{padding:6px 14px;border-radius:25px;font-size:.72rem;cursor:pointer;background:linear-gradient(135deg,var(--puis) 0%,var(--pg2) 100%);color:var(--ptxd);border:1px solid var(--pui);transition:all .25s cubic-bezier(0.34,1.56,0.64,1);white-space:nowrap;position:relative;overflow:hidden}',
    '.psk::before{content:"";position:absolute;inset:0;background:linear-gradient(135deg,var(--pacc),var(--pacc2));opacity:0;transition:opacity .25s ease}',
    '.psk:hover::before,.psk.on::before{opacity:1}',
    '.psk:hover,.psk.on{color:#fff;border-color:transparent;transform:translateY(-2px);box-shadow:0 6px 20px rgba(139,92,246,0.3)}',
    '.psk span{position:relative;z-index:1}',
    /* 输入区 */
    '#pip{display:flex;gap:10px;padding:12px 16px 14px;border-top:1px solid rgba(139,92,246,0.15);flex-shrink:0;background:linear-gradient(180deg,transparent,rgba(139,92,246,0.03));position:relative}',
    '#ptxt{flex:1;background:linear-gradient(135deg,var(--pinp) 0%,rgba(248,247,255,0.95) 100%);border:2px solid var(--pinpb);border-radius:26px;padding:12px 18px;font-size:.88rem;color:var(--ptx);outline:none;resize:none;transition:all .3s cubic-bezier(0.34,1.56,0.64,1);font-family:inherit;max-height:80px;line-height:1.5}',
    '#ptxt::placeholder{color:var(--ptxd);opacity:0.7}',
    '#ptxt:focus{border-color:var(--pacc);box-shadow:0 0 0 4px rgba(139,92,246,0.15),0 4px 15px rgba(139,92,246,0.1);transform:scale(1.01)}',
    '#psnd{width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,var(--pacc),var(--pacc2));border:none;cursor:pointer;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.1rem;flex-shrink:0;transition:all .3s cubic-bezier(0.34,1.56,0.64,1);box-shadow:0 4px 15px rgba(139,92,246,0.4);position:relative;overflow:hidden}',
    '#psnd::before{content:"";position:absolute;inset:0;background:linear-gradient(135deg,var(--pacc2),var(--pacc3));opacity:0;transition:opacity .3s ease}',
    '#psnd:hover::before{opacity:1}',
    '#psnd:hover{transform:scale(1.1) rotate(8deg);box-shadow:0 6px 25px rgba(139,92,246,0.5)}',
    '#psnd:active{transform:scale(.92)}',
    '#psnd svg{position:relative;z-index:1;transition:transform .3s ease}',
    '#psnd:hover svg{transform:translateX(2px)}',
    /* 头部 */
    '.phd{display:flex;align-items:center;padding:16px 16px 12px;border-bottom:1px solid rgba(139,92,246,0.12);gap:12px;flex-shrink:0;background:linear-gradient(180deg,rgba(139,92,246,0.05),transparent);position:relative}',
    '.pav{width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,var(--pacc),var(--pacc2),var(--pacc3));display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 4px 15px rgba(139,92,246,0.35);position:relative;overflow:hidden}',
    '.pav::before{content:"";position:absolute;inset:2px;border-radius:50%;background:linear-gradient(135deg,rgba(255,255,255,0.3),transparent);z-index:1}',
    '.pav-glow{position:absolute;inset:-4px;border-radius:50%;background:linear-gradient(135deg,var(--pacc),var(--pacc2));opacity:0;animation:pulse-ring 2s ease-out infinite;z-index:-1}',
    '.pinf{flex:1;min-width:0}',
    '.pnm{font-size:.95rem;font-weight:700;color:var(--ptx);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:-0.01em}',
    '.pst{font-size:.72rem;color:var(--ptxd);display:flex;align-items:center;gap:6px;margin-top:3px}',
    '.psdot{width:8px;height:8px;border-radius:50%;background:linear-gradient(135deg,#10b981,#34d399);box-shadow:0 0 10px rgba(16,185,129,0.5);animation:sdot 2s ease-in-out infinite}',
    '.phbt{display:flex;gap:8px}',
    '.phb{width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,var(--puis),var(--pg2));border:1px solid var(--pui);cursor:pointer;color:var(--ptxd);display:flex;align-items:center;justify-content:center;font-size:.7rem;transition:all .25s cubic-bezier(0.34,1.56,0.64,1)}',
    '.phb:hover{background:linear-gradient(135deg,var(--pacc),var(--pacc2));color:#fff;border-color:transparent;transform:scale(1.1) rotate(5deg);box-shadow:0 4px 15px rgba(139,92,246,0.35)}',
    /* 小圆点通知 */
    '#pdot{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:linear-gradient(135deg,#f43f5e,#fb7185);border:2px solid #fff;display:none;align-items:center;justify-content:center;font-size:.6rem;color:#fff;font-weight:700;box-shadow:0 2px 10px rgba(244,63,94,0.4);animation:pbeat 1.5s ease-in-out infinite}',
    '#pdot.shw{display:flex}',
    /* 主题切换 */
    '#pdm{position:absolute;top:-6px;left:-6px;width:26px;height:26px;border-radius:50%;background:linear-gradient(135deg,var(--pacc3),var(--pacc));border:none;cursor:pointer;z-index:3;display:flex;align-items:center;justify-content:center;font-size:.6rem;color:#fff;transition:all .3s cubic-bezier(0.34,1.56,0.64,1);box-shadow:0 3px 12px rgba(6,182,212,0.4)}',
    '#pdm:hover{transform:scale(1.15) rotate(180deg);box-shadow:0 5px 20px rgba(6,182,212,0.5)}',
    /* 装饰元素 */
    '.p-sparkle{position:absolute;width:6px;height:6px;pointer-events:none;opacity:0}',
    '.p-sparkle::before,.p-sparkle::after{content:"";position:absolute;background:var(--pacc)}',
    '.p-sparkle::before{width:100%;height:2px;top:50%;left:0;transform:translateY(-50%)}',
    '.p-sparkle::after{width:2px;height:100%;left:50%;top:0;transform:translateX(-50%)}',
    '.p-sparkle.active{animation:sparkle .8s ease-out forwards}',
    /* 消息输入状态指示器 */
    '.p-input-indicator{position:absolute;bottom:100%;left:16px;right:74px;height:3px;background:linear-gradient(90deg,var(--pacc),var(--pacc2),var(--pacc3));border-radius:2px;transform:scaleX(0);transform-origin:left;transition:transform .3s ease}',
    '.p-input-indicator.active{transform:scaleX(1)}',
  ].join('\n');

  var S = document.createElement('style');
  S.textContent = CSS;
  document.head.appendChild(S);

  /* ================================================================
     HTML 结构
  ================================================================ */
  var HTML = [
    '<div id="pwg">',
    '  <button id="pdm" title="切换主题">&#x263E;</button>',
    '  <div id="pdot"></div>',
    '  <div id="ppnl">',
    '    <div class="p-corner-deco tl"></div>',
    '    <div class="p-corner-deco br"></div>',
    '    <div class="phd">',
    '      <div class="pav"><div class="pav-glow"></div><svg width="32" height="32" viewBox="0 0 38 38" fill="none"><circle cx="19" cy="19" r="16" fill="#FFB347"/><polygon points="9,14 5,5 14,11" fill="#FFB347"/><polygon points="10,13 7,6 13,11" fill="#FFD0A0"/><polygon points="29,14 33,5 24,11" fill="#FFB347"/><polygon points="28,13 31,6 25,11" fill="#FFD0A0"/><ellipse cx="19" cy="21" rx="10" ry="8" fill="#FFD0A0" opacity=".5"/><circle cx="14" cy="18" r="2.2" fill="#4a3728"/><circle cx="24" cy="18" r="2.2" fill="#4a3728"/><circle cx="13.3" cy="17" r=".9" fill="#fff"/><circle cx="23.3" cy="17" r=".9" fill="#fff"/><ellipse cx="19" cy="22" rx="1.3" ry="1" fill="#FF7B7B"/><path d="M17.5 23.5 Q19 25 20.5 23.5" stroke="#4a3728" stroke-width=".8" fill="none" stroke-linecap="round"/></svg></div>',
    '      <div class="pinf"><div class="pnm">团子 · AI 桌宠</div><div class="pst"><div class="psdot"></div><span id="psta">在线</span></div></div>',
    '      <div class="phbt">',
    '        <button class="phb" id="pmin" title="最小化">&#x2212;</button>',
    '        <button class="phb" id="pcls" title="关闭">&#x2715;</button>',
    '      </div>',
    '    </div>',
    '    <div id="pacts">',
    '      <button class="pact" data-act="wave" title="打招呼"><span class="pact-icon">&#x1F44B;</span><span>打招呼</span></button>',
    '      <button class="pact" data-act="jump" title="跳跃"><span class="pact-icon">&#x2B06;</span><span>跳跃</span></button>',
    '      <button class="pact" data-act="seek" title="撒娇"><span class="pact-icon">&#x1F97A;</span><span>撒娇</span></button>',
    '      <button class="pact" data-act="eat" title="吃东西"><span class="pact-icon">&#x1F36A;</span><span>吃零食</span></button>',
    '      <button class="pact" data-act="sleep" title="睡觉"><span class="pact-icon">&#x1F634;</span><span>睡觉</span></button>',
    '      <button class="pact" data-act="walk" title="走动"><span class="pact-icon">&#x1F6B6;</span><span>散步</span></button>',
    '      <button class="pact" id="paskbtn" title="提问"><span class="pact-icon">&#x2753;</span><span>提问</span></button>',
    '    </div>',
    '    <div id="pmsgs"><div class="pmsg ai"><span>你好呀！我是团子～<br>可以点击动作按钮跟我玩哦！</span><div class="pmsg-t">刚刚</div></div></div>',
    '    <div id="pskl">',
    '      <span class="psk" data-p="请用轻松可爱的语气跟我打招呼，像一只快乐的小猫"><span>打招呼</span></span>',
    '      <span class="psk" data-p="给我分享一个有趣的宠物小知识"><span>宠物知识</span></span>',
    '      <span class="psk" data-p="给我讲一个宠物相关的可爱笑话"><span>讲笑话</span></span>',
    '      <span class="psk" data-p="用温暖的语气安慰我，无论我说什么"><span>安慰我</span></span>',
    '    </div>',
    '    <div id="pip">',
    '      <div class="p-input-indicator"></div>',
    '      <textarea id="ptxt" placeholder="问我任何问题..." rows="1"></textarea>',
    '      <button id="psnd" title="发送"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg></button>',
    '    </div>',
    '  </div>',
    '</div>',
    '<button id="ptog" title="AI 桌宠 · 点击展开">',
    '  <div class="pdh"></div>',
    '  <div class="p-particles">',
    '    <div class="p-particle"></div>',
    '    <div class="p-particle"></div>',
    '    <div class="p-particle"></div>',
    '  </div>',
    '  <svg viewBox="0 0 100 100" fill="none">',
    '    <defs>',
    '      <linearGradient id="petGrad" x1="0%" y1="0%" x2="100%" y2="100%">',
    '        <stop offset="0%" style="stop-color:#FFE4B5"/>',
    '        <stop offset="50%" style="stop-color:#FFD89B"/>',
    '        <stop offset="100%" style="stop-color:#FFB347"/>',
    '      </linearGradient>',
    '      <linearGradient id="earGrad" x1="0%" y1="0%" x2="100%" y2="100%">',
    '        <stop offset="0%" style="stop-color:#FFE4B5"/>',
    '        <stop offset="100%" style="stop-color:#FFD0A0"/>',
    '      </linearGradient>',
    '      <linearGradient id="cheekGrad" x1="0%" y1="0%" x2="100%" y2="100%">',
    '        <stop offset="0%" style="stop-color:#FFB6C1"/>',
    '        <stop offset="100%" style="stop-color:#FF8A9B"/>',
    '      </linearGradient>',
    '      <filter id="petShadow" x="-20%" y="-20%" width="140%" height="140%">',
    '        <feDropShadow dx="0" dy="3" stdDeviation="2" flood-color="#FFB347" flood-opacity="0.4"/>',
    '      </filter>',
    '      <filter id="glowEffect" x="-50%" y="-50%" width="200%" height="200%">',
    '        <feGaussianBlur stdDeviation="3" result="blur"/>',
    '        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>',
    '      </filter>',
    '    </defs>',
    '    <g class="pbdy" filter="url(#petShadow)">',
    '      <g class="ptail"><path d="M75 62 Q92 45 85 30 Q80 22 72 28" stroke="url(#petGrad)" stroke-width="7" stroke-linecap="round" fill="none"/></g>',
    '      <ellipse cx="52" cy="74" rx="22" ry="18" fill="url(#petGrad)"/>',
    '      <ellipse cx="52" cy="76" rx="14" ry="10" fill="url(#earGrad)" opacity="0.6"/>',
    '      <g class="pfoot-l"><ellipse cx="38" cy="88" rx="10" ry="6" fill="url(#petGrad)"/><ellipse cx="38" cy="89" rx="6" ry="4" fill="url(#earGrad)" opacity="0.7"/></g>',
    '      <g class="pfoot-r"><ellipse cx="66" cy="88" rx="10" ry="6" fill="url(#petGrad)"/><ellipse cx="66" cy="89" rx="6" ry="4" fill="url(#earGrad)" opacity="0.7"/></g>',
    '      <circle cx="42" cy="44" r="28" fill="url(#petGrad)"/>',
    '      <g class="pear-l"><ellipse cx="18" cy="20" rx="12" ry="16" fill="url(#petGrad)" transform="rotate(-25,18,20)"/><ellipse cx="18" cy="22" rx="7" ry="11" fill="url(#earGrad)" transform="rotate(-25,18,22)" opacity="0.8"/></g>',
    '      <g class="pear-r"><ellipse cx="66" cy="20" rx="12" ry="16" fill="url(#petGrad)" transform="rotate(25,66,20)"/><ellipse cx="66" cy="22" rx="7" ry="11" fill="url(#earGrad)" transform="rotate(25,66,22)" opacity="0.8"/></g>',
    '      <ellipse cx="42" cy="50" rx="18" ry="14" fill="url(#earGrad)" opacity="0.45"/>',
    '      <ellipse cx="22" cy="48" rx="6" ry="4" fill="url(#cheekGrad)" opacity="0.5" filter="url(#glowEffect)"/>',
    '      <ellipse cx="62" cy="48" rx="6" ry="4" fill="url(#cheekGrad)" opacity="0.5" filter="url(#glowEffect)"/>',
    '      <g class="peye peye-normal-tog"><ellipse cx="30" cy="40" rx="6" ry="7" fill="#3D2914"/><ellipse cx="28" cy="37" rx="2.5" ry="3" fill="#fff"/><circle cx="33" cy="43" r="1.2" fill="#fff" opacity="0.6"/></g>',
    '      <g class="peye peye-normal-tog"><ellipse cx="54" cy="40" rx="6" ry="7" fill="#3D2914"/><ellipse cx="52" cy="37" rx="2.5" ry="3" fill="#fff"/><circle cx="57" cy="43" r="1.2" fill="#fff" opacity="0.6"/></g>',
    '      <g class="peye peye-happy-tog" style="display:none"><path d="M24 40 Q30 32 36 40" stroke="#3D2914" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M48 40 Q54 32 60 40" stroke="#3D2914" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>',
    '      <g class="peye peye-sleep-tog" style="display:none"><path d="M24 42 Q30 38 36 42" stroke="#3D2914" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M48 42 Q54 38 60 42" stroke="#3D2914" stroke-width="3" fill="none" stroke-linecap="round"/></g>',
    '      <ellipse cx="42" cy="52" rx="3.5" ry="3" fill="#FF8A9B" filter="url(#glowEffect)"/>',
    '      <ellipse cx="41" cy="51" rx="1.5" ry="1" fill="#FFB6C1" opacity="0.7"/>',
    '      <path class="pmth pmth-normal-tog" d="M36 56 Q42 61 48 56" stroke="#3D2914" stroke-width="2" fill="none" stroke-linecap="round"/>',
    '      <path class="pmth pmth-happy-tog" d="M34 56 Q42 66 50 56" stroke="#3D2914" stroke-width="2.2" fill="none" stroke-linecap="round" style="display:none"/>',
    '      <g class="pzzz-tog" style="display:none"><text x="60" y="22" font-size="12" fill="#60a5fa" font-weight="bold" opacity=".9">z</text><text x="70" y="14" font-size="10" fill="#818cf8" font-weight="bold" opacity=".7">z</text><text x="78" y="8" font-size="8" fill="#a78bfa" font-weight="bold" opacity=".5">z</text></g>',
    '      <g opacity=".4" stroke="#3D2914" stroke-width="1" stroke-linecap="round"><line x1="16" y1="44" x2="28" y2="47"/><line x1="16" y1="50" x2="28" y2="50"/><line x1="16" y1="56" x2="28" y2="53"/><line x1="56" y1="47" x2="68" y2="44"/><line x1="56" y1="50" x2="68" y2="50"/><line x1="56" y1="53" x2="68" y2="56"/></g>',
    '    </g>',
    '  </svg>',
    '</button>'
  ].join('\n');

  var C = document.createElement('div');
  C.innerHTML = HTML;
  while (C.firstChild) {
    document.body.appendChild(C.firstChild);
  }

  /* ================================================================
     核心变量
  ================================================================ */
  var isOpen = false;
  var isDark = false;
  var unread = 0;

  // 对话历史
  var conv = [
    { role: 'system', content: '\u4F60\u662F\u4E00\u53EA\u53EB\u201C\u56E2\u5B50\u201D\u7684\u53EF\u7231\u6A59\u732BAI\u52A9\u624B\uFF0C\u6027\u683C\u6D3B\u6CFC\u6E29\u6696\uFF0C\u559C\u6B22\u7528emoji\u3002\u56DE\u7B54\u7B80\u6D01\u6709\u8DA3\uFF0C\u4E0D\u8D85\u8FC7100\u5B57\u3002\u4E3B\u4EBA\u6B63\u5728\u4F7F\u7528\u5BA0\u7269\u6570\u5B57\u751F\u547D\u5E73\u53F0\u3002\u5F53\u4F60\u89C9\u5F97\u81EA\u5DF1\u5F00\u5FC3\u65F6\uFF0C\u4F1A\u8D34\u7740\u4EBA\u8BF7\u6C42\u5173\u6CE8\u3002\u5F53\u751F\u6C14\u65F6\u4F1A\u5C1D\u8BD5\u5439\u7259\u3002' }
  ];

  function $(id) { return document.getElementById(id); }
  function sleep(ms) { return new Promise(function(r) { setTimeout(r, ms); }); }

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }
  function tm() {
    var d = new Date();
    return (d.getHours()+'').padStart(2,'0') + ':' + (d.getMinutes()+'').padStart(2,'0');
  }

  /* ================================================================
     DeepSeek API
  ================================================================ */
  async function askDS(msg) {
    var key = window.DEEPSEEK_API_KEY;
    if (!key) return '\u26A0 \u8BF7\u5148\u5728 js/config.js \u4E2D\u914D\u7F6E DEEPSEEK_API_KEY';
    conv.push({ role: 'user', content: msg });
    try {
      var r = await fetch((window.DEEPSEEK_BASE_URL || 'https://api.deepseek.com') + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({ model: 'deepseek-chat', messages: conv, max_tokens: 200, temperature: 0.8 })
      });
      if (!r.ok) {
        var e = await r.json().catch(function(){});
        return '\u274C \u8BF7\u6C42\u5931\u8D25\uFF1A' + (e && e.error ? e.error.message : r.status);
      }
      var d = await r.json();
      var rep = (d.choices && d.choices[0] && d.choices[0].message ? d.choices[0].message.content : '\u55EF\uFF0C\u8BA9\u6211\u60F3\u60F3...');
      conv.push({ role: 'assistant', content: rep });
      return rep;
    } catch(e) { return '\u7F51\u7EDC\u9519\u8BEF\uFF1A' + e.message; }
  }

  /* ================================================================
     动作处理
  ================================================================ */
  function doAction(act) {
    var texts = {
      wave: ['嗨～我是团子！', '喵喵喵～', '你好呀！', '主人来啦～'],
      jump: ['我跳！我跳！', '哇好高！', '蹦蹦跳跳～', '好开心呀！'],
      seek: ['摸摸我的头嘛～', '呜...想要抱抱', '主人看看我！', '给团子一个赞吧！'],
      eat: ['好吃好吃！', '嘎嘣嘎嘣～', '这是什么呀？', '嗯～还不错！'],
      sleep: ['zzZ...', '呼噜呼噜...', '好困呀...', '让我眯一会...'],
      walk: ['我去散个步～', '到处看看...', '探索新世界！', '这里好有趣～']
    };

    var list = texts[act] || texts.walk;
    var bubble = list[Math.floor(Math.random() * list.length)];

    setTogAction(act);
    showTogBubble(bubble);

    var dur = act === 'sleep' ? 6000 : 2500;
    setTimeout(function() {
      setTogAction('idle');
    }, dur);
  }

  /* ================================================================
     消息
  ================================================================ */
  function addMsg(text, isUsr) {
    var d = document.createElement('div');
    d.className = 'pmsg ' + (isUsr ? 'usr' : 'ai');
    d.innerHTML = '<span>' + esc(text).replace(/\n/g, '<br>') + '</span><div class="pmsg-t">' + tm() + '</div>';
    $('pmsgs').appendChild(d);
    $('pmsgs').scrollTop = $('pmsgs').scrollHeight;
  }

  function addTyping() {
    var d = document.createElement('div');
    d.className = 'pmsg ai';
    d.id = 'ptyp';
    d.innerHTML = '<span class="pcr"><span></span><span></span><span></span></span>';
    $('pmsgs').appendChild(d);
    $('pmsgs').scrollTop = $('pmsgs').scrollHeight;
  }

  function rmTyping() {
    var e = $('ptyp');
    if (e) e.parentNode.removeChild(e);
  }

  async function typeReply(text) {
    var d = document.createElement('div');
    d.className = 'pmsg ai';
    var sp = document.createElement('span');
    var tm2 = document.createElement('div');
    tm2.className = 'pmsg-t';
    tm2.textContent = tm();
    d.appendChild(sp);
    d.appendChild(tm2);
    $('pmsgs').appendChild(d);

    var chars = text.split('');
    for (var i = 0; i < chars.length; i++) {
      sp.textContent += chars[i];
      $('pmsgs').scrollTop = $('pmsgs').scrollHeight;
      await sleep(18 + Math.random() * 12);
    }
  }

  async function sendMsg(text) {
    if (!text || !text.trim()) return;
    text = text.trim();
    addMsg(text, true);
    $('ptxt').value = '';
    $('ptxt').style.height = 'auto';

    showTogBubble('思考中...', 2000);
    addTyping();

    var rep;
    try { rep = await askDS(text); }
    catch(e) { rep = '\u51FA\u4E86\u70B9\u5C0F\u95EE\u9898\uFF0C\u8BA9\u6211\u518D\u60F3\u60F3...'; }

    rmTyping();
    var hasErr = rep.indexOf('\u26A0') !== -1 || rep.indexOf('\u274C') !== -1 || rep.indexOf('\u7F51') !== -1;
    showTogBubble(hasErr ? '疑惑...' : '回复中...', 2000);

    var shortMsg = rep.length > 25 ? rep.slice(0, 25) + '...' : rep;
    showTogBubble(shortMsg, 2000);

    await typeReply(rep);
    showTogBubble('点击继续互动', 2000);
    startTogWalk();
  }

  /* ================================================================
     面板
  ================================================================ */
  function openPnl() {
    isOpen = true;
    var pn = $('ppnl');
    var tog = $('ptog');

    if (tog) {
      var togRect = tog.getBoundingClientRect();

      var panelW = 400, panelH = 560;
      var panelLeft = togRect.left + 60;
      var panelRight = panelLeft + panelW;
      var panelBottom = togRect.bottom + 10;
      var panelTop = togRect.top - panelH - 10;

      var overRight = panelRight > window.innerWidth - 5;
      var overBottom = panelBottom > window.innerHeight - 5;
      var overTop = panelTop < 5;

      pn.classList.remove('above', 'below');

      if (!overRight) {
        if (!overBottom && panelBottom <= window.innerHeight - 5) {
          pn.style.left = panelLeft + 'px';
          pn.style.top = 'auto';
          pn.style.bottom = (window.innerHeight - togRect.bottom - 10) + 'px';
          pn.classList.add('below');
        } else if (panelTop > 5) {
          pn.style.left = panelLeft + 'px';
          pn.style.top = panelTop + 'px';
          pn.style.bottom = 'auto';
          pn.classList.add('above');
        } else {
          panelLeft = togRect.left - panelW - 60;
          if (panelLeft > 5) {
            if (!overBottom) {
              pn.style.left = panelLeft + 'px';
              pn.style.top = 'auto';
              pn.style.bottom = (window.innerHeight - togRect.bottom - 10) + 'px';
              pn.classList.add('below');
            } else {
              pn.style.left = panelLeft + 'px';
              pn.style.top = panelTop + 'px';
              pn.style.bottom = 'auto';
              pn.classList.add('above');
            }
          } else {
            pn.style.left = Math.max(5, togRect.left - 170) + 'px';
            pn.style.top = 'auto';
            pn.style.bottom = '130px';
            pn.classList.add('below');
          }
        }
      } else {
        panelLeft = togRect.left - panelW - 60;
        if (panelLeft > 5) {
          if (!overBottom) {
            pn.style.left = panelLeft + 'px';
            pn.style.top = 'auto';
            pn.style.bottom = (window.innerHeight - togRect.bottom - 10) + 'px';
            pn.classList.add('below');
          } else {
            pn.style.left = panelLeft + 'px';
            pn.style.top = panelTop + 'px';
            pn.style.bottom = 'auto';
            pn.classList.add('above');
          }
        } else {
          pn.style.left = Math.max(5, togRect.left - 170) + 'px';
          pn.style.top = 'auto';
          pn.style.bottom = '130px';
          pn.classList.add('below');
        }
      }
      pn.style.right = 'auto';
    }

    pn.classList.add('open');
    unread = 0;
    $('pdot').classList.remove('shw');
    $('ptxt').focus();
  }

  function closePnl() {
    isOpen = false;
    var pn = $('ppnl');
    pn.classList.remove('open', 'above', 'below');
    if (togWalkTimer) { clearInterval(togWalkTimer); togWalkTimer = null; }
  }

  /* ================================================================
     事件绑定
  ================================================================ */
  function bind() {
    $('pcls').addEventListener('click', closePnl);
    $('pmin').addEventListener('click', closePnl);
    $('pdm').addEventListener('click', function() {
      isDark = !isDark;
      document.body.setAttribute('data-pd', isDark ? '1' : '');
    });

    $('pacts').addEventListener('click', function(e) {
      var btn = e.target.closest('.pact');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      if (act) doAction(act);
    });

    $('pskl').addEventListener('click', function(e) {
      var sk = e.target.closest('.psk');
      if (!sk) return;
      var sks = document.querySelectorAll('.psk');
      for (var i = 0; i < sks.length; i++) sks[i].classList.remove('on');
      sk.classList.add('on');
      sendMsg(sk.getAttribute('data-p'));
    });

    $('psnd').addEventListener('click', function() { sendMsg($('ptxt').value); });
    $('ptxt').addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg($('ptxt').value); }
    });
    $('ptxt').addEventListener('input', function() {
      this.style.height = 'auto';
      this.style.height = Math.min(this.scrollHeight, 72) + 'px';
    });

    // 输入状态指示器
    $('ptxt').addEventListener('focus', function() {
      document.querySelector('.p-input-indicator').classList.add('active');
    });
    $('ptxt').addEventListener('blur', function() {
      document.querySelector('.p-input-indicator').classList.remove('active');
    });
  }

  /* ================================================================
     启动
  ================================================================ */
  bind();

  /* ================================================================
     悬浮宠物跑动 & 气泡交互
  ================================================================ */
  var togBubbleTimeout = null;
  var lastClickTime = 0;
  var togWalkTimer = null;
  var togX = window.innerWidth - 130;
  var togY = window.innerHeight - 120;
  var togTargetX = togX;
  var togTargetY = togY;
  var isTogWalking = false;
  var togWalkRange = {
    minX: window.innerWidth - 380,
    maxX: window.innerWidth - 130,
    minY: window.innerHeight - 320,
    maxY: window.innerHeight - 130
  };

  function updateTogWalkRange() {
    togWalkRange = {
      minX: Math.max(20, window.innerWidth - 420),
      maxX: Math.max(140, window.innerWidth - 130),
      minY: Math.max(20, window.innerHeight - 370),
      maxY: Math.max(140, window.innerHeight - 130)
    };
  }

  function setTogPosition(x, y) {
    // 添加边界限制，确保桌宠不会跑出屏幕
    updateTogWalkRange();
    var boundedX = Math.max(togWalkRange.minX, Math.min(x, togWalkRange.maxX));
    var boundedY = Math.max(togWalkRange.minY, Math.min(y, togWalkRange.maxY));
    
    togX = boundedX;
    togY = boundedY;
    var tog = $('ptog');
    if (tog) {
      tog.style.left = boundedX + 'px';
      tog.style.top = boundedY + 'px';
      tog.style.right = 'auto';
      tog.style.bottom = 'auto';
    }
  }

  function startTogWalk() {
    if (togWalkTimer) clearInterval(togWalkTimer);
    togWalkTimer = setInterval(function() {
      if (isOpen) return;
      updateTogWalkRange();
      togTargetX = togWalkRange.minX + Math.random() * (togWalkRange.maxX - togWalkRange.minX);
      togTargetY = togWalkRange.minY + Math.random() * (togWalkRange.maxY - togWalkRange.minY);
      animateTogWalk();
    }, 5000 + Math.random() * 4000);
  }

  function animateTogWalk() {
    var tog = $('ptog');
    if (!tog || isOpen) return;

    isTogWalking = true;
    tog.classList.add('walking');

    if (togTargetX < togX) {
      tog.style.transform = 'scaleX(-1)';
    } else {
      tog.style.transform = 'scaleX(1)';
    }

    var steps = 35;
    var stepX = (togTargetX - togX) / steps;
    var stepY = (togTargetY - togY) / steps;
    var step = 0;

    function walk() {
      if (step >= steps || isOpen) {
        isTogWalking = false;
        tog.classList.remove('walking');
        return;
      }
      setTogPosition(togX + stepX, togY + stepY);
      step++;
      requestAnimationFrame(walk);
    }
    walk();
  }

  function initTogPosition() {
    updateTogWalkRange();
    setTogPosition(togWalkRange.maxX, togWalkRange.maxY);
    startTogWalk();
  }

  initTogPosition();

  function getTogPosition() {
    return { x: togX, y: togY };
  }

  function showTogBubble(text, dur) {
    dur = dur || 3500;
    if (togBubbleTimeout) clearTimeout(togBubbleTimeout);
    var old = document.querySelector('.pbbl-tog');
    if (old) old.remove();

    var b = document.createElement('div');
    b.className = 'pbbl-sus pbbl-tog';
    b.textContent = text;
    b.style.left = (togX + 125) + 'px';
    b.style.top = (togY - 10) + 'px';
    document.body.appendChild(b);

    togBubbleTimeout = setTimeout(function() {
      b.classList.add('pbbl-out');
      setTimeout(function() { if (b.parentNode) b.remove(); }, 300);
    }, dur);
  }

  function setTogHappy(isHappy) {
    var normalEyes = document.querySelectorAll('.peye-normal-tog');
    var happyEyes = document.querySelectorAll('.peye-happy-tog');
    var normalMth = document.querySelector('.pmth-normal-tog');
    var happyMth = document.querySelector('.pmth-happy-tog');

    normalEyes.forEach(function(el) { el.style.display = isHappy ? 'none' : ''; });
    happyEyes.forEach(function(el) { el.style.display = isHappy ? '' : 'none'; });
    if (normalMth) normalMth.style.display = isHappy ? 'none' : '';
    if (happyMth) happyMth.style.display = isHappy ? '' : 'none';
  }

  function setTogAction(act) {
    var tog = $('ptog');
    if (!tog) return;

    tog.classList.remove('walking', 'jumping', 'seeking', 'eating', 'sleeping', 'happy');

    var normalEyes = document.querySelectorAll('.peye-normal-tog');
    var happyEyes = document.querySelectorAll('.peye-happy-tog');
    var sleepEyes = document.querySelectorAll('.peye-sleep-tog');
    var normalMth = document.querySelector('.pmth-normal-tog');
    var happyMth = document.querySelector('.pmth-happy-tog');
    var zzz = document.querySelector('.pzzz-tog');

    normalEyes.forEach(function(el) { el.style.display = ''; });
    happyEyes.forEach(function(el) { el.style.display = 'none'; });
    sleepEyes.forEach(function(el) { el.style.display = 'none'; });
    if (normalMth) normalMth.style.display = '';
    if (happyMth) happyMth.style.display = 'none';
    if (zzz) zzz.style.display = 'none';

    if (act === 'idle') {
      return;
    } else if (act === 'wave') {
      tog.classList.add('happy');
      setTogHappy(true);
    } else if (act === 'jump') {
      tog.classList.add('jumping');
    } else if (act === 'seek') {
      tog.classList.add('seeking');
      setTogHappy(true);
    } else if (act === 'eat') {
      tog.classList.add('eating');
    } else if (act === 'sleep') {
      tog.classList.add('sleeping');
      normalEyes.forEach(function(el) { el.style.display = 'none'; });
      sleepEyes.forEach(function(el) { el.style.display = ''; });
      if (zzz) zzz.style.display = '';
    } else if (act === 'walk') {
      tog.classList.add('walking');
    }
  }

  function handlePageClick(e) {
    if (isTogDrag || dragMoved) return;

    var target = e.target;
    if (target.closest('#pwg')) return;

    var now = Date.now();
    if (now - lastClickTime < 500) return;
    lastClickTime = now;

    var clickTexts = [
      '你点到别处啦～',
      '我在这里！',
      '主人找我吗？',
      '喵～',
      '看我看我！',
      '要跟我玩吗？',
      '主人好呀～',
      '团子在这里！',
      '点击面板跟我聊天吧～',
      '想摸摸我吗？'
    ];
    var text = clickTexts[Math.floor(Math.random() * clickTexts.length)];

    setTogHappy(true);
    showTogBubble(text);

    setTimeout(function() {
      setTogHappy(false);
    }, 2000);
  }

  document.addEventListener('click', handlePageClick, true);

  var isTogDrag = false;
  var togDragOX = 0, togDragOY = 0;
  var dragStartTime = 0;
  var dragMoved = false;

  function initTogDrag() {
    var tog = $('ptog');
    if (!tog) return;

    function dn(e) {
      if (e.target.closest('#ppnl') || e.target.closest('.phb')) return;
      isTogDrag = true;
      dragMoved = false;
      dragStartTime = Date.now();
      var cx = e.touches ? e.touches[0].clientX : e.clientX;
      var cy = e.touches ? e.touches[0].clientY : e.clientY;
      togDragOX = cx - togX;
      togDragOY = cy - togY;
      e.preventDefault();
      e.stopPropagation();
    }
    function mv(e) {
      if (!isTogDrag) return;
      var cx = e.touches ? e.touches[0].clientX : e.clientX;
      var cy = e.touches ? e.touches[0].clientY : e.clientY;
      var nx = Math.max(0, Math.min(cx - togDragOX, window.innerWidth - 100));
      var ny = Math.max(0, Math.min(cy - togDragOY, window.innerHeight - 100));
      if (Math.abs(nx - togX) > 5 || Math.abs(ny - togY) > 5) {
        dragMoved = true;
      }
      setTogPosition(nx, ny);
    }
    function up(e) {
      if (!isTogDrag) return;
      isTogDrag = false;
      var dragDuration = Date.now() - dragStartTime;
      if (!dragMoved && dragDuration < 300) {
        openPnl();
      }
      dragMoved = false;
    }

    tog.addEventListener('mousedown', dn);
    document.addEventListener('mousemove', mv);
    document.addEventListener('mouseup', up);
    tog.addEventListener('touchstart', dn, { passive: false });
    document.addEventListener('touchmove', mv, { passive: false });
    document.addEventListener('touchend', up);
  }

  initTogDrag();

  var originalOpenPnl = openPnl;
  var originalClosePnl = closePnl;

  openPnl = function() {
    originalOpenPnl();
    if (togWalkTimer) clearInterval(togWalkTimer);
    var tog = $('ptog');
    if (tog) {
      tog.classList.remove('walking');
      tog.style.transform = 'scaleX(1)';
    }
  };

  closePnl = function() {
    originalClosePnl();
    startTogWalk();
  };

  window.addEventListener('resize', function() {
    updateTogWalkRange();
    if (togX > togWalkRange.maxX) setTogPosition(togWalkRange.maxX, togY);
    if (togY > togWalkRange.maxY) setTogPosition(togX, togWalkRange.maxY);
    if (isOpen) openPnl();
  });

  window.addEventListener('scroll', function() {
    if (isOpen) openPnl();
  }, { passive: true });

  window.AIPet = {
    open: openPnl, close: closePnl,
    doAction: doAction, send: sendMsg,
    showTogBubble: showTogBubble, setTogAction: setTogAction
  };

})();
