import type { CSSProperties, ReactNode } from "react";
import { AppIcon } from "@/components/AppIcon";
import { DemoPortrait } from "@/components/ConversationArt";
import type { DemoPerson } from "@/lib/demo-workspace";

export type Cue = ({ text: string; own?: boolean; sent?: boolean } | { date: string }) & { delay: number };
type Conversation = { messages: readonly Cue[]; history?: readonly Cue[] };
type StoryContact = { person: DemoPerson; text: string; reply: string };
type PhoneScene = { contact: StoryContact; clock: string } & (
  | Conversation
  | ({ channel: "Text"; topic: string } & Conversation)
  | { channel: "Email"; topic: string }
);

// These controls belong to the fictional animation. Only the player and
// the practice workspace accept input or offer a handoff to a real app.
function StatusBar({ time }: { time: string }) {
  return <div className="story-status" aria-hidden="true">
    <span>{time}</span>
    <span className="story-camera" />
    <svg viewBox="0 0 70 14" fill="currentColor">
      <g aria-label="Reception">
        <rect x="1" y="9" width="3.4" height="4" rx=".9" />
        <rect x="6" y="6.5" width="3.4" height="6.5" rx=".9" />
        <rect x="11" y="4" width="3.4" height="9" rx=".9" />
        <rect x="16" y="1" width="3.4" height="12" rx=".9" />
      </g>
      <path d="M23 4.5Q32 -3 41 4.5L39 6.7Q32 1 25 6.7ZM26 8Q32 3 38 8L36 10.3Q32 7 28 10.3ZM29.3 11.5Q32 9 34.7 11.5L32 14Z" />
      <g aria-label="Battery">
        <rect x="45" y="1.5" width="22" height="11" rx="3" stroke="currentColor" strokeOpacity=".45" fill="none" />
        <rect x="46.5" y="3" width="17.5" height="8" rx="1.8" />
        <path d="M68 5Q71 7 68 9Z" opacity=".55" />
      </g>
    </svg>
  </div>;
}

const Send = () => <span className="story-send"><span className="sr-only">Send</span><AppIcon name="arrowUp" /></span>;

function Messages({ contact, history = [], messages, draft }: Conversation & { contact: StoryContact; draft?: string }) {
  const rows = [...history, ...messages];
  return <div className="story-thread" role="group" aria-label="Alex’s Messages">
    <div className="story-recipient">
      <span aria-hidden="true"><AppIcon name="chevronLeft" /><b>3</b></span>
      <div>
        <DemoPortrait person={contact.person} />
        <strong>{contact.person}<AppIcon name="chevronRight" /></strong>
      </div>
      <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinejoin="round">
        <rect x="1.5" y="5.5" width="14" height="13" rx="3.5" />
        <path d="M15.5 10L21 6.5Q22.5 5.8 22.5 7.5V16.5Q22.5 18 21 17.5L15.5 14Z" />
      </svg>
    </div>
    <div className="story-log">
      <div className="story-transcript">
        {/* A new row lifts the entire thread by its own height, including wrapped lines. */}
        {rows.reduce<ReactNode>((earlier, row, i) =>
          <div className="story-arrival" key={i} data-new={i >= history.length} style={{ "--cue": `${row.delay}s` } as CSSProperties}>
            {earlier}
            {"date" in row ? <div className="story-divider">{row.date}</div> : <div className="story-line">
              <p className={`speech-bubble mix-preview-${row.own ? "outgoing" : "incoming"}`}>
                <span className="sr-only">{row.own ? "Alex" : contact.person} said </span>{row.text}
              </p>
              {row.sent && <strong className="story-delivery">Delivered</strong>}
            </div>}
          </div>, null)}
        {draft && <div className="story-composer story-compose">
          <AppIcon name="plus" /><div>{draft}<Send /></div>
        </div>}
      </div>
      <div className="story-composer story-idle" aria-hidden="true">
        <AppIcon name="plus" /><div>Message<AppIcon name="mic" /></div>
      </div>
    </div>
  </div>;
}

type Prepared = Extract<PhoneScene, { channel: string }>;

