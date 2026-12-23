import type { ReactNode } from "react";
import type { DemoPerson } from "@/lib/demo-workspace";

function JohnPortrait() {
  return <>
    <circle cx="40" cy="40" r="40" fill="var(--illustration-gold)" />
    <g fill="var(--illustration-ink)" stroke="var(--illustration-ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M14 70Q15 60 31 57L48 56Q60 56 68 67Q44 90 14 70Z" fill="var(--violet)" />
      <path d="M31 44L29 59Q42 71 48 60L48 49Z" fill="var(--illustration-peach)" />
      <path d="M34 53Q40 58 48 59V49Z" />
      <path d="M21 35Q20 15 41 16Q62 14 60 37Q63 50 52 55Q39 60 29 47Q21 48 21 35Z" fill="var(--illustration-peach)" />
      <path d="M26 39C19 41 14 34 17 29C9 24 15 15 21 16C20 9 28 7 33 11C37 3 49 6 49 11C59 6 66 16 61 21Q65 28 55 29Q52 29 48 25Q45 33 36 30L30 39Z"/>
      <path d="M30 37C22 27 16 42 28 45" fill="var(--illustration-peach)" />
      <path d="M24 38L27 40M50 36L52 41L49 42M43 46Q47 50 52 46" fill="none" strokeWidth="1.7" />
      <path d="M36 34Q39 31 43 33M54 32Q56 30 59 32" fill="none"/>
      <ellipse cx="41" cy="38" rx="1.5" ry="2.4" stroke="none"/><ellipse cx="56.5" cy="37" rx="1.5" ry="2.4" stroke="none"/>
      <path d="M27 60Q36 70 50 63M22 67L24 72M56 66L55 73" fill="none" />
      <path d="M21 23Q23 18 28 19M31 16Q36 18 40 13" fill="none" stroke="var(--on-violet)" strokeOpacity=".45" />
    </g>
  </>;
}

// The same fictional person can appear on multiple pages and in multiple conversations.
const portraits: Record<DemoPerson, ReactNode> = {
  "John Rivera": <JohnPortrait />,
  "Sam Taylor": <Portrait background="lilac" skin="umber" hair="bun" shirt="gold" earrings />,
  "Jordan Lee": <Portrait background="mint" skin="peach" hair="sweep" shirt="lilac" glasses />,
  "Chris Parker": <Portrait background="peach" skin="caramel" hair="crop" shirt="mint" beard />,
  "Morgan Ellis": <Portrait background="mint" skin="peach" hair="bob" shirt="gold" earrings />,
  "Jordan Rivera": <Portrait background="gold" skin="caramel" hair="sweep" shirt="mint" beard />,
  "Alex Morgan": <Portrait background="lilac" skin="umber" hair="bob" shirt="peach" glasses />
};

export function DemoPortrait({ person }: { person: DemoPerson }) {
  return <svg aria-hidden="true" viewBox="0 0 80 80" className="mix-preview-portrait">
    {portraits[person]}
  </svg>;
}

type PortraitProps = {
  background: "gold" | "lilac" | "peach" | "mint";
  skin: "peach" | "caramel" | "umber";
  hair: "bun" | "sweep" | "crop" | "bob";
  shirt: "lilac" | "mint" | "gold" | "peach";
  glasses?: boolean;
  earrings?: boolean;
  beard?: boolean;
};

