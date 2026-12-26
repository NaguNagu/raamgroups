"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Microphone, Stop } from "@phosphor-icons/react";
import { today } from "@/lib/domain";
import {
  spokenChoice,
  spokenProduct,
  spokenValue,
  type VoiceKind,
} from "@/lib/voice";

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
function recognizer(): (new () => Recognition) | undefined {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}
const never = () => () => {};
// Only one field can listen at a time.
let active: { cancel: () => void } | null = null;
// Hides the previous field's message when another field starts listening.
let clearLast: (() => void) | null = null;

const problems: Record<string, string> = {
  "not-allowed":
    "Microphone is blocked. Allow the microphone for this site in your browser settings, then try again.",
  "service-not-allowed":
    "Voice typing is not available here. Open this site in Chrome and try again.",
  "audio-capture": "No microphone was found on this device.",
  network: "Voice typing needs an internet connection. Please try again.",
  "language-not-supported": "Voice typing is not available on this device.",
};
const hints: Partial<Record<VoiceKind, string>> = {
  number: "say a number, like 240 point 50",
  phone: "say all 10 digits",
  whatsapp: "say the 10-digit mobile number",
  date: "say a date, like 26 December or today",
  email: "say it like: name at gmail dot com",
};

function write(field: Field, value: string) {
  const type =
    field instanceof HTMLSelectElement
      ? HTMLSelectElement
      : field instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement
        : HTMLInputElement;
  // The native setter lets React notice the change as if it had been typed.
  Object.getOwnPropertyDescriptor(type.prototype, "value")!.set!.call(
    field,
    value,
  );
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.dispatchEvent(new Event("change", { bubbles: true }));
}
function kindOf(field: Field, kind?: VoiceKind): VoiceKind {
  if (kind) return kind;
  switch (field.type) {
    case "number":
      return "number";
    case "tel":
      return "phone";
    case "email":
      return "email";
    case "date":
      return "date";
    case "search":
      return "search";
    default:
      return "text";
  }
}
// Returns the value to fill in and the words to show for it.
function understand(
  field: Field,
  said: string,
  kind: VoiceKind,
  choices?: string[],
) {
  if (field instanceof HTMLSelectElement) {
    const choice = spokenChoice(
      said,
      [...field.options]
        .filter((o) => !o.disabled)
        .map((o) => ({ value: o.value, label: o.text })),
    );
    return choice && { value: choice.value, shown: choice.label };
  }
  if (choices) {
    const product = spokenProduct(said, choices);
    if (product) return { value: product, shown: product };
  }
  let value = spokenValue(said, kind, today());
  if (value === null) return null;
  // Longer notes and addresses can be spoken in several goes.
  if (field instanceof HTMLTextAreaElement && field.value.trim())
    value = `${field.value.trimEnd()} ${value}`;
  if (field.maxLength > 0) value = value.slice(0, field.maxLength);
  return { value, shown: value };
}

