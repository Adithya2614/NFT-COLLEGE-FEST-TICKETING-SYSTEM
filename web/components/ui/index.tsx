import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { formatEth } from "@/lib/utils";

export function Button({ variant = "primary", size = "md", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "ghost"; size?: "sm" | "md" }) {
  return <button className={`ui-button button-${variant} button-${size} ${className}`} {...props} />;
}

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`ui-card ${className}`} {...props} />;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "success" | "warning" | "danger" | "accent"; children: ReactNode }) {
  return <span className={`ui-badge badge-${tone}`}>{children}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`skeleton ${className}`} aria-hidden="true" />;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <span className="spinner-wrap" role="status"><span className="spinner" /><span className="sr-only">{label}</span></span>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-mark">✳</span><h3>{title}</h3><p>{description}</p>{action}</div>;
}

export function Price({ value, className = "" }: { value: bigint; className?: string }) {
  return <span className={className}>{formatEth(value)}</span>;
}

export function StatCard({ label, value, detail }: { label: string; value: ReactNode; detail?: string }) {
  return <div className="stat-card"><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong>{detail && <span className="stat-detail">{detail}</span>}</div>;
}
export { AddressPill } from "@/components/ui/address-pill";
