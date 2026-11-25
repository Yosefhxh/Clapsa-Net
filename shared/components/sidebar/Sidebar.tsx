// components/Sidebar.tsx
"use client";

import { SidebarMenuContent } from "./SidebarMenuContent";

export function Sidebar() {
  return (
    <div className="clp-nav flex w-full shrink-0 flex-col sm:relative sm:z-30 sm:my-3 sm:ml-4 sm:w-[68px]">
      <SidebarMenuContent />
    </div>
  );
}