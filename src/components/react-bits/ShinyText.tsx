"use client";

interface ShinyTextProps {
  text: string;
  className?: string;
}

/** React-Bits inspired metallic sheen highlight text */
export function ShinyText({ text, className = "" }: ShinyTextProps) {
  return (
    <span
      className={`animate-shiny-text inline-block bg-gradient-to-r from-amber-300 via-white to-amber-300 bg-clip-text text-transparent ${className}`}
    >
      {text}
    </span>
  );
}
