"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import brandLogo from "../../public/brand-logo.png";
import { AppIcon } from "@/components/AppIcon";
import { ConversationArt } from "@/components/ConversationArt";
import { StoryPhone, type Cue } from "@/components/StoryPhone";
import { TrailerArt } from "@/components/TrailerArt";

// The trailer tells a specific story. The workspace starts after the quotes went out.
const john = {
  person: "John Rivera",
  text: "Hi John, the kitchen repair comes to $850, including parts and labor.",
  reply: "Thanks, Alex! Let’s get started tomorrow."
} as const;
const sam = {
  person: "Sam Taylor",
  text: "Hi Sam, how was the move? When can I measure for the shelves?",
  reply: "All moved in! Can you come Friday?"
} as const;

const monday: Cue[] = [
  { date: "Monday, 2:15 PM", delay: 0 },
  { text: "Thanks for stopping by, Alex. Can you send the kitchen quote?", delay: 0.4 },
  { text: "I’m on another job. I’ll send it tonight.", own: true, delay: 3.9 },
  { text: "Thanks! We’re picking someone tomorrow.", delay: 7 }
];

const scenes = [
  { id: "meet", seconds: 5.6, title: "Meet Alex.", caption: "He runs a home repair business. Most days, he’s the whole crew.", pose: "hello" },
  { id: "promise", seconds: 10, title: "Just one more job.", contact: john, clock: "2:15", messages: monday },
  { id: "late", seconds: 8.8, title: "Just one more job.", contact: john, clock: "9:10", history: monday, messages: [
    { date: "Two days later (Wednesday, 9:10 AM)", delay: 0.3 },
    { text: "Hi John, I’ve got your quote ready. Can I email it now?", own: true, delay: 1.8 },
    { text: "Sorry, Alex. We went with someone else yesterday.", delay: 5.2 }
  ] },
  { id: "remember", seconds: 4.8, title: "And then there’s Sam.", caption: "Alex promised to check in. Was that this Monday or next?", pose: "missed" },
  { id: "timing", seconds: 15.6, title: "It was this Monday.", contact: sam, clock: "8:30", messages: [
    { date: "Last Thursday", delay: 0 },
    { text: "Can we talk about the shelves after I move on Friday?", delay: 0.4 },
    { text: "Sure, I’ll check in Monday.", own: true, delay: 3.7 },
    { date: "Tuesday, 8:30 AM", delay: 5.9 },
    { text: "Hey Alex, I didn’t hear from you yesterday. Are you still available to do my shelves?", delay: 7 },
    { text: "Sorry, I forgot to check in. Yes, I can still do the shelves.", own: true, delay: 11.8 }
  ] },
  { id: "rush", seconds: 8.8, title: "Then it all hits at once.", pose: "busy" },
  { id: "turn", seconds: 5.6, title: "Time to jump in the mix.", caption: "Now Alex sets a follow-up as soon as he makes a promise.", pose: "ready" },
  { id: "quote", seconds: 11.8, title: "Back to Monday.", contact: john, clock: "5:45", channel: "Text", topic: "Kitchen quote",
    history: monday, messages: [
      { text: john.text, own: true, sent: true, delay: 6.92 },
      { text: john.reply, delay: 8.6 }
    ] },
  { id: "email", seconds: 17, title: "Sam’s next.", contact: sam, clock: "8:30", channel: "Email", topic: "Measuring for shelves" },
  { id: "demo", seconds: 0, title: "Your turn.", caption: "See who’s on Alex’s list today and how one Mix fills in each draft.", pose: "ready" }
] as const;

type Scene = typeof scenes[number];
const alerts = [
  ["phone", "Ben", "Missed call", 0.15],
  ["email", "Jo", "Revised plans", 1.45],
  ["message", "Leah", "Still coming?", 2.55],
  ["phone", "Luis", "Voicemail", 3.45],
  ["message", "Amy", "Any update?", 4.15],
  ["email", "Pat", "New request", 4.7],
  ["phone", "Chris", "Missed call", 5.1],
  ["message", "Kim", "Got a minute?", 5.4]
] as const;

const delay = (seconds: number) => ({ "--cue": `${seconds}s` }) as CSSProperties;

