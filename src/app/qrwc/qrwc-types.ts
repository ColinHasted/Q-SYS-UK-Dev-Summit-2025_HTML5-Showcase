import type { Component, Control, Qrwc } from '@q-sys/qrwc';

/** The design shape used when no generic parameter is passed to `Qrwc.createQrwc()`. */
type UntypedDesign = Qrwc extends Qrwc<infer T> ? T : never;

/** A component from an untyped design (QRWC 1.0 no longer provides generic defaults). */
export type QrwcComponent = Component<UntypedDesign, string>;

/** A control from an untyped design (QRWC 1.0 no longer provides generic defaults). */
export type QrwcControl = Control<UntypedDesign, string, string>;
