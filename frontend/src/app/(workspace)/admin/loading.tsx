import { LoadingState } from "@/components/ui/states";

/** Shown by Next.js while any admin page loads its data on the server. */
export default function AdminLoading() {
  return <LoadingState label="Loading administration data" />;
}
