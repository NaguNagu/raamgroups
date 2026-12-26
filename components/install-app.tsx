"use client";
import { useState, useSyncExternalStore } from "react";
import { DeviceMobile } from "@phosphor-icons/react";
import { Drawer } from "./ui";

type InstallPrompt = Event & { prompt: () => Promise<unknown> };
// The store and the business workspace are two separate apps, so an install
// offer made on one must not be used on the other.
let offer: { event: InstallPrompt; business: boolean } | null = null;
let installed = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const onBusiness = () => /^\/admin(\/|$)/.test(window.location.pathname);

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = { event: event as InstallPrompt, business: onBusiness() };
    changed();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    installed = true;
    changed();
  });
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function currentOffer() {
  return offer && offer.business === onBusiness() ? offer : null;
}
function canInstall() {
  if (installed || window.matchMedia("(display-mode: standalone)").matches)
    return false;
  return (
    !!currentOffer() ||
    /Android|iPhone|iPad/i.test(navigator.userAgent) ||
    // iPads report themselves as Macs.
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}
export function InstallApp({ className = "" }: { className?: string }) {
  const show = useSyncExternalStore(subscribe, canInstall, () => false);
  const [help, setHelp] = useState(false);
  if (!show) return null;
  async function install() {
    const ready = currentOffer();
    if (!ready) return setHelp(true);
    offer = null; // A browser offer can only be used once.
    await ready.event.prompt();
    changed();
  }
  const android = /Android/i.test(navigator.userAgent);
  return (
    <>
      <button type="button" className={className} onClick={install}>
        <DeviceMobile size={20} />
        Install app
      </button>
      <Drawer
        open={help}
        onClose={() => setHelp(false)}
        title="Install the app"
      >
        <div className="drawer-body install-help">
          <p>Add this app to your home screen in three steps:</p>
          {android ? (
            <ol>
              <li>
                Open this page in <strong>Chrome</strong>.
              </li>
              <li>
                Tap the <strong>⋮</strong> menu at the top right.
              </li>
              <li>
                Tap <strong>Add to home screen</strong>, then{" "}
                <strong>Install</strong>.
              </li>
            </ol>
          ) : (
            <ol>
              <li>
                Open this page in <strong>Safari</strong>.
              </li>
              <li>
                Tap the <strong>Share</strong> button.
              </li>
              <li>
                Tap <strong>Add to Home Screen</strong>, then{" "}
                <strong>Add</strong>.
              </li>
            </ol>
          )}
          <p className="help-text">
            Already installed? Look for the Sri Raam icon on your home screen.
          </p>
        </div>
      </Drawer>
    </>
  );
}
