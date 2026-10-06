import type { ReactNode } from "react";
import { Alert, Check, ErrorMark, Info } from "./icons";

export type Line = { text: string; id?: string };

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function LineText({ text, name }: { text: string; name?: string }) {
  const prefix = name ? `${name}: ` : "";
  if (!prefix || !text.startsWith(prefix)) return <>{text}</>;
  return (
    <>
      <span className="visually-hidden">{prefix}</span>
      {capitalise(text.slice(prefix.length))}
    </>
  );
}

export function ErrorBox({ lines, name, className = "" }: { lines: Line[]; name?: string; className?: string }) {
  if (lines.length === 0) return null;
  return (
    <div className={`message error ${className}`.trim()} role="alert">
      <ErrorMark style={{ color: "var(--bad)" }} />
      <div className="lines">
        {lines.map((line, i) => (
          <p key={`${line.id ?? i}-${line.text}`} id={line.id}>
            <LineText text={line.text} name={name} />
          </p>
        ))}
      </div>
    </div>
  );
}

export function WarningBox({ lines, name, className = "", role }: { lines: Line[]; name?: string; className?: string; role?: "alert" | "status" }) {
  if (lines.length === 0) return null;
  return (
    <div className={`message warning ${className}`.trim()} role={role}>
      <Alert style={{ color: "var(--ink-1)" }} />
      <div className="lines">
        {lines.map((line, i) => (
          <p key={`${line.id ?? i}-${line.text}`} id={line.id}>
            <LineText text={line.text} name={name} />
          </p>
        ))}
      </div>
    </div>
  );
}

export type Tone = "oil" | "simulation" | "neutral";

const TONE_COLOURS: Readonly<Record<Tone, string>> = { oil: "var(--data)", simulation: "var(--method)", neutral: "var(--ink-3)" };

export function Note({ children, tone = "neutral", icon, className = "" }: { children: ReactNode; tone?: Tone; icon?: ReactNode; className?: string }) {
  return (
    <p className={`message note ${className}`.trim()} data-tone={tone} style={{ ["--tone" as string]: TONE_COLOURS[tone] }}>
      {icon ?? <Info />}
      <span>{children}</span>
    </p>
  );
}

export type ToastTone = "good" | "info" | "warning" | "error";

export type ToastMessage = { text: string; tone: ToastTone };

export function Toast({ message }: { message: ToastMessage }) {
  return (
    <div className="toast" role="status" data-tone={message.tone}>
      {message.tone === "good" && <Check style={{ color: "var(--good)" }} />}
      {message.tone === "info" && <Info style={{ color: "var(--ink-3)" }} />}
      {message.tone === "warning" && <Alert style={{ color: "var(--ink-1)" }} />}
      {message.tone === "error" && <ErrorMark style={{ color: "var(--bad)" }} />}
      {message.text}
    </div>
  );
}