function Today({ scene }: { scene: Prepared }) {
  return <div className="story-device">
    <div className="story-app-name">Jump in the Mix</div>
    <div className="story-today">Today <span><AppIcon name="clock" /> Due today</span></div>
    <div className="story-contact">
      <DemoPortrait person={scene.contact.person} />
      <strong>{scene.contact.person}</strong>
      <span><AppIcon name={scene.channel === "Text" ? "message" : "email"} />{scene.channel}</span>
      <small>{scene.topic}</small>
    </div>
    <div className="story-draft"><strong><AppIcon name="edit" />Your draft</strong><p>{scene.contact.text}</p></div>
    <span className="story-open">Open {scene.channel.toLowerCase()} <AppIcon name="external" /></span>
  </div>;
}

function Mail({ scene }: { scene: Extract<PhoneScene, { channel: "Email" }> }) {
  const { contact, topic } = scene;
  return <div className="story-mail" role="group" aria-label="Alex’s Mail">
    <div className="story-inbox">
      <div className="story-mail-bar"><span><AppIcon name="chevronLeft" />Mailboxes</span><span>Edit</span></div>
      <strong className="story-mail-title">Inbox</strong>
      <div className="story-search"><AppIcon name="search" /> Search <AppIcon name="mic" /></div>
      <div className="story-mail-list">
        <div className="story-mail-row story-unread">
          <strong>{contact.person}<small>{scene.clock} AM</small></strong>
          <span>Re: {topic}</span>
          <span>{contact.reply}</span>
        </div>
        <div className="story-mail-row">
          <strong>Jo Bennett<small>8:04 AM</small></strong>
          <span>Revised plans</span>
          <span>Here are the updated drawings.</span>
        </div>
        <div className="story-mail-row">
          <strong>Ben Morris<small>Yesterday</small></strong>
          <span>Garage door repair</span>
          <span>Thanks for coming by on Friday.</span>
        </div>
      </div>
      <div className="story-mail-bar"><AppIcon name="filter" /><small>Updated Just Now</small><AppIcon name="edit" /></div>
      <div className="story-toast"><AppIcon name="check" />Message Sent</div>
    </div>
    <div className="story-compose story-write">
      <div className="story-mail-bar"><span>Cancel</span><Send /></div>
      <strong className="story-mail-title">New Message</strong>
      <div><span>To</span> {contact.person}</div>
      <div><span>Subject</span> {topic}</div>
      <p>{contact.text}</p>
      <p>Alex</p>
    </div>
    <div className="story-mail-thread">
      <div className="story-mail-bar"><span><AppIcon name="chevronLeft" />Inbox</span><span><AppIcon name="chevronUp" /><AppIcon name="chevronDown" /></span></div>
      <strong className="story-subject">{topic}</strong>
      <div className="story-mail-note">
        <strong>Alex <small>Sent</small></strong>
        <p>{contact.text}</p>
      </div>
      <div className="story-mail-note story-answer">
        <strong><span><DemoPortrait person={contact.person} />{contact.person}</span><small>{scene.clock} AM</small></strong>
        <p>{contact.reply}</p>
      </div>
      <div className="story-mail-note story-confirm">
        <strong>Alex <small>Sent <AppIcon name="check" /></small></strong>
        <p>Friday sounds good.</p>
      </div>
      <div className="story-mail-bar" aria-hidden="true"><AppIcon name="trash" /><AppIcon name="archive" /><AppIcon name="undo" /><AppIcon name="edit" /></div>
    </div>
  </div>;
}

export function StoryPhone({ scene }: { scene: PhoneScene }) {
  const prepared = "channel" in scene;
  return <div className="story-phone">
    <div className="story-glass">
      <StatusBar time={scene.clock} />
      <div className="story-screen">
        {prepared && <Today scene={scene} />}
        {prepared && scene.channel === "Email" ? <Mail scene={scene} /> :
          <Messages contact={scene.contact} messages={scene.messages} history={scene.history} draft={prepared ? scene.contact.text : undefined} />}
      </div>
      <div className="story-home-bar" aria-hidden="true" />
    </div>
  </div>;
}
