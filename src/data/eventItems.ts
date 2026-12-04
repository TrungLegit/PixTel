import { ITEMS } from "./items";
import type { ItemDef } from "./types";
import {
  DEFAULT_EVENT_CURRENCY_ID,
  EVENT_CURRENCIES,
  EVENT_EXCLUSIVE_ITEMS,
  type EventCurrencyDef,
  type EventItemDef,
} from "./eventItemCatalog";

export {
  DEFAULT_EVENT_CURRENCY_ID,
  EVENT_CURRENCIES,
  EVENT_EXCLUSIVE_ITEMS,
  type EventCurrencyDef,
  type EventItemDef,
};

export function getEventOrBaseItem(defId: string): ItemDef | undefined {
  return EVENT_EXCLUSIVE_ITEMS[defId] ?? ITEMS[defId];
}

export function isEventExclusiveItem(defId: string): boolean {
  const item = getEventOrBaseItem(defId) as (ItemDef & { eventOnly?: boolean }) | undefined;
  return Boolean(item?.eventOnly);
}

export function isItemTradable(defId: string): boolean {
  const item = getEventOrBaseItem(defId) as (ItemDef & { tradable?: boolean }) | undefined;
  if (!item) return false;
  return item.tradable !== false;
}
