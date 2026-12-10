"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function ContactForm() {
  const [sent, setSent] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("");

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !topic.trim()) return;
    setSent(true);
  }

  if (sent) {
    return (
      <div className="space-y-3 py-8 text-center">
        <CheckCircle2 className="mx-auto size-10 text-primary" />
        <h3 className="text-base font-semibold">Message received</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Thanks, {name}. You can also email us directly at{" "}
          <a href="mailto:kumarsravesh39@gmail.com" className="text-primary underline underline-offset-4">
            kumarsravesh39@gmail.com
          </a>{" "}
          for urgent Pro or Enterprise inquiries.
        </p>
        <Button variant="outline" size="sm" className="rounded-full" onClick={() => setSent(false)}>
          Send another note
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="contact-name" className="text-xs font-medium">
          Your name
        </label>
        <Input
          id="contact-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Jane Doe"
          required
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="contact-email" className="text-xs font-medium">
          Work email
        </label>
        <Input
          id="contact-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="jane@company.com"
          required
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="contact-message" className="text-xs font-medium">
          How can we help?
        </label>
        <Textarea
          id="contact-message"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Tell us about your team, Pro access needs, or support question..."
          rows={4}
          required
        />
      </div>
      <Button type="submit" className="w-full rounded-full">
        <Send className="mr-1.5 size-3.5" />
        Send message
      </Button>
    </form>
  );
}
