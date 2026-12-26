import type { Metadata } from "next";
// The business workspace installs as its own app, separate from the store.
export const metadata: Metadata = {
  manifest: "/business.webmanifest",
  icons: { icon: "/raam-logo.png", apple: "/icons/business-apple-180.png" },
  appleWebApp: { title: "Raam Business" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
