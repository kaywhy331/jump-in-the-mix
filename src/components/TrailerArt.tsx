// Original cutout animation. All rotations are around joints in the 460 × 320 viewBox.
type Pose = "hello" | "missed" | "busy" | "ready";

function Street() {
  return <g className="alex-street" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
    <path d="M6 250H454M12 238H50M413 239H447M14 269H446" />
    <path d="M12 227V181L65 134L119 181V242H76V203H55V242H12ZM3 181L65 125L126 181M23 159V130H38V146" />
    <path d="M28 190H42V211H28ZM88 190H102V211H88ZM345 228V153L396 110L447 153V228M337 156L396 101L455 156M404 228V191H425V228" />
    <path d="M368 158H383V179H368ZM404 158H419V179H404ZM368 191H383V213H368Z" />
    <path d="M40 65H116C120 57 113 48 101 49C96 29 72 29 65 49C49 43 38 54 40 65ZM356 63H424C424 53 418 48 408 49C399 30 377 32 373 49Q355 47 356 63Z" />
    <path d="M0 242Q-2 219 12 218Q26 217 26 232Q44 234 42 252M422 245Q416 230 432 228Q427 212 444 207Q458 207 461 222" />
  </g>;
}

function Face({ pose }: { pose: Pose }) {
  const smiling = pose === "hello" || pose === "ready";
  return <g className="alex-head">
    {/* One continuous silhouette from the temple through the beard. */}
    <path fill="var(--illustration-ink)" d="M188 158C152 149 148 83 177 57C211 26 282 48 283 106C284 144 277 182 246 183C216 184 202 173 188 158Z" />
    <path d="M197 86Q226 55 272 72C280 83 281 95 281 109C281 122 280 132 278 141Q266 142 258 150Q235 146 226 154C207 149 200 135 199 117Z" stroke="none" />
    <path fill="var(--illustration-ink)" d="M181 128Q158 121 162 98C136 88 145 57 166 53Q160 23 192 30C205 4 240 18 244 29C261 15 284 29 278 49C301 49 306 80 278 88Q259 91 251 76Q235 97 208 85Q205 103 197 109L196 127Z" />
    {/* The ear covers the lower end of the pencil. */}
    <g transform="rotate(17 184 118)" strokeWidth="3">
      <path d="M135 118L147 113H189V123H147Z" fill="var(--illustration-gold)" />
      <path d="M135 118L147 113V123Z" fill="var(--on-violet)" />
      <path d="M136 118H139M166 113V123" fill="none" />
      <path d="M150 116H163" stroke="var(--on-violet)" strokeWidth="1.6" />
    </g>
    <path d="M194 119C183 105 165 113 171 129C174 138 183 144 194 144" />
    <path d="M178 123Q185 121 187 132M251 117L256 133L247 135" fill="none" strokeWidth="3" />
    <path d="M171 65Q168 58 178 54M188 47Q200 48 206 36M219 34Q227 34 231 41" fill="none" stroke="var(--illustration-lilac)" strokeWidth="3" />
    <g fill="var(--illustration-ink)" stroke="none" className="alex-eyes">
      <ellipse cx={pose === "hello" ? 229 : 234} cy={pose === "hello" ? 119 : 123} rx="4.6" ry="7" />
      <ellipse cx={pose === "hello" ? 268 : 272} cy={pose === "hello" ? 117 : 121} rx="4" ry="6.5" />
    </g>
    <path d={smiling ? "M215 106Q225 99 236 104M261 102Q270 97 278 103" : "M215 109Q229 109 237 101M261 100Q265 107 278 108"} fill="none" strokeWidth="5" />
    {pose === "ready"
      ? <path d="M225 143Q246 151 270 141Q266 169 249 170Q233 170 225 143Z" fill="var(--on-violet)" strokeWidth="3" />
      : <path d={smiling ? "M235 148Q247 153 263 146Q260 165 247 164Q238 163 235 148Z" : "M239 158Q249 151 260 155"} fill={smiling ? "var(--on-violet)" : "none"} stroke={smiling ? "var(--illustration-ink)" : "var(--illustration-peach)"} strokeWidth="3" />}
    <path d="M213 135L219 131M222 136L227 132" fill="none" strokeWidth="2" />
  </g>;
}

function Wave() {
  return <g className="alex-forearm">
    <path d="M76 268L62 181C62 169 55 156 58 133L64 100Q67 91 74 96Q77 98 76 108L74 128L81 86Q84 77 91 81Q95 84 93 96L90 126L99 88Q103 80 110 86Q113 89 109 104L104 129L114 103Q119 95 125 101Q129 104 125 117L118 144L132 133Q144 126 146 138L130 163Q122 176 105 184L130 249Q137 280 107 288Q81 294 76 268Z" />
    <path d="M74 128L73 136M90 126L89 135M104 129L103 137M118 144Q102 145 94 160M75 179Q88 187 105 184" fill="none" strokeWidth="3" />
    <path d="M66 203L112 190L119 209L68 221Z" fill="var(--illustration-ink)" />
    <rect x="79" y="194" width="23" height="22" rx="5" transform="rotate(-15 90 205)" fill="var(--on-violet)" strokeWidth="3" />
    <g className="alex-wave-lines" fill="none" stroke="var(--violet-mark)" strokeWidth="5">
      <path d="M45 139Q30 110 47 81M27 143Q15 126 18 103M116 57L124 40M133 70L150 57" />
    </g>
  </g>;
}

