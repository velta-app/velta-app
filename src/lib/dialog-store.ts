import { create } from "zustand";
import type { Fund, PlannedItem, Tag } from "@/types";

/** Globally controlled dialogs, so any screen (or the FAB) can open them. */
interface DialogStore {
  item: { open: boolean; initial?: Partial<PlannedItem>; tagIds?: string[] };
  fund: { open: boolean; initial?: Partial<Fund> };
  tag: { open: boolean; initial?: Partial<Tag> };
  split: boolean;
  openItem: (initial?: Partial<PlannedItem>, tagIds?: string[]) => void;
  openFund: (initial?: Partial<Fund>) => void;
  openTag: (initial?: Partial<Tag>) => void;
  openSplit: () => void;
  close: (which: "item" | "fund" | "tag" | "split") => void;
}

export const useDialogStore = create<DialogStore>((set) => ({
  item: { open: false },
  fund: { open: false },
  tag: { open: false },
  split: false,
  openItem: (initial, tagIds) => set({ item: { open: true, initial, tagIds } }),
  openFund: (initial) => set({ fund: { open: true, initial } }),
  openTag: (initial) => set({ tag: { open: true, initial } }),
  openSplit: () => set({ split: true }),
  close: (which) =>
    set((s) =>
      which === "split"
        ? { split: false }
        : { [which]: { ...s[which], open: false } }
    ),
}));