function Portrait({ background, skin, hair, shirt, glasses, earrings, beard }: PortraitProps) {
  const ink = "var(--illustration-ink)";
  const complexion = `var(--illustration-${skin})`;
  const hairColor = hair === "bob" && !glasses ? "var(--illustration-copper)" : ink;
  return <>
    <circle cx="40" cy="40" r="40" fill={`var(--illustration-${background})`} />
    <g stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill={complexion}>
      {hair === "bun" && <>
        <path fill={ink} d="M38 22C31 11 39 4 46 6C53 0 66 8 63 15C69 23 58 31 52 28Z" />
        <path fill="var(--illustration-gold)" d="M36 18Q52 7 59 26L49 29Z" />
      </>}
      {hair === "bob" && <path fill={hairColor} d="M22 65Q10 64 11 50L14 30C17 3 55 1 63 23Q69 44 70 52Q70 65 53 65Z" />}
      <path d="M12 80Q14 60 32 58L49 58Q65 59 70 80Z" fill={`var(--illustration-${shirt})`} />
      <path d="M31 48L31 59Q39 70 51 59L49 46Z" />
      <path d="M31 51L32 57Q40 62 49 51Z" fill={ink} />
      <path d="M26 60Q37 78 56 60M22 72L23 79M59 71L58 79" fill="none" />
      <path d="M20 32Q20 11 41 13Q60 14 60 35L59 40Q58 50 48 54Q35 62 24 50Q20 46 20 32Z" />
      <g fill={hairColor}>
        {hair === "bun" && <path d="M20 34Q10 14 32 12Q60 6 63 30L58 42L52 36Q41 32 33 20Q29 30 20 34Z" />}
        {hair === "sweep" && <path d="M20 33Q14 29 15 21L9 22Q10 15 21 12Q29 3 49 10Q56 8 62 17Q68 26 59 40L53 35L49 21Q37 32 20 33Z" />}
        {hair === "crop" && <path d="M20 34Q15 30 17 23Q17 7 35 10Q45 5 53 12Q67 14 60 37L54 39L50 25Q34 28 22 25Z" />}
        {hair === "bob" && <path d="M19 35Q15 12 37 10Q59 6 63 32L59 45L54 39Q53 28 42 21Q36 32 19 35Z" />}
      </g>
      <path d="M54 39C61 28 69 41 56 45" />
      <path d="M59 39L57 41M34 38L31 43L35 44" strokeWidth="1.6" fill="none" />
      {earrings && <circle cx="58" cy="46" r="3.5" fill="var(--illustration-gold)" />}
      {beard && <path d="M22 44Q28 50 35 46Q41 48 49 45L55 41Q55 56 37 58Q24 58 22 44Z" fill={ink} />}
      <path d="M23 34Q26 32 30 33M39 32Q43 30 47 32" fill="none" />
      <g fill={ink} stroke="none">
        <ellipse cx="27" cy="38" rx="1.7" ry="2.4" />
        <ellipse cx="42" cy="37" rx="1.7" ry="2.4" />
      </g>
      {glasses && <g fill="none">
        <circle cx="26" cy="39" r="7" /><circle cx="44" cy="38" r="7.5" />
        <path d="M33 38Q35 36 37 38M52 37L57 36" />
      </g>}
      <path d="M31 48Q36 54 42 47" fill="none" stroke={beard ? "var(--on-violet)" : ink} />
      <path d={hair === "crop" ? "M21 22Q24 15 32 15" : "M21 22Q22 17 27 16M31 15L36 14"} fill="none" stroke="var(--on-violet)" strokeOpacity=".5" />
    </g>
  </>;
}

// Paper plane, flight path and a ringing reminder frame the conversation.
export function ConversationArt() {
  return <div className="mix-preview-art" aria-hidden="true">
    <svg className="mix-preview-flight" viewBox="0 0 226 314" fill="none">
      <path d="M128 300C182 284 221 241 197 188C176 141 132 167 156 195C188 230 232 149 146 70" stroke="var(--violet-mark)" strokeDasharray="6 8" strokeWidth="2.5" strokeLinecap="round" />
      <g stroke="var(--illustration-ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M61 44L191 7L148 105L116 73L92 88L97 59Z" fill="var(--illustration-lilac)"/>
        <path d="M93 88L110 62L191 7L148 105L116 73Z" fill="var(--illustration-ink)"/>
        <path d="M191 7L108 64L148 105Z" fill="var(--violet)"/>
        <path d="M61 44L191 7L97 59Z" fill="var(--on-violet)"/>
        <path d="M108 64L178 16" stroke="var(--illustration-lilac)" strokeWidth="2"/>
      </g>
      <g stroke="var(--violet-mark)" strokeWidth="4" strokeLinecap="round">
        <path d="M62 62L35 72M71 71L57 80M77 80L64 93"/>
      </g>
    </svg>
    <svg className="mix-preview-ring" viewBox="0 0 144 144" fill="none">
      <g stroke="var(--illustration-ink)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" transform="rotate(-19 72 72)">
        <circle cx="72" cy="71" r="56" fill="var(--on-violet)" strokeWidth="2.5"/>
        <circle cx="72" cy="104" r="10" fill="var(--illustration-gold)"/>
        <path d="M66 43V36C66 27 78 27 78 36V43" fill="var(--illustration-gold)"/>
        <path d="M40 91C49 83 46 78 48 63C51 34 93 34 96 63C98 78 95 83 104 91Q110 99 103 102Q71 108 41 102Q34 99 40 91Z" fill="var(--illustration-gold)"/>
        <path d="M57 65Q58 55 68 52" stroke="var(--on-violet)" strokeWidth="5"/>
        <path d="M39 63Q40 53 47 46M105 52L109 62"/>
      </g>
      <path d="M15 43L4 40M23 29L7 16M37 19L32 5" stroke="var(--violet-mark)" strokeWidth="5" strokeLinecap="round"/>
    </svg>
    <svg className="mix-preview-stars" viewBox="0 0 72 108" fill="none">
      <path d="M29 12Q30 39 53 42Q31 46 29 72Q26 47 5 42Q26 38 29 12Z" fill="var(--illustration-gold)" stroke="var(--illustration-ink)" strokeWidth="3" strokeLinejoin="round"/>
      <path d="M54 63Q56 79 69 82Q56 85 54 102Q52 85 39 82Q52 79 54 63Z" fill="var(--violet-mark)"/>
    </svg>
  </div>;
}
