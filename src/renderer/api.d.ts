import type { DeskSwitchApi } from "../shared/api";

declare global {
  interface Window {
    readonly api: DeskSwitchApi;
  }
}
