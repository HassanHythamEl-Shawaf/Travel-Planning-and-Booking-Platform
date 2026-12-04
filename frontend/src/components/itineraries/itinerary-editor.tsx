"use client";

import { DaysEditor } from "@/components/itineraries/days-editor";
import { ItineraryEditorProvider, useItineraryEditor } from "@/components/itineraries/editor-context";
import { BudgetSummaryPanel } from "@/components/itineraries/itinerary-view";
import { TransportEditor } from "@/components/itineraries/transport-editor";
import type { Itinerary } from "@/lib/itineraries/types";

function LiveBudget() {
  const { itinerary } = useItineraryEditor();
  return <BudgetSummaryPanel budget={itinerary.budget} />;
}

function Transport() {
  const { itinerary } = useItineraryEditor();
  return <TransportEditor preferredCurrency={itinerary.budget.conversion?.currency} />;
}

/**
 * The client part of the editor: days with their activities, images and
 * budget entries, intercity transport, and the budget summary in the
 * user's preferred currency (ITN-05 to ITN-18). All parts share one state,
 * so a change anywhere updates every total at once.
 */
export function ItineraryEditor({ initial }: { initial: Itinerary }) {
  return (
    <ItineraryEditorProvider initial={initial}>
      <DaysEditor />
      <Transport />
      <LiveBudget />
    </ItineraryEditorProvider>
  );
}