function InHand() {
  return <g className="alex-phone">
    <g transform="translate(6 0) rotate(12 346 198)">
      {/* The palm and tapping thumb sit on the screen side of the phone. */}
      <path d="M321 201Q309 211 313 231Q319 245 319 258L313 289C309 321 355 330 364 300L367 258Q367 252 375 245L383 203Z" />
      <g className="alex-thumb">
        <path d="M315 231C306 220 300 210 302 195L304 179C305 166 316 166 321 176L326 210" />
        <path d="M308 191L314 193" fill="none" strokeWidth="2.5" />
      </g>
      <rect x="315" y="134" width="61" height="113" rx="12" fill="var(--illustration-lilac)" />
      <rect x="321" y="134" width="57" height="113" rx="11" fill="var(--illustration-ink)" strokeWidth="3" />
      <g fill="var(--illustration-lilac)" stroke="none">
        <rect x="326" y="140" width="20" height="29" rx="7" />
        <circle cx="341" cy="201" r="2" />
      </g>
      <g fill="var(--illustration-ink)" stroke="none">
        <circle cx="333" cy="148" r="4.5" /><circle cx="338" cy="160" r="4.5" />
      </g>
      <circle cx="341" cy="147" r="2" fill="var(--on-violet)" stroke="none" />
      <path d="M331 191Q341 183 351 191M335 196Q341 191 347 196" fill="none" stroke="var(--illustration-lilac)" strokeWidth="3" />
      {/* Fingertips curl around the far edge, with the little finger under the corner. */}
      <g strokeWidth="3.6">
        <path d="M382 199C390 187 383 178 373 182L357 189C347 194 351 206 361 203L377 198" />
        <path d="M382 215C391 203 384 193 374 197L354 205C344 209 348 222 359 219L377 213" />
        <path d="M380 230C388 218 383 210 373 213L356 220C347 224 351 236 361 234L376 228" />
        <path d="M367 258Q367 252 375 245C383 237 383 225 373 228L361 234C353 238 356 248 364 247" />
        <path d="M325 255Q335 260 345 259" fill="none" strokeWidth="2.5" />
      </g>
    </g>
    <path d="M388 176L408 161M391 187L418 186M391 198L409 207" fill="none" stroke="var(--violet-mark)" className="alex-ring" />
  </g>;
}

export function TrailerArt({ pose }: { pose: Pose }) {
  return <svg className="alex-art" viewBox="0 0 460 320" preserveAspectRatio="xMidYMax meet" aria-hidden="true" data-pose={pose}>
    <circle cx="228" cy="176" r="146" fill="var(--illustration-gold)" />
    <Street />
    <g stroke="var(--illustration-ink)" strokeWidth="4.5" fill="var(--illustration-peach)" strokeLinejoin="round" strokeLinecap="round">
      <path fill="var(--violet)" d="M212 177Q181 181 145 199Q123 214 111 240L101 264L143 289L157 269L151 327H309L310 268L325 288L359 265Q341 214 306 195L248 175Z" />
      <path d="M193 156L192 183Q208 217 248 190V158Z" />
      <path fill="none" d="M185 188Q205 222 256 195M157 269L163 252M309 268L305 254" />
      {/* Double straps and bib, with a pocket and tape measure. */}
      <path fill="var(--illustration-gold)" d="M158 327L163 243L153 196L176 186L193 239H267L274 184L296 191L296 244L302 327Z" />
      <path d="M167 244H292M194 269H267V302L232 315L194 302Z" fill="none" strokeWidth="3" />
      <path d="M201 276H259M201 282V297L232 307L260 297V282" fill="none" strokeDasharray="4 5" strokeWidth="2" />
      <circle cx="177" cy="232" r="6" fill="var(--on-violet)" />
      <circle cx="281" cy="232" r="6" fill="var(--on-violet)" />
      <path d="M211 268V246Q220 232 229 246V268" fill="var(--violet)" strokeWidth="3" />
      <path d="M251 268L259 251L268 255L262 268" fill="var(--on-violet)" strokeWidth="3" />
      <Face pose={pose} />
      {pose === "hello"
        ? <path d="M110 241L80 260Q84 288 107 289Q128 288 143 267ZM309 326L310 272L345 263L360 326" />
        : <path d="M110 247L87 326H137L153 271ZM307 262L311 288Q322 306 341 289L348 250Z" />}
      <path d="M109 231L154 257L145 278L97 252ZM306 249L346 230L356 250L313 270Z" fill="var(--illustration-lilac)" />
      {pose === "hello" ? <Wave /> : <InHand />}
    </g>
  </svg>;
}
