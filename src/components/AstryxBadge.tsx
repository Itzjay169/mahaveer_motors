"use client";

import React from "react";
import { Badge, type BadgeVariant } from "@astryxdesign/core/Badge";

interface AstryxBadgeProps {
  label: string;
  tone?: BadgeVariant;
  icon?: React.ReactNode;
}

/** Meta Astryx Badge wrapped cleanly for Tailwind v4 + React 19 */
export function AstryxBadge({ label, tone = "info", icon }: AstryxBadgeProps) {
  return (
    <span data-astryx-theme="neutral" className="inline-flex">
      <Badge variant={tone} label={label} icon={icon} />
    </span>
  );
}
