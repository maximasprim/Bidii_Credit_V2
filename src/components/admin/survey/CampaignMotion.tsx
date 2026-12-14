/** The few small animations the campaign cards use. All of them switch off for people who prefer reduced motion. */
export default function CampaignMotion() {
  return (
    <style>{`
@keyframes cc-rise{from{opacity:0;transform:translateY(14px) scale(.985)}to{opacity:1;transform:none}}
@keyframes cc-pulse{0%{box-shadow:0 0 0 0 var(--cc)}70%{box-shadow:0 0 0 7px transparent}100%{box-shadow:0 0 0 0 transparent}}
@keyframes cc-float{0%,100%{transform:translateY(0) rotate(-6deg)}50%{transform:translateY(-8px) rotate(-6deg)}}
@keyframes cc-shine{from{background-position:-200% 0}to{background-position:200% 0}}
.cc-rise{animation:cc-rise .6s cubic-bezier(.22,.8,.3,1) both}
.cc-dot{animation:cc-pulse 2s ease-out infinite}
.cc-float{animation:cc-float 5s ease-in-out infinite}
.cc-shine{background-size:200% 100%;animation:cc-shine 3.5s linear infinite}
@media (prefers-reduced-motion:reduce){.cc-rise,.cc-dot,.cc-float,.cc-shine{animation:none!important}}
`}</style>
  );
}
