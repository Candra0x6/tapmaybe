"use client";

import type { MenuItemIcon } from "@tapmaybe/shared";

interface MenuIconBadgeProps {
  icon: MenuItemIcon;
  size?: "sm" | "md";
}

export function MenuIconBadge({ icon, size = "md" }: MenuIconBadgeProps) {
  const boxClass =
    size === "sm"
      ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px]"
      : "flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] sm:h-11 sm:w-11";
  const svgSize = size === "sm" ? 19 : 22;

  if (icon === "latte") {
    return (
      <div
        aria-hidden="true"
        className={boxClass}
        style={{
          background:
            "var(--grad-tile-peach, linear-gradient(180deg, #FFF2EB 0%, #FFD1B8 100%))",
          boxShadow: "inset 0 0 0 2px rgba(255, 255, 255, 0.65)",
        }}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M14.5 3.5L13 8M6.5 8H17.5L16.3 18.8C16.18 19.8 15.34 20.5 14.33 20.5H9.67C8.66 20.5 7.82 19.8 7.7 18.8L6.5 8Z"
            stroke="#F26110"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7.3 13.5H16.7"
            stroke="#F26110"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <rect
            x="9.5"
            y="10.2"
            width="2.4"
            height="2.4"
            rx="0.6"
            fill="#F26110"
            fillOpacity="0.35"
          />
          <rect
            x="12.8"
            y="15"
            width="2.2"
            height="2.2"
            rx="0.6"
            fill="#F26110"
            fillOpacity="0.35"
          />
        </svg>
      </div>
    );
  }

  if (icon === "matcha") {
    return (
      <div
        aria-hidden="true"
        className={boxClass}
        style={{
          background: "linear-gradient(180deg, #E8FAF0 0%, #B8F0D2 100%)",
          boxShadow: "inset 0 0 0 2px rgba(255, 255, 255, 0.65)",
        }}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5 10H16.5V14.5C16.5 17.54 14.04 20 11 20H10.5C7.46 20 5 17.54 5 14.5V10Z"
            stroke="#065F46"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M16.5 11.5H18C19.38 11.5 20.5 12.62 20.5 14C20.5 15.38 19.38 16.5 18 16.5H16.3"
            stroke="#065F46"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M8.5 6.8C8.5 5.6 9.6 5.6 9.6 4.5M12.5 6.8C12.5 5.6 13.6 5.6 13.6 4.5"
            stroke="#065F46"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (icon === "croissant") {
    return (
      <div
        aria-hidden="true"
        className={boxClass}
        style={{
          background:
            "var(--grad-tile-yellow, linear-gradient(180deg, #FFF9E0 0%, #FFECA3 100%))",
          boxShadow: "inset 0 0 0 2px rgba(255, 255, 255, 0.65)",
        }}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4.5 15.5C4.5 11.2 7.8 7.8 12 7.8C16.2 7.8 19.5 11.2 19.5 15.5C19.5 17.1 18.2 18.2 16.6 17.8L15 17.3C13.1 16.7 10.9 16.7 9 17.3L7.4 17.8C5.8 18.2 4.5 17.1 4.5 15.5Z"
            stroke="#9A7B08"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 8.5L10.4 16.8M14.5 8.5L13.6 16.8"
            stroke="#9A7B08"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (icon === "espresso") {
    return (
      <div
        aria-hidden="true"
        className={boxClass}
        style={{
          background:
            "var(--grad-tile-purple, linear-gradient(180deg, #F4EBFF 0%, #E4CCFF 100%))",
          boxShadow: "inset 0 0 0 2px rgba(255, 255, 255, 0.65)",
        }}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5.5 9.5H16V14C16 16.76 13.76 19 11 19H10.5C7.74 19 5.5 16.76 5.5 14V9.5Z"
            stroke="#6D28D9"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M16 11H17.6C18.92 11 20 12.08 20 13.4C20 14.72 18.92 15.8 17.6 15.8H15.8"
            stroke="#6D28D9"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M4.5 21H17"
            stroke="#6D28D9"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M9.2 6.5C9.2 5.4 10.3 5.4 10.3 4.3M12.6 6.5C12.6 5.4 13.7 5.4 13.7 4.3"
            stroke="#6D28D9"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (icon === "boba") {
    return (
      <div
        aria-hidden="true"
        className={boxClass}
        style={{
          background:
            "var(--grad-tile-blue, linear-gradient(180deg, #E5F6FF 0%, #C2E9FF 100%))",
          boxShadow: "inset 0 0 0 2px rgba(255, 255, 255, 0.65)",
        }}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 3.5V8M7 8H17L15.9 18.8C15.8 19.77 14.98 20.5 14 20.5H10C9.02 20.5 8.2 19.77 8.1 18.8L7 8Z"
            stroke="#0069E0"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="10.2" cy="17.2" r="1.2" fill="#0069E0" />
          <circle cx="13.8" cy="17.2" r="1.2" fill="#0069E0" />
          <circle cx="12" cy="14.6" r="1.15" fill="#0069E0" fillOpacity="0.6" />
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={boxClass}
      style={{
        background:
          "var(--grad-tile-blue, linear-gradient(180deg, #E5F6FF 0%, #C2E9FF 100%))",
        boxShadow: "inset 0 0 0 2px rgba(255, 255, 255, 0.65)",
      }}
    >
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 4.5L13.95 10.05L19.5 12L13.95 13.95L12 19.5L10.05 13.95L4.5 12L10.05 10.05L12 4.5Z"
          stroke="#0069E0"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
