import Link from "next/link";
import { LucideIcon } from "lucide-react";

interface MenuItemProps {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: boolean;
}

export function MenuItem({ href, label, icon: Icon, isActive }: MenuItemProps) {
  return (
    <li className="shrink-0 sm:w-11">
      <Link
        href={href}
        className={`clp-nav-item justify-start py-2.5 pl-3 pr-3 space-x-3 sm:h-11 sm:justify-center sm:space-x-0 sm:p-0 ${isActive ? "clp-nav-item-activa" : ""}`}
      >
        <span className="relative inline-flex">
          <Icon className="w-[18px] h-[18px] sm:w-[25px] sm:h-[25px]" />
        </span>
        <span className="font-medium text-sm sm:sr-only">{label}</span>
        <span aria-hidden="true" className="clp-nav-tip hidden sm:block">
          {label}
        </span>
      </Link>
    </li>
  );
}