export function VoiceButton({
  kind,
  choices,
  disabled,
}: {
  kind?: VoiceKind;
  // Known names to match against, such as the stock list.
  choices?: string[];
  disabled?: boolean;
}) {
  const supported = useSyncExternalStore(
    never,
    () => !!recognizer(),
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const session = useRef<{ cancel: () => void; stop: () => void } | null>(null);
  useEffect(() => () => session.current?.cancel(), []);
  useEffect(() => {
    if (!message || listening) return;
    const timer = setTimeout(() => setMessage(""), failed ? 6000 : 2500);
    return () => clearTimeout(timer);
  }, [message, listening, failed]);
  if (!supported) return null;

  function start() {
    if (session.current) return session.current.stop();
    const field = button.current?.parentElement?.querySelector<Field>(
      "input, textarea, select",
    );
    const Recognizer = recognizer();
    if (!field || !Recognizer) return;
    active?.cancel();
    clearLast?.();
    clearLast = () => setMessage("");
    const fieldKind = kindOf(field, kind);
    const recognition = new Recognizer();
    recognition.lang = "en-IN";
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    let heard: string[] = [];
    let problem = "";
    const finish = (text: string, bad: boolean) => {
      if (active === current) active = null;
      session.current = null;
      setListening(false);
      setFailed(bad);
      setMessage(text);
    };
    const current = {
      stop: () => recognition.stop(),
      cancel: () => {
        recognition.onresult = recognition.onerror = recognition.onend = null;
        recognition.abort();
        finish("", false);
      },
    };
    recognition.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      heard = Array.from(
        { length: result.length },
        (_, i) => result[i].transcript as string,
      ).filter((text) => text.trim());
      if (heard[0]) setMessage(heard[0]);
    };
    recognition.onerror = (event) => {
      problem = event.error;
    };
    recognition.onend = () => {
      if (problems[problem]) return finish(problems[problem], true);
      if (!heard.length)
        return finish(
          "Nothing was heard. Tap the mic and speak clearly.",
          true,
        );
      for (const said of heard) {
        const result = understand(field, said, fieldKind, choices);
        if (!result) continue;
        write(field, result.value);
        // Some fields refuse values, such as a part quantity in the cart.
        setTimeout(() => {
          const kept =
            field.value === result.value ||
            (fieldKind === "number" &&
              Number(field.value) === Number(result.value));
          finish(
            kept
              ? `Filled in: ${result.shown}`
              : `“${result.shown}” cannot be used here.`,
            !kept,
          );
        }, 60);
        return;
      }
      const hint =
        field instanceof HTMLSelectElement
          ? "say one of the choices in the list"
          : hints[fieldKind];
      finish(
        `Heard “${heard[0]}”. Please try again${hint ? `: ${hint}` : ""}.`,
        true,
      );
    };
    session.current = current;
    active = current;
    setFailed(false);
    setMessage("");
    setListening(true);
    try {
      recognition.start();
    } catch {
      current.cancel();
      setFailed(true);
      setMessage("Voice typing could not start. Please try again.");
    }
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`voice-button ${listening ? "is-listening" : ""}`}
        aria-label={listening ? "Stop listening" : "Fill by voice"}
        aria-pressed={listening}
        title="Fill by voice"
        disabled={disabled}
        onClick={(event) => {
          event.preventDefault();
          start();
        }}
      >
        {listening ? (
          <Stop size={17} weight="fill" />
        ) : (
          <Microphone size={18} />
        )}
      </button>
      {(listening || message) &&
        createPortal(
          <div
            className={`voice-toast ${failed ? "is-error" : ""}`}
            role={failed ? "alert" : "status"}
          >
            {listening ? <strong>Listening… speak now</strong> : null}
            {message && <span>{message}</span>}
          </div>,
          document.body,
        )}
    </>
  );
}
function VoiceField({
  voice,
  choices,
  disabled,
  className = "",
  children,
}: {
  voice?: VoiceKind;
  choices?: string[];
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`voice-field ${className}`}>
      {children}
      <VoiceButton kind={voice} choices={choices} disabled={disabled} />
    </span>
  );
}
type Voice = { voice?: VoiceKind };
// Same as the plain fields, with a mic button inside. Passwords, files and tick
// boxes stay plain: a password must never be spoken aloud or sent as audio.
export function Input({
  voice,
  choices,
  ...props
}: ComponentProps<"input"> & Voice & { choices?: string[] }) {
  return (
    <VoiceField voice={voice} choices={choices} disabled={props.disabled}>
      <input {...props} />
    </VoiceField>
  );
}
export function Textarea({
  voice,
  ...props
}: ComponentProps<"textarea"> & Voice) {
  return (
    <VoiceField voice={voice} disabled={props.disabled} className="is-tall">
      <textarea {...props} />
    </VoiceField>
  );
}
export function Select(props: ComponentProps<"select">) {
  return (
    <VoiceField disabled={props.disabled} className="is-select">
      <select {...props} />
    </VoiceField>
  );
}
