"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";

import { AirlineProfileForm } from "@/components/airlines/airline-profile-form";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast-provider";
import { apiRequest, isApiError } from "@/lib/api/client";
import { moderatorErrorField, validateModerator } from "@/lib/admin/moderator-form";
import type { ModeratorErrors } from "@/lib/admin/moderator-form";
import type { ProviderItem, ProviderType } from "@/lib/admin/types";

/**
 * Two steps (ACC-13): pick or create the provider, then create its moderator.
 * The chosen provider is kept in state, so if creating the moderator fails the
 * admin retries without creating a second airline.
 */
export function CreateModeratorForm({ providers }: { providers: ProviderItem[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [type, setType] = useState<ProviderType>("airline");
  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [created, setCreated] = useState<ProviderItem[]>([]);
  const [providerId, setProviderId] = useState("");
  const [errors, setErrors] = useState<ModeratorErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  // The airline form refreshes the page after creating, so a new airline can arrive in both lists.
  const options = [...created, ...providers.filter((p) => !created.some((c) => c.id === p.id))].filter(
    (p) => p.type === type && p.isActive,
  );
  const chosen = options.find((p) => p.id === providerId);

  function chooseType(next: ProviderType) {
    setType(next);
    setProviderId("");
    setMode("existing");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? ""),
      temporaryPassword: String(data.get("temporaryPassword") ?? ""),
    };
    const found = validateModerator(fields, providerId);
    setErrors(found);
    setFormError("");
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    try {
      await apiRequest("/admin/moderators", {
        method: "POST",
        body: JSON.stringify({
          name: fields.name.trim(),
          email: fields.email.trim(),
          temporaryPassword: fields.temporaryPassword,
          providerType: type,
          providerId,
        }),
      });
      showToast(`Moderator created for ${chosen?.name ?? "the provider"}. Share the temporary password privately.`);
      router.push("/admin/accounts?role=moderator");
    } catch (caught) {
      const message = isApiError(caught) ? caught.message : "Something went wrong. Please try again.";
      const field = moderatorErrorField(message);
      if (field) setErrors({ [field]: message });
      else setFormError(message);
      setBusy(false);
    }
  }

  return (
    <div className="form-grid">
      <section className="panel form-stack" aria-labelledby="step-provider">
        <h2 id="step-provider">1. Provider</h2>
        <div className="field-actions" role="group" aria-label="Provider type">
          {(["airline", "hotel"] as const).map((option) => (
            <Button
              key={option}
              size="small"
              variant={type === option ? "primary" : "secondary"}
              aria-pressed={type === option}
              onClick={() => chooseType(option)}
            >
              {option === "airline" ? "Airline" : "Hotel"}
            </Button>
          ))}
        </div>

        <SelectField
          label={type === "airline" ? "Airline" : "Hotel"}
          name="providerId"
          value={providerId}
          error={errors.provider}
          onChange={(event) => {
            setProviderId(event.target.value);
            setErrors((current) => ({ ...current, provider: undefined }));
          }}
        >
          <option value="">{options.length ? "Choose an active provider" : "No active providers yet"}</option>
          {options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>

        {type === "airline" ? (
          mode === "existing" ? (
            <Button variant="ghost" size="small" onClick={() => setMode("new")}>
              + Create a new airline
            </Button>
          ) : (
            <AirlineProfileForm
              onSaved={(airline) => {
                const item: ProviderItem = { id: airline.id, type: "airline", name: airline.name, isActive: true };
                setCreated((current) => [item, ...current.filter((p) => p.id !== item.id)]);
                setProviderId(item.id);
                setErrors((current) => ({ ...current, provider: undefined }));
              }}
            />
          )
        ) : (
          <p className="field-hint">
            New hotels are added with the hotel profile form from the hotel workspace. Pick an
            existing hotel here.
          </p>
        )}
      </section>

      <section className="panel form-stack" aria-labelledby="step-moderator">
        <h2 id="step-moderator">2. Moderator account</h2>
        <form className="form-stack" onSubmit={submit} noValidate>
          <TextField label="Full name" name="name" autoComplete="off" error={errors.name} maxLength={100} />
          <TextField label="Email" name="email" type="email" autoComplete="off" error={errors.email} />
          <TextField
            label="Temporary password"
            name="temporaryPassword"
            type="password"
            autoComplete="new-password"
            maxLength={128}
            error={errors.temporaryPassword}
            hint="They must change it at first login. Share it privately."
          />
          <p className="field-hint">
            {chosen ? `Linked to ${chosen.name} (${type}).` : "Choose the provider in step 1."}
          </p>
          {formError ? (
            <p className="field-error" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="field-actions">
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create moderator"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
