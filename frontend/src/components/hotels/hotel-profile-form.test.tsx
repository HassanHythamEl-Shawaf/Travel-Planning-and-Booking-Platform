import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { HotelProfile } from "@/lib/hotels/details";
import { HotelProfileForm } from "./hotel-profile-form";

vi.mock("@/lib/api/client", () => ({ apiRequest: vi.fn() }));

const storedPhoto = "/api/uploads/hotel-one.jpg";
const hotel: HotelProfile = {
  _id: "65f1c2e9b1e8a0012a4b7c10",
  name: "Nile View",
  description: "Hotel on the river.",
  address: "1 River Road",
  city: "Luxor",
  country: "Egypt",
  starClass: 4,
  amenities: ["Pool"],
  photos: [storedPhoto],
};

function imageFile(bytes: number[], { name = "hotel.png", size = 8 }: { name?: string; size?: number } = {}) {
  const signature = new Uint8Array(bytes);
  const file = new File([signature], name, { type: "image/png" });
  Object.defineProperty(file, "size", { value: size });
  vi.spyOn(file, "slice").mockReturnValue(Object.assign(new Blob(), {
    arrayBuffer: async () => signature.buffer,
  }));
  return file;
}

describe("HotelProfileForm", () => {
  beforeEach(() => {
    vi.mocked(apiRequest).mockReset();
  });

  it("validates required fields and hands the created profile to the admin workflow exactly once", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    vi.mocked(apiRequest).mockResolvedValueOnce(hotel);
    render(<HotelProfileForm onSaved={onSaved} />);

    await user.click(screen.getByRole("button", { name: "Create hotel" }));
    expect(screen.getByLabelText("Hotel name")).toHaveAccessibleDescription("Enter the hotel name.");
    expect(screen.getByLabelText("Hotel name")).toHaveFocus();
    expect(apiRequest).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Hotel name"), " Nile View ");
    await user.type(screen.getByLabelText("Hotel description"), hotel.description);
    await user.type(screen.getByLabelText("Street address"), hotel.address);
    await user.type(screen.getByLabelText("City"), hotel.city);
    await user.type(screen.getByLabelText("Country"), hotel.country);
    await user.type(screen.getByLabelText("Amenities"), "Pool{Enter}  Wi-Fi  ");
    await user.click(screen.getByRole("button", { name: "Create hotel" }));

    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/hotels", {
      method: "POST",
      body: JSON.stringify({
        name: hotel.name, description: hotel.description, address: hotel.address, city: hotel.city, country: hotel.country,
        amenities: ["Pool", "Wi-Fi"],
      }),
    });
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(hotel);
    expect(screen.getByRole("status")).toHaveTextContent("Created Nile View.");
    expect(screen.queryByRole("button", { name: "Create hotel" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add image" })).not.toBeInTheDocument();
  });

  it("patches only supported profile fields and lets moderators clear the amenity list", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    vi.mocked(apiRequest).mockResolvedValueOnce({ ...hotel, name: "West Bank Hotel", amenities: [] });
    render(<HotelProfileForm hotel={hotel} onSaved={onSaved} />);

    await user.clear(screen.getByLabelText("Hotel name"));
    await user.type(screen.getByLabelText("Hotel name"), "West Bank Hotel");
    await user.clear(screen.getByLabelText("Amenities"));
    await user.click(screen.getByRole("button", { name: "Save hotel profile" }));

    expect(apiRequest).toHaveBeenCalledExactlyOnceWith(`/hotels/${hotel._id}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: "West Bank Hotel", description: hotel.description, address: hotel.address, city: hotel.city, country: hotel.country,
        amenities: [], starClass: 4,
      }),
    });
    expect(screen.getByRole("status")).toHaveTextContent("Hotel profile saved.");
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: "West Bank Hotel" }));
  });

  it("surfaces backend field rejection and lets an edit be retried", async () => {
    const user = userEvent.setup();
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError("starClass must not be greater than 5", 400))
      .mockResolvedValueOnce(hotel);
    render(<HotelProfileForm hotel={hotel} />);
    await user.click(screen.getByRole("button", { name: "Save hotel profile" }));
    expect(screen.getByLabelText("Star classification")).toHaveAccessibleDescription("starClass must not be greater than 5");
    await user.click(screen.getByRole("button", { name: "Save hotel profile" }));
    expect(screen.getByRole("status")).toHaveTextContent("Hotel profile saved.");
  });

  it("uses multipart file uploads and removes a photo only after confirmation", async () => {
    const user = userEvent.setup();
    const file = imageFile([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const second = "/api/uploads/hotel-two.png";
    vi.mocked(apiRequest)
      .mockResolvedValueOnce({ photos: [storedPhoto, second] })
      .mockResolvedValueOnce({ photos: [second] });
    render(<HotelProfileForm hotel={hotel} />);

    await user.upload(screen.getByLabelText("Choose a JPG or PNG image"), file);
    expect(await screen.findByText("Hotel photo uploaded.")).toBeInTheDocument();
    const [path, init] = vi.mocked(apiRequest).mock.calls[0];
    expect(path).toBe(`/hotels/${hotel._id}/photos`);
    expect(init?.method).toBe("POST");
    expect((init?.body as FormData).get("file")).toBe(file);

    await user.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep image" }));
    expect(apiRequest).toHaveBeenCalledTimes(1);
    await user.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    await user.click(screen.getByRole("button", { name: "Remove image" }));
    expect(await screen.findByText("Hotel photo removed.")).toBeInTheDocument();
    expect(apiRequest).toHaveBeenLastCalledWith(`/hotels/${hotel._id}/photos/hotel-one.jpg`, { method: "DELETE" });
    expect(screen.getAllByRole("img")).toHaveLength(1);
  });

  it("rejects invalid content and oversize files before hitting the API", async () => {
    const user = userEvent.setup();
    render(<HotelProfileForm hotel={hotel} />);
    const picker = screen.getByLabelText("Choose a JPG or PNG image");
    await user.upload(picker, imageFile([0x00]));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a JPG or PNG image.");
    await user.upload(picker, imageFile([0xff, 0xd8, 0xff], { size: 5 * 1024 * 1024 + 1 }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Images must be 5 MB or smaller.");
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it("counts existing external photos toward the limit and leaves their removal controls unavailable", () => {
    const photos = [storedPhoto, "/api/uploads/two.jpg", "/api/uploads/three.jpg", "/api/uploads/four.jpg", "https://example.test/old.jpg"];
    render(<HotelProfileForm hotel={{ ...hotel, photos }} />);
    expect(screen.getByRole("button", { name: "Add image" })).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(4);
    expect(screen.getByRole("img", { name: "Existing photo of Nile View" })).toBeInTheDocument();
  });
});
