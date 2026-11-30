export interface ModeratorFields {
  name: string;
  email: string;
  temporaryPassword: string;
}

export type ModeratorErrors = Partial<Record<keyof ModeratorFields | "provider", string>>;

/** Mirrors CreateModeratorDto (ACC-13); the backend stays the authority. */
export function validateModerator(fields: ModeratorFields, providerId: string): ModeratorErrors {
  const errors: ModeratorErrors = {};
  const name = fields.name.trim();
  if (name.length < 2 || name.length > 100) errors.name = "Enter a name of 2 to 100 characters.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = "Enter a valid email address.";
  if (!fields.temporaryPassword) errors.temporaryPassword = "Enter a temporary password.";
  else if (fields.temporaryPassword.length > 128) errors.temporaryPassword = "Use at most 128 characters.";
  if (!providerId) errors.provider = "Choose or create the provider first.";
  return errors;
}

/** Puts a backend message under the field it is about; otherwise it stays general. */
export function moderatorErrorField(message: string): keyof ModeratorErrors | undefined {
  const text = message.toLowerCase();
  if (text.includes("email")) return "email";
  if (text.includes("password")) return "temporaryPassword";
  if (text.includes("name") && !text.includes("airline") && !text.includes("hotel")) return "name";
  if (text.includes("airline") || text.includes("hotel") || text.includes("provider")) return "provider";
  return undefined;
}
