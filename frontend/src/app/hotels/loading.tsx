import { LoadingState } from "@/components/ui/states";

export default function HotelsLoading() {
  return (
    <main className="workspace-main">
      <LoadingState label="Loading hotel search" />
    </main>
  );
}
