// Campfire on the beach at sunset: an open-air place, no interior (SPEC § 7). Scenery from the
// design kit: a starry violet-orange sky, a low sun reflected in the sea, two logs as benches, a
// circle of stones, the fire and a warm glow, all with light and gradients, no outlines.
// Desktop: default viewBox. Phone: viewBox="535 0 371 804"; foldable: viewBox="398 0 643 804".

export type CampfireSceneProps = {
  viewBox?: string;
  className?: string;
  /**
   * Whether the flames move and the sparks rise (SVG animations). False for people who asked for
   * less motion: the fire stays lit but still (DECISIONS.md "Island home page", motion).
   */
  isAnimated?: boolean;
};

export function CampfireScene({
  viewBox = '0 0 1440 804',
  className,
  isAnimated = true,
}: CampfireSceneProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width="100%"
      height="100%"
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="cSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#27345E"></stop>
          <stop offset=".45" stopColor="#7D5687"></stop>
          <stop offset=".78" stopColor="#E89272"></stop>
          <stop offset="1" stopColor="#FFD2A0"></stop>
        </linearGradient>
        <linearGradient id="cSea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B07A8E"></stop>
          <stop offset=".3" stopColor="#5D6C9A"></stop>
          <stop offset="1" stopColor="#36507E"></stop>
        </linearGradient>
        <linearGradient id="cSand" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C99B76"></stop>
          <stop offset="1" stopColor="#8E6A55"></stop>
        </linearGradient>
        <linearGradient id="cLog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A06C44"></stop>
          <stop offset="1" stopColor="#4E3018"></stop>
        </linearGradient>
        <linearGradient id="cFlameA" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FF9A3C"></stop>
          <stop offset=".6" stopColor="#F2582A"></stop>
          <stop offset="1" stopColor="#C8341E" stopOpacity=".2"></stop>
        </linearGradient>
        <linearGradient id="cFlameB" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FFE08A"></stop>
          <stop offset="1" stopColor="#FF9A3C" stopOpacity=".3"></stop>
        </linearGradient>
        <radialGradient id="cGlow">
          <stop offset="0" stopColor="#FFC46B" stopOpacity=".85"></stop>
          <stop offset=".4" stopColor="#FF9A50" stopOpacity=".35"></stop>
          <stop offset="1" stopColor="#FF9A50" stopOpacity="0"></stop>
        </radialGradient>
        <radialGradient id="cSun">
          <stop offset="0" stopColor="#FFF1C8"></stop>
          <stop offset=".5" stopColor="#FFD9A0" stopOpacity=".8"></stop>
          <stop offset="1" stopColor="#FFB98A" stopOpacity="0"></stop>
        </radialGradient>
        <radialGradient id="cRock" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#B4A59A"></stop>
          <stop offset="1" stopColor="#5A4E48"></stop>
        </radialGradient>
        <radialGradient id="cVig" cx="50%" cy="55%" r="75%">
          <stop offset=".5" stopColor="#000" stopOpacity="0"></stop>
          <stop offset="1" stopColor="#120A18" stopOpacity=".5"></stop>
        </radialGradient>
        <filter id="cBlur20" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="20"></feGaussianBlur>
        </filter>
        <filter id="cBlur6" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6"></feGaussianBlur>
        </filter>
      </defs>
      <rect width="1440" height="440" fill="url(#cSky)"></rect>
      <circle cx="120" cy="60" r="2" fill="#FFF" fillOpacity="0.9"></circle>
      <circle cx="260" cy="120" r="1.5" fill="#FFF" fillOpacity="0.7"></circle>
      <circle cx="380" cy="40" r="1.8" fill="#FFF" fillOpacity="0.8"></circle>
      <circle cx="520" cy="95" r="1.2" fill="#FFF" fillOpacity="0.6"></circle>
      <circle cx="640" cy="30" r="1.6" fill="#FFF" fillOpacity="0.8"></circle>
      <circle cx="210" cy="200" r="1.2" fill="#FFF" fillOpacity="0.5"></circle>
      <circle cx="90" cy="150" r="1.4" fill="#FFF" fillOpacity="0.6"></circle>
      <circle cx="450" cy="170" r="1" fill="#FFF" fillOpacity="0.5"></circle>
      <circle cx="760" cy="70" r="1.4" fill="#FFF" fillOpacity="0.6"></circle>
      <circle cx="1090" cy="420" r="150" fill="url(#cSun)"></circle>
      <rect y="410" width="1440" height="170" fill="url(#cSea)"></rect>
      <g filter="url(#cBlur6)" opacity=".7">
        <ellipse cx="1090" cy="440" rx="70" ry="6" fill="#FFD9A0"></ellipse>
        <ellipse cx="1090" cy="470" rx="50" ry="4" fill="#FFD9A0"></ellipse>
        <ellipse cx="1090" cy="505" rx="34" ry="3" fill="#FFD9A0"></ellipse>
      </g>
      <g filter="url(#cBlur20)" opacity=".75">
        <ellipse cx="220" cy="418" rx="260" ry="40" fill="#3B3A5C"></ellipse>
        <ellipse cx="420" cy="412" rx="140" ry="30" fill="#3B3A5C"></ellipse>
      </g>
      <path
        d="M0 560 C 300 530, 600 548, 900 540 C 1150 532, 1300 545, 1440 538 V804 H0 Z"
        fill="url(#cSand)"
      ></path>
      <path
        d="M0 560 C 300 530, 600 548, 900 540 C 1150 532, 1300 545, 1440 538"
        fill="none"
        stroke="#FFF"
        strokeOpacity=".45"
        strokeWidth="5"
        filter="url(#cBlur6)"
      ></path>
      <circle cx="720" cy="660" r="460" fill="url(#cGlow)" opacity=".65"></circle>
      <ellipse
        cx="240"
        cy="760"
        rx="120"
        ry="40"
        fill="url(#cRock)"
        filter="url(#cBlur6)"
        opacity=".8"
      ></ellipse>
      <ellipse
        cx="1240"
        cy="740"
        rx="140"
        ry="44"
        fill="url(#cRock)"
        filter="url(#cBlur6)"
        opacity=".8"
      ></ellipse>
      <ellipse
        cx="460"
        cy="742"
        rx="130"
        ry="16"
        fill="#000"
        fillOpacity=".3"
        filter="url(#cBlur6)"
      ></ellipse>
      <rect
        x="345"
        y="686"
        width="230"
        height="48"
        rx="24"
        fill="url(#cLog)"
        transform="rotate(-6 460 710)"
      ></rect>
      <ellipse
        cx="572"
        cy="698"
        rx="14"
        ry="23"
        fill="#D6A877"
        transform="rotate(-6 460 710)"
      ></ellipse>
      <ellipse
        cx="985"
        cy="742"
        rx="130"
        ry="16"
        fill="#000"
        fillOpacity=".3"
        filter="url(#cBlur6)"
      ></ellipse>
      <rect
        x="870"
        y="686"
        width="230"
        height="48"
        rx="24"
        fill="url(#cLog)"
        transform="rotate(6 985 710)"
      ></rect>
      <ellipse
        cx="873"
        cy="698"
        rx="14"
        ry="23"
        fill="#D6A877"
        transform="rotate(6 985 710)"
      ></ellipse>
      <ellipse
        cx="720"
        cy="712"
        rx="130"
        ry="26"
        fill="#000"
        fillOpacity=".35"
        filter="url(#cBlur6)"
      ></ellipse>
      <ellipse cx="815" cy="700" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="797" cy="715" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="749" cy="725" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="691" cy="725" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="643" cy="715" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="625" cy="700" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="643" cy="685" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="690" cy="675" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="749" cy="675" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <ellipse cx="797" cy="685" rx="24" ry="14" fill="url(#cRock)"></ellipse>
      <rect
        x="650"
        y="676"
        width="140"
        height="18"
        rx="9"
        fill="url(#cLog)"
        transform="rotate(14 720 685)"
      ></rect>
      <rect
        x="650"
        y="676"
        width="140"
        height="18"
        rx="9"
        fill="url(#cLog)"
        transform="rotate(-14 720 685)"
      ></rect>
      <circle cx="720" cy="640" r="110" fill="url(#cGlow)"></circle>
      <g transform="translate(720 690)">
        <g>
          {isAnimated && (
            <animateTransform
              attributeName="transform"
              type="scale"
              values="1 1;1.04 0.95;0.97 1.07;1 1"
              dur="1.1s"
              repeatCount="indefinite"
            />
          )}
          <path
            d="M-62 0 C-74 -60 -34 -92 -22 -150 C-2 -112 10 -132 16 -180 C42 -122 74 -82 62 0 Z"
            fill="url(#cFlameA)"
          ></path>
          <path
            d="M-40 0 C-46 -44 -16 -66 -8 -110 C8 -80 16 -94 22 -122 C40 -80 52 -50 40 0 Z"
            fill="url(#cFlameB)"
          ></path>
          <path d="M-18 0 C-22 -24 -6 -40 0 -64 C10 -42 22 -26 18 0 Z" fill="#FFF6D8"></path>
        </g>
      </g>
      <circle cx="705" cy="620" r="2.5" fill="#FFD27A">
        {isAnimated && (
          <animate
            attributeName="cy"
            values="620;400"
            dur="2.2s"
            begin="0s"
            repeatCount="indefinite"
          />
        )}
        {isAnimated && (
          <animate
            attributeName="opacity"
            values="1;0"
            dur="2.2s"
            begin="0s"
            repeatCount="indefinite"
          />
        )}
      </circle>
      <circle cx="735" cy="620" r="2" fill="#FFD27A">
        {isAnimated && (
          <animate
            attributeName="cy"
            values="620;360"
            dur="2.8s"
            begin="0.6s"
            repeatCount="indefinite"
          />
        )}
        {isAnimated && (
          <animate
            attributeName="opacity"
            values="1;0"
            dur="2.8s"
            begin="0.6s"
            repeatCount="indefinite"
          />
        )}
      </circle>
      <circle cx="720" cy="620" r="1.8" fill="#FFD27A">
        {isAnimated && (
          <animate
            attributeName="cy"
            values="620;420"
            dur="2.0s"
            begin="1.1s"
            repeatCount="indefinite"
          />
        )}
        {isAnimated && (
          <animate
            attributeName="opacity"
            values="1;0"
            dur="2.0s"
            begin="1.1s"
            repeatCount="indefinite"
          />
        )}
      </circle>
      <circle cx="745" cy="620" r="2.2" fill="#FFD27A">
        {isAnimated && (
          <animate
            attributeName="cy"
            values="620;380"
            dur="2.5s"
            begin="1.6s"
            repeatCount="indefinite"
          />
        )}
        {isAnimated && (
          <animate
            attributeName="opacity"
            values="1;0"
            dur="2.5s"
            begin="1.6s"
            repeatCount="indefinite"
          />
        )}
      </circle>
      <circle cx="698" cy="620" r="1.6" fill="#FFD27A">
        {isAnimated && (
          <animate
            attributeName="cy"
            values="620;440"
            dur="1.8s"
            begin="0.9s"
            repeatCount="indefinite"
          />
        )}
        {isAnimated && (
          <animate
            attributeName="opacity"
            values="1;0"
            dur="1.8s"
            begin="0.9s"
            repeatCount="indefinite"
          />
        )}
      </circle>
      <rect width="1440" height="804" fill="url(#cVig)"></rect>
    </svg>
  );
}
