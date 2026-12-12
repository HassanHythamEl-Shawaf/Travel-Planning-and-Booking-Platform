"use client";

import Link from "next/link";
import { useState } from "react";

import type { HotelProfile } from "@/lib/hotels/details";
import { MODERATOR_RESERVATIONS_PATH } from "@/lib/hotel-bookings/moderator";
import { HotelPolicyForm } from "./hotel-policy-form";
import { HotelProfileForm } from "./hotel-profile-form";
import { HotelRoomManagement } from "./hotel-room-management";

export function HotelModeratorWorkspace({ hotel, today }: { hotel: HotelProfile; today: string }) {
  const [name, setName] = useState(hotel.name);

  return (
    <div className="form-stack">
      <header className="page-heading">
        <div className="min-w-0">
          <h1 className="break-words">{name}</h1>
          <p>Hotel dashboard · Active</p>
        </div>
      </header>
      <nav className="pagination flex-wrap" aria-label="Hotel tools">
        <a href="#profile">Profile</a>
        <a href="#policies">Policies</a>
        <a href="#rooms">Rooms and availability</a>
        <Link href={MODERATOR_RESERVATIONS_PATH}>Reservations</Link>
      </nav>
      <div id="profile"><HotelProfileForm hotel={hotel} onSaved={(saved) => setName(saved.name)} /></div>
      <div id="policies"><HotelPolicyForm hotel={hotel} /></div>
      <div id="rooms" data-slot="hotel-room-management" data-hotel-id={hotel._id}>
        <HotelRoomManagement hotelId={hotel._id} today={today} />
      </div>
    </div>
  );
}
