// Living room (inside a house), coloured after the house. Scenery from the validated mockup
// (design kit): light, gradients and soft shadows, no thick outlines. The sofa, curtains, rug and
// painting take the `accent` colour.
// Desktop: default viewBox. Phone (portrait): pass viewBox="300 0 416 900".

export type SalonSceneProps = {
  /** Wall colour (palette of the house). */
  wall: string;
  /** Accent colour: sofa, curtains, rug, painting. */
  accent: string;
  viewBox?: string;
  className?: string;
};

export function SalonScene({ wall, accent, viewBox = '0 0 1440 900', className }: SalonSceneProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid slice"
      className={className}
      width="100%"
      height="100%"
    >
      <defs>
        <linearGradient id="gWall" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity=".35"></stop>
          <stop offset=".6" stopColor="#FFFFFF" stopOpacity="0"></stop>
          <stop offset="1" stopColor="#3A2614" stopOpacity=".16"></stop>
        </linearGradient>
        <linearGradient id="gWainscot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".04"></stop>
          <stop offset="1" stopColor="#000" stopOpacity=".12"></stop>
        </linearGradient>
        <linearGradient id="gFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9C6A42"></stop>
          <stop offset=".35" stopColor="#B98457"></stop>
          <stop offset="1" stopColor="#C9966A"></stop>
        </linearGradient>
        <linearGradient id="gShine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFF" stopOpacity="0"></stop>
          <stop offset=".5" stopColor="#FFF" stopOpacity=".14"></stop>
          <stop offset="1" stopColor="#FFF" stopOpacity="0"></stop>
        </linearGradient>
        <linearGradient id="gSofa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity=".28"></stop>
          <stop offset=".5" stopColor="#FFFFFF" stopOpacity="0"></stop>
          <stop offset="1" stopColor="#000" stopOpacity=".28"></stop>
        </linearGradient>
        <linearGradient id="gWood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C08A5C"></stop>
          <stop offset="1" stopColor="#7E5233"></stop>
        </linearGradient>
        <linearGradient id="gCurtain" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity=".22"></stop>
          <stop offset=".3" stopColor="#FFF" stopOpacity=".18"></stop>
          <stop offset=".6" stopColor="#000" stopOpacity=".12"></stop>
          <stop offset="1" stopColor="#FFF" stopOpacity=".12"></stop>
        </linearGradient>
        <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9FD3F0"></stop>
          <stop offset="1" stopColor="#E4F3F8"></stop>
        </linearGradient>
        <radialGradient id="gArt" cx="35%" cy="35%" r="80%">
          <stop offset="0" stopColor="#FFF3D6"></stop>
          <stop offset=".5" stopColor={accent} stopOpacity=".75"></stop>
          <stop offset="1" stopColor="#5E7F8C" stopOpacity=".8"></stop>
        </radialGradient>
        <radialGradient id="gLeaf" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#9ED27A"></stop>
          <stop offset=".6" stopColor="#4F9A44"></stop>
          <stop offset="1" stopColor="#2E6A2A"></stop>
        </radialGradient>
        <radialGradient id="gPot" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#F3E9DA"></stop>
          <stop offset="1" stopColor="#B9A891"></stop>
        </radialGradient>
        <radialGradient id="gGlow">
          <stop offset="0" stopColor="#FFE9B0" stopOpacity=".75"></stop>
          <stop offset="1" stopColor="#FFE9B0" stopOpacity="0"></stop>
        </radialGradient>
        <radialGradient id="gVig" cx="50%" cy="50%" r="75%">
          <stop offset=".55" stopColor="#000" stopOpacity="0"></stop>
          <stop offset="1" stopColor="#2A1A0A" stopOpacity=".38"></stop>
        </radialGradient>
        <filter id="fBlur" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="14"></feGaussianBlur>
        </filter>
        <filter id="fSoft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6"></feGaussianBlur>
        </filter>
      </defs>
      <polygon points="0,-44 1440,-44 1180,80 260,80" fill={wall}></polygon>
      <polygon points="0,-44 1440,-44 1180,80 260,80" fill="#2A1A0A" fillOpacity=".14"></polygon>
      <rect x="260" y="80" width="920" height="520" fill={wall}></rect>
      <rect x="260" y="80" width="920" height="520" fill="url(#gWall)"></rect>
      <rect x="260" y="420" width="920" height="180" fill="url(#gWainscot)"></rect>
      <rect x="260" y="418" width="920" height="4" fill="#FFFFFF" fillOpacity=".5"></rect>
      <polygon points="0,-44 260,80 260,600 0,770" fill={wall}></polygon>
      <polygon points="0,-44 260,80 260,600 0,770" fill="#2A1A0A" fillOpacity=".08"></polygon>
      <polygon points="1440,-44 1180,80 1180,600 1440,770" fill={wall}></polygon>
      <polygon
        points="1440,-44 1180,80 1180,600 1440,770"
        fill="#2A1A0A"
        fillOpacity=".2"
      ></polygon>
      <polygon
        points="260,600 1180,600 1440,770 1440,900 0,900 0,770"
        fill="url(#gFloor)"
      ></polygon>
      <path
        d="M352 600 L-16 900 M444 600 L168 900 M536 600 L352 900 M628 600 L536 900 M720 600 L720 900 M812 600 L904 900 M904 600 L1088 900 M996 600 L1272 900 M1088 600 L1456 900"
        stroke="#5A3820"
        strokeOpacity=".18"
        strokeWidth="1.5"
      ></path>
      <polygon
        points="260,600 1180,600 1440,770 1440,900 0,900 0,770"
        fill="url(#gShine)"
      ></polygon>
      <rect x="260" y="590" width="920" height="10" fill="#F8F1E6"></rect>
      <polygon points="0,760 260,590 260,600 0,770" fill="#E9DFCF"></polygon>
      <polygon points="1440,760 1180,590 1180,600 1440,770" fill="#D9CDBA"></polygon>
      <polygon points="60,209 200,228 200,392 60,418" fill="url(#gSky)"></polygon>
      <polygon
        points="60,209 200,228 200,392 60,418"
        fill="none"
        stroke="#F8F1E6"
        strokeWidth="10"
        strokeLinejoin="round"
      ></polygon>
      <path d="M130 218 V405" stroke="#F8F1E6" strokeWidth="5"></path>
      <polygon points="30,180 70,186 74,470 30,478" fill={accent}></polygon>
      <polygon points="30,180 70,186 74,470 30,478" fill="url(#gCurtain)"></polygon>
      <polygon points="196,212 232,216 234,452 196,446" fill={accent}></polygon>
      <polygon points="196,212 232,216 234,452 196,446" fill="url(#gCurtain)"></polygon>
      <path d="M20 176 L246 208" stroke="#7E5233" strokeWidth="5" strokeLinecap="round"></path>
      <polygon
        points="200,240 200,392 700,890 1060,890"
        fill="#FFF3D0"
        fillOpacity=".28"
        filter="url(#fBlur)"
      ></polygon>
      <rect
        x="452"
        y="200"
        width="196"
        height="146"
        rx="4"
        fill="#000"
        fillOpacity=".18"
        filter="url(#fSoft)"
        transform="translate(-6,8)"
      ></rect>
      <rect x="452" y="200" width="196" height="146" rx="4" fill="#F7F1E7"></rect>
      <rect x="466" y="214" width="168" height="118" fill="url(#gArt)"></rect>
      <ellipse
        cx="530"
        cy="612"
        rx="270"
        ry="22"
        fill="#000"
        fillOpacity=".28"
        filter="url(#fSoft)"
      ></ellipse>
      <rect x="320" y="456" width="420" height="104" rx="30" fill={accent}></rect>
      <rect x="320" y="456" width="420" height="104" rx="30" fill="url(#gSofa)"></rect>
      <rect x="306" y="536" width="448" height="62" rx="22" fill={accent}></rect>
      <rect x="306" y="536" width="448" height="62" rx="22" fill="url(#gSofa)"></rect>
      <rect x="290" y="500" width="56" height="104" rx="26" fill={accent}></rect>
      <rect x="290" y="500" width="56" height="104" rx="26" fill="url(#gSofa)"></rect>
      <rect x="714" y="500" width="56" height="104" rx="26" fill={accent}></rect>
      <rect x="714" y="500" width="56" height="104" rx="26" fill="url(#gSofa)"></rect>
      <rect
        x="372"
        y="490"
        width="96"
        height="62"
        rx="20"
        fill="#F4ECDD"
        transform="rotate(-6 420 521)"
      ></rect>
      <rect
        x="596"
        y="490"
        width="96"
        height="62"
        rx="20"
        fill="#E8D8BE"
        transform="rotate(6 644 521)"
      ></rect>
      <rect x="310" y="602" width="10" height="16" rx="3" fill="#5A3820"></rect>
      <rect x="740" y="602" width="10" height="16" rx="3" fill="#5A3820"></rect>
      <ellipse cx="530" cy="730" rx="350" ry="90" fill={accent} fillOpacity=".35"></ellipse>
      <ellipse
        cx="530"
        cy="730"
        rx="350"
        ry="90"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity=".35"
        strokeWidth="2"
      ></ellipse>
      <ellipse
        cx="530"
        cy="742"
        rx="140"
        ry="26"
        fill="#000"
        fillOpacity=".25"
        filter="url(#fSoft)"
      ></ellipse>
      <rect x="430" y="700" width="8" height="40" rx="3" fill="#6B4429"></rect>
      <rect x="622" y="700" width="8" height="40" rx="3" fill="#6B4429"></rect>
      <ellipse cx="530" cy="704" rx="124" ry="26" fill="#7E5233"></ellipse>
      <ellipse cx="530" cy="698" rx="124" ry="26" fill="url(#gWood)"></ellipse>
      <ellipse cx="500" cy="692" rx="60" ry="9" fill="#FFF" fillOpacity=".14"></ellipse>
      <rect x="556" y="672" width="22" height="22" rx="5" fill="#F7F1E7"></rect>
      <ellipse cx="567" cy="672" rx="11" ry="4" fill="#D9CDBA"></ellipse>
      <circle cx="800" cy="360" r="120" fill="url(#gGlow)"></circle>
      <rect x="797" y="380" width="6" height="250" fill="#3E3328"></rect>
      <ellipse cx="800" cy="632" rx="34" ry="8" fill="#3E3328"></ellipse>
      <path d="M762 384 L776 320 H824 L838 384 Z" fill="#F6E6C2"></path>
      <path d="M762 384 L776 320 H824 L838 384 Z" fill="url(#gSofa)" fillOpacity=".6"></path>
      <ellipse
        cx="110"
        cy="872"
        rx="80"
        ry="16"
        fill="#000"
        fillOpacity=".25"
        filter="url(#fSoft)"
      ></ellipse>
      <path d="M66 790 H154 L144 868 H76 Z" fill="url(#gPot)"></path>
      <ellipse cx="110" cy="790" rx="44" ry="8" fill="#9C8B74"></ellipse>
      <ellipse
        cx="78"
        cy="700"
        rx="26"
        ry="64"
        fill="url(#gLeaf)"
        transform="rotate(-22 78 700)"
      ></ellipse>
      <ellipse
        cx="142"
        cy="700"
        rx="26"
        ry="64"
        fill="url(#gLeaf)"
        transform="rotate(24 142 700)"
      ></ellipse>
      <ellipse cx="110" cy="670" rx="28" ry="80" fill="url(#gLeaf)"></ellipse>
      <ellipse
        cx="52"
        cy="752"
        rx="20"
        ry="44"
        fill="url(#gLeaf)"
        transform="rotate(-50 52 752)"
      ></ellipse>
      <ellipse
        cx="168"
        cy="752"
        rx="20"
        ry="44"
        fill="url(#gLeaf)"
        transform="rotate(50 168 752)"
      ></ellipse>
      <rect x="0" y="0" width="1440" height="900" fill="url(#gVig)"></rect>
    </svg>
  );
}
