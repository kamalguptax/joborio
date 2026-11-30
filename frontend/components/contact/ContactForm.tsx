"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, ChevronDown, FileText, Paperclip, X } from "lucide-react";
import FieldError from "@/components/auth/FieldError";
import { focusFirstInvalid, useFieldErrors } from "@/components/auth/useFieldErrors";
import { ApiClientError } from "@/lib/api/client";
import { submitContact } from "@/lib/api/public";
import {
  ATTACHMENT_ACCEPT,
  CONTACT_ROLES,
  CONTACT_SUBJECTS,
  MESSAGE_MAX,
  MESSAGE_MIN,
  attachmentProblem,
  formatFileSize,
  messageProblem,
  phoneProblem,
} from "@/lib/contact";
import { apiFieldErrors, emailProblem, nameProblem } from "@/lib/validation";

type Field = "name" | "email" | "phone" | "role" | "subject" | "message" | "attachment";

/** API field name -> form field name (for server-side validation errors). */
const API_FIELD_MAP: Record<string, Field> = {
  name: "name",
  email: "email",
  phone: "phone",
  user_type: "role",
  subject: "subject",
  message: "message",
  attachment: "attachment",
};

const inputBase =
  "w-full rounded-2xl border bg-white px-4 py-3 text-[15px] placeholder:text-slate-400 transition focus:outline-none focus:ring-4";
const inputOk = "border-slate-200 focus:border-violet-400 focus:ring-violet-100";
const inputBad = "border-red-300 focus:border-red-400 focus:ring-red-100";

/** `empty` greys the text of a select that still shows its placeholder. */
function inputClass(invalid: boolean, empty = false) {
  return `${inputBase} ${invalid ? inputBad : inputOk} ${empty ? "text-slate-400" : "text-[#0A2150]"}`;
}

function Label({ htmlFor, children, optional }: { htmlFor: string; children: ReactNode; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="text-sm font-semibold text-[#0A2150]">
      {children}
      {optional ? <span className="font-normal text-slate-400"> (optional)</span> : null}
    </label>
  );
}

