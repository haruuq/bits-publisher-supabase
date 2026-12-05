import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "./Icons";

type Variant = "primary" | "ghost" | "light" | "red";

type Props = {
  to?: string;
  href?: string;
  variant?: Variant;
  children: ReactNode;
  arrow?: boolean;
  className?: string;
  onClick?: () => void;
  tabIndex?: number;
};

/** Internal route (to), external link (href) or plain action (onClick). */
export default function Button({ to, href, variant = "primary", children, arrow = true, className = "", onClick, tabIndex }: Props) {
  const cls = `s-btn${variant === "primary" ? "" : ` s-btn--${variant}`} ${className}`.trim();
  const icon = arrow ? (href && /^https?:/i.test(href) ? <ArrowUpRight className="s-btn__arrow" /> : <ArrowRight className="s-btn__arrow" />) : null;

  if (to) {
    return (
      <Link to={to} className={cls} onClick={onClick} tabIndex={tabIndex}>
        {children}
        {icon}
      </Link>
    );
  }
  if (href) {
    const external = /^https?:/i.test(href);
    return (
      <a
        href={href}
        className={cls}
        onClick={onClick}
        tabIndex={tabIndex}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {children}
        {icon}
        {external && <span className="s-visually-hidden"> (opens in a new tab)</span>}
      </a>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick} tabIndex={tabIndex}>
      {children}
      {icon}
    </button>
  );
}
