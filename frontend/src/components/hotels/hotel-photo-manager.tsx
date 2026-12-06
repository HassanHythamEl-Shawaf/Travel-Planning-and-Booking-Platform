"use client";

import Image from "next/image";
import { useRef, useState } from "react";

import { ImageUploader } from "@/components/ui/image-uploader";
import { apiRequest } from "@/lib/api/client";
import { hotelManagedPhotoFileName, hotelPhotoSrc, type HotelProfile } from "@/lib/hotels/details";
import { MAX_HOTEL_PHOTOS } from "@/lib/hotels/moderator";

export function HotelPhotoManager({ hotel }: { hotel: HotelProfile }) {
  const [photos, setPhotos] = useState(hotel.photos ?? []);
  const [message, setMessage] = useState("");
  const photoRequestInFlight = useRef(false);
  const path = `/hotels/${encodeURIComponent(hotel._id)}/photos`;
  const stored = photos.flatMap((photo) => {
    const id = hotelManagedPhotoFileName(photo);
    const url = hotelPhotoSrc(photo);
    return id && url ? [{ id, url, name: `${hotel.name} photo` }] : [];
  });
  const otherPhotos = photos.filter((photo) => !hotelManagedPhotoFileName(photo));

  async function changePhotos(requestPath: string, init: RequestInit, success: string) {
    if (photoRequestInFlight.current) throw new Error("Wait for the current photo change to finish.");
    photoRequestInFlight.current = true;
    setMessage("");
    try {
      const response = await apiRequest<{ photos: string[] }>(requestPath, init);
      setPhotos(response.photos);
      setMessage(success);
    } finally {
      photoRequestInFlight.current = false;
    }
  }

  return (
    <div className="form-stack">
      <ImageUploader
        images={stored}
        maxImages={Math.max(0, MAX_HOTEL_PHOTOS - otherPhotos.length)}
        onUpload={(file) => {
          const body = new FormData();
          body.set("file", file);
          return changePhotos(path, { method: "POST", body }, "Hotel photo uploaded.");
        }}
        onRemove={(image) => changePhotos(`${path}/${encodeURIComponent(image.id)}`, { method: "DELETE" }, "Hotel photo removed.")}
      />
      {otherPhotos.length > 0 && (
        <div className="form-stack">
          <p className="field-hint">
            {otherPhotos.length} existing {otherPhotos.length === 1 ? "photo counts" : "photos count"} toward the five-photo limit.
            The uploader can remove photos it manages.
          </p>
          <ul className="image-grid">
            {otherPhotos.map((photo, index) => {
              const src = hotelPhotoSrc(photo);
              return src && (
                <li key={`${index}:${photo}`} className="image-card">
                  <Image src={src} width={400} height={300} alt={`Existing photo of ${hotel.name}`} unoptimized referrerPolicy="no-referrer" />
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {message && <p className="form-success" role="status">{message}</p>}
    </div>
  );
}
