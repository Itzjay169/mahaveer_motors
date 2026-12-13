"use client";

import { Carousel } from "@astryxdesign/core/Carousel";
import { useSnapPaging } from "@astryxdesign/core/SnapPaging";

interface GalleryItemDto {
  id: number;
  title: string;
  category: string;
  image_url: string;
  caption: string;
}

export function GalleryCarousel({ items }: { items: GalleryItemDto[] }) {
  const snapPaging = useSnapPaging();

  return (
    <Carousel
      gap={3}
      padding={0.5}
      hasButtons
      hasEdgeFade={false}
      hasSnap={snapPaging}
      label="Showroom and Car Spa Gallery"
      className="w-full"
    >
      {items.map((g) => (
        <div
          key={g.id}
          className="w-[72vw] min-w-[220px] max-w-[290px] sm:w-[270px] lg:w-[295px] shrink-0 h-full rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs flex flex-col"
        >
          <div className="aspect-[4/3] bg-slate-100">
            <img
              src={g.image_url}
              alt={g.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-3.5 flex-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#E63918]">
              {g.category.replace("_", " ")}
            </span>
            <h3 className="font-display font-bold text-sm text-[#0B2559] mt-0.5 line-clamp-2">
              {g.title}
            </h3>
            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{g.caption}</p>
          </div>
        </div>
      ))}
    </Carousel>
  );
}