export default function ContactForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { errors, setErrors, clear, setOne } = useFieldErrors<Field>();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [website, setWebsite] = useState(""); // honeypot
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  function validate(): Partial<Record<Field, string>> {
    const found: Partial<Record<Field, string>> = {};
    const nameErr = nameProblem(name);
    if (nameErr) found.name = nameErr;
    const emailErr = emailProblem(email);
    if (emailErr) found.email = emailErr;
    const phoneErr = phoneProblem(phone);
    if (phoneErr) found.phone = phoneErr;
    if (!role) found.role = "Choose who you are.";
    if (!subject) found.subject = "Choose a subject.";
    const messageErr = messageProblem(message);
    if (messageErr) found.message = messageErr;
    if (file) {
      const fileErr = attachmentProblem(file);
      if (fileErr) found.attachment = fileErr;
    }
    return found;
  }

  function pickFile(next: File | null) {
    if (!next) return;
    const problem = attachmentProblem(next);
    if (problem) {
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setOne("attachment", problem);
      return;
    }
    setFile(next);
    clear("attachment");
  }

  function removeFile() {
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
    clear("attachment");
  }

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    pickFile(e.target.files?.[0] ?? null);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    pickFile(e.dataTransfer.files?.[0] ?? null);
  }

  function resetForm() {
    setName("");
    setEmail("");
    setPhone("");
    setRole("");
    setSubject("");
    setMessage("");
    setFile(null);
    setErrors({});
    setFormError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFormError(null);

    const found = validate();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusFirstInvalid(formRef.current);
      return;
    }

    setBusy(true);
    try {
      await submitContact({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        role,
        subject,
        message: message.trim(),
        attachment: file,
        page_url: window.location.href,
        website,
      });
      setSentTo(email.trim());
      resetForm();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const fromApi = apiFieldErrors<Field>(err, API_FIELD_MAP);
        if (Object.keys(fromApi).length > 0) {
          setErrors(fromApi);
          focusFirstInvalid(formRef.current);
          return;
        }
      }
      setFormError(err instanceof Error ? err.message : "Could not send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <div
        role="status"
        className="rounded-3xl border border-emerald-100 bg-white p-8 text-center shadow-[0_18px_40px_-30px_rgba(10,33,80,0.25)] sm:p-12"
      >
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 size={28} aria-hidden="true" />
        </span>
        <h2 className="mt-5 text-xl font-bold text-[#0A2150]">Message sent</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
          Thanks for reaching out. Our team will reply to <span className="font-semibold text-slate-700">{sentTo}</span>.
        </p>
        <button
          type="button"
          onClick={() => setSentTo(null)}
          className="mt-6 rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:text-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
        >
          Send another message
        </button>
      </div>
    );
  }

  const messageLength = message.length;

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      noValidate
      className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(10,33,80,0.04),0_18px_40px_-30px_rgba(10,33,80,0.25)] sm:p-8"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="ct-name">Full name</Label>
          <input
            id="ct-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clear("name");
            }}
            maxLength={120}
            autoComplete="name"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? "ct-name-err" : undefined}
            className={`${inputClass(!!errors.name)} mt-2`}
          />
          <FieldError id="ct-name-err" message={errors.name} />
        </div>

        <div>
          <Label htmlFor="ct-email">Email address</Label>
          <input
            id="ct-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clear("email");
            }}
            maxLength={190}
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "ct-email-err" : undefined}
            className={`${inputClass(!!errors.email)} mt-2`}
          />
          <FieldError id="ct-email-err" message={errors.email} />
        </div>
      </div>

      <div>
        <Label htmlFor="ct-phone" optional>
          Phone number
        </Label>
        <input
          id="ct-phone"
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            clear("phone");
          }}
          maxLength={24}
          autoComplete="tel"
          placeholder="+91 98765 43210"
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={errors.phone ? "ct-phone-err" : "ct-phone-hint"}
          className={`${inputClass(!!errors.phone)} mt-2`}
        />
        {errors.phone ? (
          <FieldError id="ct-phone-err" message={errors.phone} />
        ) : (
          <p id="ct-phone-hint" className="mt-1 text-xs text-slate-400">
            Include the country code.
          </p>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor="ct-role">I am a</Label>
          <div className="relative mt-2">
            <select
              id="ct-role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                clear("role");
              }}
              aria-invalid={errors.role ? true : undefined}
              aria-describedby={errors.role ? "ct-role-err" : undefined}
              className={`${inputClass(!!errors.role, !role)} appearance-none pr-11`}
            >
              <option value="" disabled>
                Select one
              </option>
              {CONTACT_ROLES.map((r) => (
                <option key={r} value={r} className="text-[#0A2150]">
                  {r}
                </option>
              ))}
            </select>
            <ChevronDown
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />
          </div>
          <FieldError id="ct-role-err" message={errors.role} />
        </div>

        <div>
          <Label htmlFor="ct-subject">Subject</Label>
          <div className="relative mt-2">
            <select
              id="ct-subject"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                clear("subject");
              }}
              aria-invalid={errors.subject ? true : undefined}
              aria-describedby={errors.subject ? "ct-subject-err" : undefined}
              className={`${inputClass(!!errors.subject, !subject)} appearance-none pr-11`}
            >
              <option value="" disabled>
                Select a subject
              </option>
              {CONTACT_SUBJECTS.map((s) => (
                <option key={s} value={s} className="text-[#0A2150]">
                  {s}
                </option>
              ))}
            </select>
            <ChevronDown
              size={18}
              aria-hidden="true"
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />
          </div>
          <FieldError id="ct-subject-err" message={errors.subject} />
        </div>
      </div>

      <div>
        <Label htmlFor="ct-message">Message</Label>
        <textarea
          id="ct-message"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            clear("message");
          }}
          rows={6}
          maxLength={MESSAGE_MAX}
          placeholder="How can we help? Include any details that will save us a follow-up question."
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? "ct-message-err" : "ct-message-hint"}
          className={`${inputClass(!!errors.message)} mt-2 resize-y`}
        />
        <div className="mt-1 flex items-start justify-between gap-4">
          <div className="min-w-0">
            {errors.message ? (
              <FieldError id="ct-message-err" message={errors.message} />
            ) : (
              <p id="ct-message-hint" className="text-xs text-slate-400">
                Minimum {MESSAGE_MIN} characters.
              </p>
            )}
          </div>
          <p className="shrink-0 text-xs text-slate-400" aria-hidden="true">
            {messageLength}/{MESSAGE_MAX}
          </p>
        </div>
      </div>

      <div>
        <span id="ct-file-label" className="text-sm font-semibold text-[#0A2150]">
          Attachment <span className="font-normal text-slate-400">(optional)</span>
        </span>
        <input
          ref={fileRef}
          id="ct-file"
          type="file"
          accept={ATTACHMENT_ACCEPT}
          onChange={onFileChange}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
        />
        {file ? (
          <div className="mt-2 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <FileText size={20} className="shrink-0 text-violet-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#0A2150]">{file.name}</p>
              <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
            </div>
            <button
              type="button"
              onClick={removeFile}
              aria-label={`Remove ${file.name}`}
              className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={`mt-2 rounded-2xl border border-dashed px-4 py-5 text-center transition ${
              errors.attachment
                ? "border-red-300 bg-red-50/40"
                : dragging
                  ? "border-violet-400 bg-violet-50"
                  : "border-slate-300 bg-slate-50/60"
            }`}
          >
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-labelledby="ct-file-label"
              aria-invalid={errors.attachment ? true : undefined}
              aria-describedby={errors.attachment ? "ct-file-err" : "ct-file-hint"}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-violet-200 hover:text-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
            >
              <Paperclip size={16} aria-hidden="true" />
              Choose file
            </button>
            <p id="ct-file-hint" className="mt-2 text-xs text-slate-500">
              or drop it here. Screenshot or document, up to 5 MB.
            </p>
          </div>
        )}
        <FieldError id="ct-file-err" message={errors.attachment} />
      </div>

      {/* Honeypot: hidden from people, bots tend to fill it. */}
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="ct-website">Website</label>
        <input
          id="ct-website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {formError ? (
        <p role="alert" className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {formError}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-full bg-violet-600 px-6 py-3.5 text-[15px] font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
      >
        {busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