function Interruptions() {
  return <div className="story-alerts">
    {alerts.map(([icon, name, note, seconds]) => <div key={name} className="story-alert" style={delay(seconds)}>
      <span><AppIcon name={icon} /></span><strong>{name}</strong><span>{note}</span>
    </div>)}
  </div>;
}

function Shot({ scene, active }: { scene: Scene; active: boolean }) {
  return <div className="story-scene" data-shot={scene.id} aria-hidden={!active} inert={!active}>
    <h2>{scene.title}</h2>
    {"caption" in scene && <p className="story-caption">{scene.caption}</p>}
    {"contact" in scene && <StoryPhone scene={scene} />}
    {"pose" in scene && <div className="story-illustration">
      {active && <TrailerArt pose={scene.pose} />}
      {scene.id === "meet" && <p className="speech-bubble mix-preview-incoming story-hello">Hi!</p>}
      {scene.id === "rush" && <Interruptions />}
    </div>}
    {(scene.id === "rush" || scene.id === "turn") && <div className="story-reveal" aria-hidden="true">
      <Image src={brandLogo} alt="" unoptimized loading="eager" />
    </div>}
  </div>;
}

// Timed shots share a CSS playback state. A manual step shows the entire shot, even
// with reduced motion. On the final frame only Alex moves, with no scene clock.
export function FollowUpStory() {
  const frame = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stepped, setStepped] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(false);
  const last = index === scenes.length - 1;
  const moving = visible && !paused && !reduced;
  const playing = moving && !last;

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReduced(motion.matches);
    let inView = false;
    const syncVisibility = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && (entry.intersectionRatio >= 0.45 ||
        entry.intersectionRect.height >= Math.min(300, window.innerHeight / 2));
      syncVisibility();
    }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.45] });
    syncMotion();
    observer.observe(frame.current!);
    document.addEventListener("visibilitychange", syncVisibility);
    motion.addEventListener("change", syncMotion);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      motion.removeEventListener("change", syncMotion);
    };
  }, []);

  function go(to: number, manual = false) {
    setIndex(to);
    setPaused(manual && to !== scenes.length - 1);
    setStepped(manual);
  }

  return <section className="mix-preview follow-up-story" ref={frame} aria-label="Meet Alex, a fictional story"
    data-playing={playing} data-idle={last && moving} data-stepped={stepped || last} data-scene={index}>
    <ConversationArt />
    <div className="story-stage" aria-live={playing ? "off" : "polite"} aria-atomic="true">
      {scenes.map((scene, i) => <Shot key={scene.id} scene={scene} active={i === index} />)}
    </div>
    <div className="story-top"><span>Fictional story</span><span>{index + 1} of {scenes.length}</span></div>
    <div className="story-progress" aria-hidden="true">
      {scenes.map((scene, i) => <span key={scene.id} data-complete={i < index || last} data-seconds={scene.seconds}>
        {i === index && !last && <i style={{ animationDuration: `${scene.seconds}s` }} onAnimationEnd={() => go(i + 1)} />}
      </span>)}
    </div>
    <div className="story-controls">
      <div>
        <button type="button" className="mix-preview-tool" aria-label="Previous scene" disabled={!index} onClick={() => go(index - 1, true)}><AppIcon name="chevronLeft" /></button>
        {(!reduced || last) && <button type="button" className="mix-preview-tool story-play" aria-label={last ? "Replay story" : paused ? "Resume story" : "Pause story"}
          onClick={() => last ? go(0) : stepped ? go(index) : setPaused(!paused)}>
          <AppIcon name={last ? "refresh" : paused ? "play" : "pause"} />
        </button>}
        {last
          ? !reduced && <button type="button" className="mix-preview-tool" aria-label={paused ? "Resume animation" : "Pause animation"} onClick={() => setPaused(!paused)}>
            <AppIcon name={paused ? "play" : "pause"} />
          </button>
          : <button type="button" className="mix-preview-tool" aria-label="Next scene" onClick={() => go(index + 1, true)}><AppIcon name="chevronRight" /></button>}
      </div>
      {last
        ? <Link className="button primary" href="/demo" prefetch={false}>View Alex’s demo <AppIcon name="chevronRight" /></Link>
        : <a className="text-link" href="#sample" data-demo-trigger data-demo-client="client">Try a draft <AppIcon name="arrowDown" /></a>}
    </div>
  </section>;
}
