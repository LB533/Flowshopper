// Open-air market stall (no interior). Scenery from the validated mockup (design kit): light,
// gradients and soft shadows, no thick outlines.
// Desktop: default viewBox. Phone (portrait): pass viewBox="350 0 371 804".

export type StandSceneProps = {
  viewBox?: string;
  className?: string;
};

export function StandScene({ viewBox = '0 0 1440 804', className }: StandSceneProps) {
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
        <linearGradient id="sSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7EC2EA"></stop>
          <stop offset=".7" stopColor="#D8EEF6"></stop>
          <stop offset="1" stopColor="#F3EFDF"></stop>
        </linearGradient>
        <linearGradient id="sHill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8CC65E"></stop>
          <stop offset="1" stopColor="#5E9E3E"></stop>
        </linearGradient>
        <linearGradient id="sGround" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#D9C08C"></stop>
          <stop offset="1" stopColor="#C4A672"></stop>
        </linearGradient>
        <linearGradient id="sWood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B98457"></stop>
          <stop offset="1" stopColor="#7E5233"></stop>
        </linearGradient>
        <linearGradient id="sPost" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#A4734A"></stop>
          <stop offset=".5" stopColor="#8A5A36"></stop>
          <stop offset="1" stopColor="#5E3B22"></stop>
        </linearGradient>
        <linearGradient id="sShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF" stopOpacity=".25"></stop>
          <stop offset="1" stopColor="#000" stopOpacity=".22"></stop>
        </linearGradient>
        <pattern id="sStripes" width="210" height="10" patternUnits="userSpaceOnUse">
          <rect width="70" height="10" fill="#6FA7A0"></rect>
          <rect x="70" width="70" height="10" fill="#F4EBDD"></rect>
          <rect x="140" width="70" height="10" fill="#E7A7A0"></rect>
        </pattern>
        <radialGradient id="sGlow">
          <stop offset="0" stopColor="#FFE6A8" stopOpacity=".85"></stop>
          <stop offset="1" stopColor="#FFE6A8" stopOpacity="0"></stop>
        </radialGradient>
        <radialGradient id="sTree" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#A8DA7E"></stop>
          <stop offset="1" stopColor="#3E8233"></stop>
        </radialGradient>
        <radialGradient id="sVig" cx="50%" cy="50%" r="75%">
          <stop offset=".55" stopColor="#000" stopOpacity="0"></stop>
          <stop offset="1" stopColor="#1A2A10" stopOpacity=".35"></stop>
        </radialGradient>
        <filter id="sBlur20" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="20"></feGaussianBlur>
        </filter>
        <filter id="sBlur6" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6"></feGaussianBlur>
        </filter>
      </defs>
      <rect width="1440" height="804" fill="url(#sSky)"></rect>
      <g filter="url(#sBlur20)" opacity=".9">
        <ellipse cx="260" cy="110" rx="140" ry="40" fill="#FFF"></ellipse>
        <ellipse cx="1180" cy="80" rx="160" ry="44" fill="#FFF"></ellipse>
        <rect x="0" y="330" width="1440" height="60" fill="#5FB4DA"></rect>
        <ellipse cx="300" cy="460" rx="520" ry="150" fill="url(#sHill)"></ellipse>
        <ellipse cx="1180" cy="450" rx="560" ry="160" fill="url(#sHill)"></ellipse>
        <circle cx="140" cy="300" r="90" fill="url(#sTree)"></circle>
        <circle cx="1320" cy="290" r="100" fill="url(#sTree)"></circle>
        <circle cx="560" cy="330" r="60" fill="url(#sTree)"></circle>
        <circle cx="900" cy="320" r="70" fill="url(#sTree)"></circle>
      </g>
      <rect x="0" y="560" width="1440" height="244" fill="url(#sGround)"></rect>
      <ellipse
        cx="720"
        cy="740"
        rx="620"
        ry="40"
        fill="#000"
        fillOpacity=".22"
        filter="url(#sBlur20)"
      ></ellipse>
      <rect x="222" y="150" width="34" height="560" rx="6" fill="url(#sPost)"></rect>
      <rect x="1184" y="150" width="34" height="560" rx="6" fill="url(#sPost)"></rect>
      <path d="M170 150 L720 92 L1270 150 L1270 250 H170 Z" fill="url(#sStripes)"></path>
      <path d="M170 150 L720 92 L1270 150 L1270 250 H170 Z" fill="url(#sShade)"></path>
      <g fill="url(#sStripes)">
        <circle cx="205" cy="250" r="35"></circle>
        <circle cx="275" cy="250" r="35"></circle>
        <circle cx="345" cy="250" r="35"></circle>
        <circle cx="415" cy="250" r="35"></circle>
        <circle cx="485" cy="250" r="35"></circle>
        <circle cx="555" cy="250" r="35"></circle>
        <circle cx="625" cy="250" r="35"></circle>
        <circle cx="695" cy="250" r="35"></circle>
        <circle cx="765" cy="250" r="35"></circle>
        <circle cx="835" cy="250" r="35"></circle>
        <circle cx="905" cy="250" r="35"></circle>
        <circle cx="975" cy="250" r="35"></circle>
        <circle cx="1045" cy="250" r="35"></circle>
        <circle cx="1115" cy="250" r="35"></circle>
        <circle cx="1185" cy="250" r="35"></circle>
        <circle cx="1255" cy="250" r="35"></circle>
      </g>
      <g fill="#000" fillOpacity=".12">
        <circle cx="205" cy="250" r="35"></circle>
        <circle cx="275" cy="250" r="35"></circle>
        <circle cx="345" cy="250" r="35"></circle>
        <circle cx="415" cy="250" r="35"></circle>
        <circle cx="485" cy="250" r="35"></circle>
        <circle cx="555" cy="250" r="35"></circle>
        <circle cx="625" cy="250" r="35"></circle>
        <circle cx="695" cy="250" r="35"></circle>
        <circle cx="765" cy="250" r="35"></circle>
        <circle cx="835" cy="250" r="35"></circle>
        <circle cx="905" cy="250" r="35"></circle>
        <circle cx="975" cy="250" r="35"></circle>
        <circle cx="1045" cy="250" r="35"></circle>
        <circle cx="1115" cy="250" r="35"></circle>
        <circle cx="1185" cy="250" r="35"></circle>
        <circle cx="1255" cy="250" r="35"></circle>
      </g>
      <rect
        x="170"
        y="246"
        width="1100"
        height="20"
        fill="#000"
        fillOpacity=".12"
        filter="url(#sBlur6)"
      ></rect>
      <circle cx="239" cy="320" r="70" fill="url(#sGlow)"></circle>
      <circle cx="1201" cy="320" r="70" fill="url(#sGlow)"></circle>
      <path d="M239 286 V300" stroke="#3E3328" strokeWidth="3"></path>
      <rect
        x="226"
        y="300"
        width="26"
        height="34"
        rx="6"
        fill="#FFE3A0"
        stroke="#3E3328"
        strokeWidth="3"
      ></rect>
      <path d="M1201 286 V300" stroke="#3E3328" strokeWidth="3"></path>
      <rect
        x="1188"
        y="300"
        width="26"
        height="34"
        rx="6"
        fill="#FFE3A0"
        stroke="#3E3328"
        strokeWidth="3"
      ></rect>
      <g transform="translate(240,500)">
        <ellipse
          cx="70"
          cy="66"
          rx="78"
          ry="10"
          fill="#000"
          fillOpacity=".25"
          filter="url(#sBlur6)"
        ></ellipse>
        <rect x="0" y="20" width="140" height="46" rx="4" fill="url(#sWood)"></rect>
        <path d="M0 36 H140 M0 51 H140" stroke="#5A3820" strokeOpacity=".35" strokeWidth="2"></path>
        <circle cx="14" cy="14" r="11" fill="#D9473A"></circle>
        <circle cx="10" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="33" cy="18" r="11" fill="#D9473A"></circle>
        <circle cx="29" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="52" cy="14" r="11" fill="#D9473A"></circle>
        <circle cx="48" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="71" cy="18" r="11" fill="#D9473A"></circle>
        <circle cx="67" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="90" cy="14" r="11" fill="#D9473A"></circle>
        <circle cx="86" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="109" cy="18" r="11" fill="#D9473A"></circle>
        <circle cx="105" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="128" cy="14" r="11" fill="#D9473A"></circle>
        <circle cx="124" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="24" cy="4" r="10" fill="#D9473A"></circle>
        <circle cx="21" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="43" cy="4" r="10" fill="#D9473A"></circle>
        <circle cx="40" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="62" cy="4" r="10" fill="#D9473A"></circle>
        <circle cx="59" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="81" cy="4" r="10" fill="#D9473A"></circle>
        <circle cx="78" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="100" cy="4" r="10" fill="#D9473A"></circle>
        <circle cx="97" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="119" cy="4" r="10" fill="#D9473A"></circle>
        <circle cx="116" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
      </g>
      <g transform="translate(390,500)">
        <ellipse
          cx="70"
          cy="66"
          rx="78"
          ry="10"
          fill="#000"
          fillOpacity=".25"
          filter="url(#sBlur6)"
        ></ellipse>
        <rect x="0" y="20" width="140" height="46" rx="4" fill="url(#sWood)"></rect>
        <path d="M0 36 H140 M0 51 H140" stroke="#5A3820" strokeOpacity=".35" strokeWidth="2"></path>
        <circle cx="14" cy="14" r="11" fill="#F08A2C"></circle>
        <circle cx="10" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="33" cy="18" r="11" fill="#F08A2C"></circle>
        <circle cx="29" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="52" cy="14" r="11" fill="#F08A2C"></circle>
        <circle cx="48" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="71" cy="18" r="11" fill="#F08A2C"></circle>
        <circle cx="67" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="90" cy="14" r="11" fill="#F08A2C"></circle>
        <circle cx="86" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="109" cy="18" r="11" fill="#F08A2C"></circle>
        <circle cx="105" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="128" cy="14" r="11" fill="#F08A2C"></circle>
        <circle cx="124" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="24" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="21" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="43" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="40" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="62" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="59" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="81" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="78" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="100" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="97" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="119" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="116" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
      </g>
      <g transform="translate(960,500)">
        <ellipse
          cx="70"
          cy="66"
          rx="78"
          ry="10"
          fill="#000"
          fillOpacity=".25"
          filter="url(#sBlur6)"
        ></ellipse>
        <rect x="0" y="20" width="140" height="46" rx="4" fill="url(#sWood)"></rect>
        <path d="M0 36 H140 M0 51 H140" stroke="#5A3820" strokeOpacity=".35" strokeWidth="2"></path>
        <circle cx="14" cy="14" r="11" fill="#7DBA4A"></circle>
        <circle cx="10" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="33" cy="18" r="11" fill="#7DBA4A"></circle>
        <circle cx="29" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="52" cy="14" r="11" fill="#7DBA4A"></circle>
        <circle cx="48" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="71" cy="18" r="11" fill="#7DBA4A"></circle>
        <circle cx="67" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="90" cy="14" r="11" fill="#7DBA4A"></circle>
        <circle cx="86" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="109" cy="18" r="11" fill="#7DBA4A"></circle>
        <circle cx="105" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="128" cy="14" r="11" fill="#7DBA4A"></circle>
        <circle cx="124" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="24" cy="4" r="10" fill="#7DBA4A"></circle>
        <circle cx="21" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="43" cy="4" r="10" fill="#7DBA4A"></circle>
        <circle cx="40" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="62" cy="4" r="10" fill="#7DBA4A"></circle>
        <circle cx="59" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="81" cy="4" r="10" fill="#7DBA4A"></circle>
        <circle cx="78" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="100" cy="4" r="10" fill="#7DBA4A"></circle>
        <circle cx="97" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="119" cy="4" r="10" fill="#7DBA4A"></circle>
        <circle cx="116" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
      </g>
      <g transform="translate(1110,500)">
        <ellipse
          cx="70"
          cy="66"
          rx="78"
          ry="10"
          fill="#000"
          fillOpacity=".25"
          filter="url(#sBlur6)"
        ></ellipse>
        <rect x="0" y="20" width="140" height="46" rx="4" fill="url(#sWood)"></rect>
        <path d="M0 36 H140 M0 51 H140" stroke="#5A3820" strokeOpacity=".35" strokeWidth="2"></path>
        <circle cx="14" cy="14" r="11" fill="#E9C23A"></circle>
        <circle cx="10" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="33" cy="18" r="11" fill="#E9C23A"></circle>
        <circle cx="29" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="52" cy="14" r="11" fill="#E9C23A"></circle>
        <circle cx="48" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="71" cy="18" r="11" fill="#E9C23A"></circle>
        <circle cx="67" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="90" cy="14" r="11" fill="#E9C23A"></circle>
        <circle cx="86" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="109" cy="18" r="11" fill="#E9C23A"></circle>
        <circle cx="105" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="128" cy="14" r="11" fill="#E9C23A"></circle>
        <circle cx="124" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="24" cy="4" r="10" fill="#E9C23A"></circle>
        <circle cx="21" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="43" cy="4" r="10" fill="#E9C23A"></circle>
        <circle cx="40" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="62" cy="4" r="10" fill="#E9C23A"></circle>
        <circle cx="59" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="81" cy="4" r="10" fill="#E9C23A"></circle>
        <circle cx="78" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="100" cy="4" r="10" fill="#E9C23A"></circle>
        <circle cx="97" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="119" cy="4" r="10" fill="#E9C23A"></circle>
        <circle cx="116" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
      </g>
      <g transform="translate(300,430)">
        <ellipse
          cx="70"
          cy="66"
          rx="78"
          ry="10"
          fill="#000"
          fillOpacity=".25"
          filter="url(#sBlur6)"
        ></ellipse>
        <rect x="0" y="20" width="140" height="46" rx="4" fill="url(#sWood)"></rect>
        <path d="M0 36 H140 M0 51 H140" stroke="#5A3820" strokeOpacity=".35" strokeWidth="2"></path>
        <circle cx="14" cy="14" r="11" fill="#C2385A"></circle>
        <circle cx="10" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="33" cy="18" r="11" fill="#C2385A"></circle>
        <circle cx="29" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="52" cy="14" r="11" fill="#C2385A"></circle>
        <circle cx="48" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="71" cy="18" r="11" fill="#C2385A"></circle>
        <circle cx="67" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="90" cy="14" r="11" fill="#C2385A"></circle>
        <circle cx="86" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="109" cy="18" r="11" fill="#C2385A"></circle>
        <circle cx="105" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="128" cy="14" r="11" fill="#C2385A"></circle>
        <circle cx="124" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="24" cy="4" r="10" fill="#C2385A"></circle>
        <circle cx="21" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="43" cy="4" r="10" fill="#C2385A"></circle>
        <circle cx="40" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="62" cy="4" r="10" fill="#C2385A"></circle>
        <circle cx="59" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="81" cy="4" r="10" fill="#C2385A"></circle>
        <circle cx="78" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="100" cy="4" r="10" fill="#C2385A"></circle>
        <circle cx="97" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="119" cy="4" r="10" fill="#C2385A"></circle>
        <circle cx="116" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
      </g>
      <g transform="translate(1030,430)">
        <ellipse
          cx="70"
          cy="66"
          rx="78"
          ry="10"
          fill="#000"
          fillOpacity=".25"
          filter="url(#sBlur6)"
        ></ellipse>
        <rect x="0" y="20" width="140" height="46" rx="4" fill="url(#sWood)"></rect>
        <path d="M0 36 H140 M0 51 H140" stroke="#5A3820" strokeOpacity=".35" strokeWidth="2"></path>
        <circle cx="14" cy="14" r="11" fill="#F08A2C"></circle>
        <circle cx="10" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="33" cy="18" r="11" fill="#F08A2C"></circle>
        <circle cx="29" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="52" cy="14" r="11" fill="#F08A2C"></circle>
        <circle cx="48" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="71" cy="18" r="11" fill="#F08A2C"></circle>
        <circle cx="67" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="90" cy="14" r="11" fill="#F08A2C"></circle>
        <circle cx="86" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="109" cy="18" r="11" fill="#F08A2C"></circle>
        <circle cx="105" cy="14" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="128" cy="14" r="11" fill="#F08A2C"></circle>
        <circle cx="124" cy="10" r="3" fill="#FFF" fillOpacity=".6"></circle>
        <circle cx="24" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="21" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="43" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="40" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="62" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="59" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="81" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="78" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="100" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="97" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
        <circle cx="119" cy="4" r="10" fill="#F08A2C"></circle>
        <circle cx="116" cy="0" r="2.5" fill="#FFF" fillOpacity=".55"></circle>
      </g>
      <rect x="200" y="566" width="1040" height="26" rx="6" fill="#C9966A"></rect>
      <rect x="200" y="566" width="1040" height="8" rx="4" fill="#FFF" fillOpacity=".25"></rect>
      <rect x="214" y="592" width="1012" height="128" fill="url(#sWood)"></rect>
      <path
        d="M214 624 H1226 M214 656 H1226 M214 688 H1226"
        stroke="#5A3820"
        strokeOpacity=".3"
        strokeWidth="2"
      ></path>
      <rect x="214" y="592" width="1012" height="128" fill="#000" fillOpacity=".08"></rect>
      <g transform="rotate(-4 150 640)">
        <rect x="80" y="560" width="150" height="110" rx="8" fill="#8A5A36"></rect>
        <rect x="90" y="570" width="130" height="90" rx="4" fill="#2F3A34"></rect>
        <text
          x="155"
          y="606"
          textAnchor="middle"
          className="font-display"
          fontSize="18"
          fill="#F4EBDD"
        >
          Today’s prices
        </text>
        <text
          x="155"
          y="638"
          textAnchor="middle"
          className="font-display"
          fontSize="15"
          fill="#F4EBDD"
          fillOpacity=".8"
        >
          Prices in bells
        </text>
      </g>
      <rect width="1440" height="804" fill="url(#sVig)"></rect>
    </svg>
  );
}
