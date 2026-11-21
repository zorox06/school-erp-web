import React from "react";
export default function Campus() {
  return (
    <svg
      className="campus"
      aria-hidden="true"
      viewBox="0 0 620 340"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <pattern
          id="brick"
          width="27"
          height="15"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 15h27M12 0v6"
            stroke="#b76f55"
            strokeWidth="1.5"
            opacity=".6"
          />
        </pattern>
      </defs>
      <circle cx="457" cy="69" r="40" fill="#f3c66e" />
      <path d="M0 223Q124 108 246 194T620 149V340H0Z" fill="#91ac88" />
      <path d="M0 221q102-62 229 13t391-39v145H0Z" fill="#658e78" />
      <g stroke="#526d61" strokeWidth="2.5" fill="none">
        <path d="M88 92q7-5 13 4 5-8 13-7m239-38q6-5 12 3 5-7 11-6" />
      </g>
      <path d="M72 173h376v107H72z" fill="#efbf8a" />
      <path d="M72 173h376v107H72z" fill="url(#brick)" />
      <path d="m53 177 46-50h342l33 50z" fill="#477d75" />
      <path
        d="m72 175 30-36h324"
        fill="none"
        stroke="#60968a"
        strokeWidth="3"
      />
      <path d="M209 161l64-63 64 63v127H209z" fill="#fae2ab" />
      <path d="m196 163 77-76 76 76-9 8-67-64-68 65z" fill="#284f4a" />
      <path
        d="M272 87V52l35 8-35 12"
        fill="#d86d4c"
        stroke="#455c4f"
        strokeWidth="2"
      />
      <circle
        cx="273"
        cy="152"
        r="17"
        fill="#fff1c7"
        stroke="#49736b"
        strokeWidth="4"
      />
      <path d="M273 140v12l9 4" fill="none" stroke="#385d54" strokeWidth="3" />
      {[90, 126, 162, 353, 390].map((x) => (
        <g key={x} transform={"translate(" + x + " 193)"}>
          <rect width="21" height="32" fill="#43635a" />
          <path d="M10 0v32M0 16h21" stroke="#edc993" strokeWidth="2" />
        </g>
      ))}
      <path d="M246 278v-54a27 27 0 0154 0v54z" fill="#38635b" />
      <path d="M273 204v74" stroke="#89a08d" strokeWidth="3" />
      <path d="M0 269q114-22 222 3t398-13v81H0z" fill="#477a62" />
      <path d="M246 271h55q-3 24 86 69H177q83-45 69-69" fill="#e0bc8b" />
      {[
        [43, 264, 1.04],
        [503, 261, 1.23],
        [561, 274, 0.78],
      ].map(([x, y, s]) => (
        <g
          key={x}
          transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
        >
          <path d="M-4 9v-80h7V9z" fill="#624f43" />
          <path
            d="M0-135c-19 7-47 54-42 80 3 18 23 28 42 25 24 1 41-13 40-31-1-26-23-68-40-74Z"
            fill={x === 503 ? "#315f51" : "#5a8567"}
          />
          <path
            d="M0-41v-58m0 40-17-16m17 2 12-14"
            fill="none"
            stroke="#98a77c"
            strokeWidth="2"
          />
        </g>
      ))}
      <path
        d="M0 313q125-26 193-5m185 11q108-29 242-18"
        stroke="#6f9974"
        strokeWidth="3"
        fill="none"
      />
    </svg>
  );
}
