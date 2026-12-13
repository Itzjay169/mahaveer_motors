"use client";

import { Carousel } from "@astryxdesign/core/Carousel";
import { useSnapPaging } from "@astryxdesign/core/SnapPaging";
import { CarItem } from "@/lib/types";
import { CarCard } from "./CarCard";

interface CarCarouselProps {
  cars: CarItem[];
  whatsappNumber?: string;
  label?: string;
}

export function CarCarousel({
  cars,
  whatsappNumber = "917751899701",
  label = "Available Cars",
}: CarCarouselProps) {
  const snapPaging = useSnapPaging();

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 px-1 sm:hidden">
        <span>Swipe left or right to compare cars</span>
        <span>{cars.length} vehicle{cars.length === 1 ? "" : "s"}</span>
      </div>
      <Carousel
        gap={3}
        padding={0.5}
        hasButtons
        hasEdgeFade={false}
        hasSnap={snapPaging}
        label={label}
        className="w-full"
      >
        {cars.map((car) => (
          <div
            key={car.id}
            className="w-[76vw] min-w-[245px] max-w-[305px] sm:w-[300px] lg:w-[330px] shrink-0 h-full"
          >
            <CarCard car={car} whatsappNumber={whatsappNumber} />
          </div>
        ))}
      </Carousel>
    </div>
  );
}
