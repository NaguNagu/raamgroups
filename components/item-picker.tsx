"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { money, type Product } from "@/lib/domain";
import { matchingItems } from "@/lib/voice";
import { Input } from "./voice";

type Place = {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
};
export function ItemPicker({
  products,
  value,
  chosen,
  label,
  required,
  onType,
  onPick,
}: {
  products: Product[];
  value: string;
  // True once the name belongs to a stock item.
  chosen: boolean;
  label: string;
  required?: boolean;
  onType: (name: string) => void;
  onPick: (product: Product) => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<Place | null>(null);
  const names = useMemo(() => products.map((p) => p.name), [products]);
  const matches = useMemo(
    () => (open ? matchingItems(products, chosen ? "" : value) : []),
    [open, products, value, chosen],
  );
  useEffect(() => {
    if (!open) return;
    // The list floats over the page, because the bill table clips its contents.
    const position = () => {
      const box = input.current?.getBoundingClientRect();
      if (!box) return;
      const view = window.visualViewport;
      const top = view?.offsetTop || 0;
      const height = view?.height || window.innerHeight;
      const below = top + height - box.bottom - 12;
      const above = box.top - top - 12;
      const up = below < 180 && above > below;
      const width = Math.min(
        Math.max(box.width, 300),
        document.documentElement.clientWidth - 16,
      );
      const next: Place = {
        left: Math.max(
          8,
          Math.min(box.left, document.documentElement.clientWidth - width - 8),
        ),
        width,
        maxHeight: Math.max(120, Math.min(320, up ? above : below)),
        ...(up
          ? { bottom: window.innerHeight - box.top + 4 }
          : { top: box.bottom + 4 }),
      };
      setPlace((now) =>
        JSON.stringify(now) === JSON.stringify(next) ? now : next,
      );
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !input.current?.parentElement?.contains(target) &&
        !list.current?.contains(target)
      )
        setOpen(false);
    };
    // Follow the box every frame: scrolling, the phone keyboard and messages
    // appearing above can all move it.
    let frame = 0;
    const follow = () => {
      position();
      frame = requestAnimationFrame(follow);
    };
    follow();
    document.addEventListener("pointerdown", outside);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);
  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);
  function show() {
    setActive(-1);
    setOpen(true);
  }
  function pick(product: Product) {
    onPick(product);
    setOpen(false);
  }
  return (
    <>
      <Input
        ref={input}
        choices={names}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        value={value}
        required={required}
        placeholder="Select or type new item"
        onFocus={(e) => {
          if (chosen) e.target.select();
          show();
        }}
        onClick={() => !open && show()}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          const name = e.target.value;
          onType(name);
          setActive(-1);
          setOpen(!names.includes(name));
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" || e.key === "Tab") setOpen(false);
          else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return show();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((n) =>
              Math.max(0, Math.min(matches.length - 1, n + step)),
            );
          } else if (e.key === "Enter" && open && matches[active]) {
            e.preventDefault();
            pick(matches[active]);
          }
        }}
      />
      {open &&
        place &&
        createPortal(
          <div
            ref={list}
            className="item-list"
            style={place}
            // Keeps the cursor in the box while an item is being tapped.
            onMouseDown={(e) => e.preventDefault()}
          >
            <div role="listbox" id={`${id}-list`} aria-label="Stock items">
              {matches.map((p, i) => (
                <div
                  key={p.id}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onClick={() => pick(p)}
                >
                  <strong>{p.name}</strong>
                  <small>
                    {p.price ? money(p.price) : "No price"} · Stock {p.stock}{" "}
                    {p.unit === "unconfirmed" ? "(unit not set)" : p.unit}
                  </small>
                </div>
              ))}
            </div>
            {!matches.length && (
              <p>
                No matching item. “{value.trim()}” will be saved as a new item.
              </p>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
