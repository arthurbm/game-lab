/** The slice of WebHID that we use. TypeScript's DOM library does not have it. */

export interface HidReportInfo {
  readonly reportId?: number;
}

export interface HidCollectionInfo {
  readonly inputReports?: readonly HidReportInfo[];
}

export interface HidInputReportEvent extends Event {
  readonly device: HidDevice;
  readonly reportId: number;
  /** Without the report ID. */
  readonly data: DataView;
}

export interface HidDevice extends EventTarget {
  readonly opened: boolean;
  readonly vendorId: number;
  readonly productId: number;
  readonly productName: string;
  readonly collections: readonly HidCollectionInfo[];
  open: () => Promise<void>;
  close: () => Promise<void>;
  sendReport: (reportId: number, data: BufferSource) => Promise<void>;
  receiveFeatureReport: (reportId: number) => Promise<DataView>;
}

export interface HidConnectionEvent extends Event {
  readonly device: HidDevice;
}

export interface Hid extends EventTarget {
  getDevices: () => Promise<HidDevice[]>;
  requestDevice: (options: {
    filters: { vendorId: number; productId: number }[];
  }) => Promise<HidDevice[]>;
}

declare global {
  interface Navigator {
    readonly hid?: Hid;
  }
}

/** null on the server and in browsers without WebHID, such as Firefox. */
export const browserHid = (): Hid | null =>
  typeof navigator === "undefined" ? null : (navigator.hid ?? null);
