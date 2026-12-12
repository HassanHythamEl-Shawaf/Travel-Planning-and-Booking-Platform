import { ApiError } from "@/lib/api/errors";
import { hotelCancellationNotes, type HotelProfile } from "./details";

export const MAX_HOTEL_PHOTOS = 5;
export type HotelEditorErrors<Field extends string> = Partial<Record<Field, string>>;

const requiredProfileLabels = {
  name: "hotel name",
  description: "description",
  address: "address",
  city: "city",
  country: "country",
} as const;

type HotelProfileTextField = keyof typeof requiredProfileLabels;
export type HotelProfileField = HotelProfileTextField | "starClass" | "amenities";
export type HotelPolicyField =
  | "checkInTime"
  | "checkOutTime"
  | "freeCancellationHours"
  | "refundPercentageAfterDeadline"
  | "cancellationTiers"
  | "policyDescription"
  | "houseRules";

const profileTextFields = Object.keys(requiredProfileLabels) as HotelProfileTextField[];
const hotelTimePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function text(form: FormData, field: string) {
  return String(form.get(field) ?? "").trim();
}

function lines(form: FormData, field: string) {
  return text(form, field).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function number(form: FormData, field: string) {
  const value = text(form, field);
  return value ? Number(value) : Number.NaN;
}

export function readHotelProfileForm(form: FormData) {
  const errors: HotelEditorErrors<HotelProfileField> = {};
  const value = {
    name: text(form, "name"),
    description: text(form, "description"),
    address: text(form, "address"),
    city: text(form, "city"),
    country: text(form, "country"),
    amenities: lines(form, "amenities"),
    starClass: text(form, "starClass") ? number(form, "starClass") : undefined,
  };

  for (const field of profileTextFields) {
    if (!value[field]) errors[field] = `Enter the ${requiredProfileLabels[field]}.`;
  }
  if (value.starClass !== undefined && (!Number.isFinite(value.starClass) || value.starClass < 1 || value.starClass > 5)) {
    errors.starClass = "Enter a star class from 1 to 5.";
  }
  return { value, errors };
}

export function hotelPolicyDefaults(hotel: HotelProfile) {
  return {
    checkInTime: hotel.checkInTime ?? "14:00",
    checkOutTime: hotel.checkOutTime ?? "12:00",
    freeCancellationHours: hotel.cancellationPolicy?.freeCancellationHours ?? 24,
    refundPercentageAfterDeadline: hotel.cancellationPolicy?.refundPercentageAfterDeadline ?? 0,
    cancellationTiers: hotel.cancellationPolicy?.cancellationTiers
      ?.map((tier) => `${tier.daysBeforeCheckIn}:${tier.refundPercentage}`)
      .join("\n") ?? "",
    policyDescription: hotelCancellationNotes(hotel.cancellationPolicy),
    houseRules: hotel.houseRules?.join("\n") ?? "",
  };
}

export function readHotelPolicyForm(form: FormData) {
  const checkInTime = text(form, "checkInTime");
  const checkOutTime = text(form, "checkOutTime");
  const freeCancellationHours = number(form, "freeCancellationHours");
  const refundPercentageAfterDeadline = number(form, "refundPercentageAfterDeadline");
  const tierLines = lines(form, "cancellationTiers");
  const errors: HotelEditorErrors<HotelPolicyField> = {};

  if (!hotelTimePattern.test(checkInTime)) errors.checkInTime = "Enter a valid check-in time.";
  if (!hotelTimePattern.test(checkOutTime)) errors.checkOutTime = "Enter a valid check-out time.";
  if (!Number.isFinite(freeCancellationHours) || freeCancellationHours < 0) {
    errors.freeCancellationHours = "Enter a number of hours of 0 or more.";
  }
  if (!Number.isFinite(refundPercentageAfterDeadline) || refundPercentageAfterDeadline < 0 || refundPercentageAfterDeadline > 100) {
    errors.refundPercentageAfterDeadline = "Enter a refund percentage from 0 to 100.";
  }
  const cancellationTiers = tierLines.flatMap((line) => {
    const match = /^(\d+)\s*:\s*(\d+(?:\.\d+)?)$/.exec(line);
    if (!match) {
      errors.cancellationTiers = "Enter one tier per line as days:percentage.";
      return [];
    }
    const daysBeforeCheckIn = Number(match[1]);
    const percentage = Number(match[2]);
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      errors.cancellationTiers = "Each refund percentage must be from 0 to 100.";
      return [];
    }
    return [{ daysBeforeCheckIn, refundPercentage: percentage }];
  });
  if (
    new Set(cancellationTiers.map((tier) => tier.daysBeforeCheckIn)).size !==
    cancellationTiers.length
  ) {
    errors.cancellationTiers = "Each days-before-check-in value must be unique.";
  }
  const policyDescription = hotelCancellationNotes({
    description: text(form, "policyDescription"),
    freeCancellationHours,
    refundPercentageAfterDeadline,
  });
  return {
    value: {
      checkInTime,
      checkOutTime,
      cancellationPolicy: {
        freeCancellationHours,
        refundPercentageAfterDeadline,
        ...(cancellationTiers.length ? { cancellationTiers } : {}),
        description: policyDescription,
      },
      houseRules: lines(form, "houseRules"),
    },
    errors,
  };
}

export function hotelValidationField(reason: unknown, form: FormData) {
  if (!(reason instanceof ApiError) || (reason.status !== 400 && reason.status !== 422)) return undefined;
  const path = reason.message.match(/^([\w.]+)\s/)?.[1];
  const field = path === "cancellationPolicy.description" ? "policyDescription" : path?.split(".").at(-1);
  return field && form.has(field) ? field : undefined;
}
