"use client";

import { useState, FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, CheckCircle, AlertCircle } from "lucide-react";

export function ProRequestForm({ onSubmitted }: { onSubmitted?: () => void } = {}) {
  const [step, setStep] = useState<"form" | "success" | "error">("form");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    companyName: "",
    companyWebsite: "",
    role: "",
    teamSize: "Solo",
    useCase: "",
  });

  const teamSizes = ["Solo", "2-10", "11-50", "50+"] as const;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);

    try {
      const res = await fetch("/api/plan-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Could not submit request. Please try again.");
        setStep("error");
        return;
      }

      setStep("success");
      onSubmitted?.();
    } catch {
      setError("Network error. Please check your connection and try again.");
      setStep("error");
    } finally {
      setPending(false);
    }
  }

  function handleChange(field: string, value: string) {
    setFormData((prev) => ({ ...prev, [field]: value }));
  }

  if (step === "success") {
    return (
      <div className="space-y-4 text-center py-8">
        <CheckCircle className="size-12 text-green-500 mx-auto" />
        <h3 className="text-lg font-semibold">Request submitted</h3>
        <p className="text-muted-foreground">
          Your Pro access request has been sent for review. We&apos;ll notify you at your registered email
          once it&apos;s approved (usually within 24 hours).
        </p>
        <Button variant="outline" onClick={() => setStep("form")}>
          Submit another request
        </Button>
      </div>
    );
  }

  if (step === "error") {
    return (
      <div className="space-y-4 text-center py-8">
        <AlertCircle className="size-12 text-destructive mx-auto" />
        <h3 className="text-lg font-semibold">Something went wrong</h3>
        <p className="text-muted-foreground">{error}</p>
        <Button variant="outline" onClick={() => setStep("form")}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="companyName" className="text-sm font-medium">
          Company / Project name <span className="text-destructive">*</span>
        </label>
        <Input
          id="companyName"
          value={formData.companyName}
          onChange={(e) => handleChange("companyName", e.target.value)}
          placeholder="Acme Inc."
          required
          maxLength={120}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="companyWebsite" className="text-sm font-medium">
          Company website
        </label>
        <Input
          id="companyWebsite"
          type="url"
          value={formData.companyWebsite}
          onChange={(e) => handleChange("companyWebsite", e.target.value)}
          placeholder="https://acme.com"
          maxLength={300}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="role" className="text-sm font-medium">
          Your role <span className="text-destructive">*</span>
        </label>
        <Input
          id="role"
          value={formData.role}
          onChange={(e) => handleChange("role", e.target.value)}
          placeholder="Founder, Sales Lead, Growth Manager..."
          required
          maxLength={80}
        />
      </div>

      <div className="space-y-2">
        <label htmlFor="teamSize" className="text-sm font-medium">
          Team size <span className="text-destructive">*</span>
        </label>
        <Select value={formData.teamSize} onValueChange={(v: string | null) => handleChange("teamSize", v ?? "")}>
          <SelectTrigger id="teamSize">
            <SelectValue placeholder="Select team size" />
          </SelectTrigger>
          <SelectContent>
            {teamSizes.map((size) => (
              <SelectItem key={size} value={size}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <label htmlFor="useCase" className="text-sm font-medium">
          How will you use Velosig? <span className="text-destructive">*</span>
        </label>
        <Textarea
          id="useCase"
          value={formData.useCase}
          onChange={(e) => handleChange("useCase", e.target.value)}
          placeholder="Describe your use case, target audience, and what you're looking to achieve with Velosig (min 10 characters)..."
          required
          minLength={10}
          maxLength={1500}
          rows={4}
        />
        <p className="text-xs text-muted-foreground">
          {formData.useCase.length}/1500 characters
        </p>
      </div>

      <Button type="submit" disabled={pending} className="w-full" size="lg">
        {pending ? (
          <>
            <Loader2 className="size-4 mr-2 animate-spin" />
            Submitting…
          </>
        ) : (
          "Request Pro Access"
        )}
      </Button>

      <p className="text-xs text-muted-foreground text-center">
        By submitting, you agree to be contacted about your request. We don&apos;t share your data.
      </p>
    </form>
  );
}