"use client";

import { useShallow } from "zustand/react/shallow";
import { useGradientStore, type GradientState } from "./store";
import { pickFields } from "./pick-fields";

/** Subscribe a panel to just the values and actions it displays. */
export function useEditorFields<K extends keyof GradientState>(...keys: K[]): Pick<GradientState, K> {
  return useGradientStore(useShallow((state: GradientState) => pickFields(state, keys)));
}
