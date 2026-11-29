/** Response shapes of the admin API (Swagger tag "Administration"). */
export interface Paginated<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type AccountRole = "user" | "moderator" | "admin";
export type AccountStatus = "active" | "suspended" | "deactivated";
export type ProviderType = "airline" | "hotel";

export interface AccountItem {
  id: string;
  name: string;
  email: string;
  role: AccountRole;
  status: AccountStatus;
  mustChangePassword: boolean;
  lockUntil: string | null;
  createdAt: string;
  assignment: { providerType: ProviderType; providerId: string } | null;
}

export interface AdminBookingItem {
  id: string;
  type: "flight" | "hotel";
  bookingReference: string | null;
  status: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  providerId: string | null;
  providerName: string | null;
  startDate: string | null;
  endDate: string | null;
  totalPrice: number | null;
  currency: string | null;
  createdAt: string;
}
