import {
  Injectable,
  OnDestroy,
  signal,
  Signal,
  effect,
  computed,
} from '@angular/core';
import { Qrwc, IControlState } from '@q-sys/qrwc';
import type { QrwcComponent, QrwcControl } from './qrwc-types';

export interface QrwcConnectionOptions {
  /** Core IP address or hostname. Uses ws:// unless a ws:// or wss:// scheme is included. */
  host: string;
  /** QRC access key. Only needed if the Core has access control enabled. */
  apiKey?: string;
  /** Polling interval in milliseconds (default: 350) */
  pollingInterval?: number;
}

/** Delay before the first retry. Doubles on each failed rebuild, up to the maximum. */
const RECONNECT_DELAY = 5_000;
const MAX_RECONNECT_DELAY = 30_000;

/**
 * How long to wait for each reply from the Core. At startup QRWC sends one request per
 * control, all at once, so on a large design the last replies take longer than the default
 * of 5 seconds. A control that times out is never polled, so the UI stops following it.
 */
const REQUEST_TIMEOUT = 30_000;

@Injectable({
  providedIn: 'root',
})
export class QrwcAngularService implements OnDestroy {
  /** QRWC library instance */
  private qrwc?: Qrwc;
  /** Last-used connection options, reused when the instance has to be rebuilt */
  private lastOptions?: QrwcConnectionOptions;
  /** Promise for an in-flight connect attempt to prevent concurrent connects */
  private connectPromise: Promise<Qrwc> | null = null;
  /** Incremented by disconnect() so a connect that is still in flight is discarded */
  private generation = 0;
  /** Number of failed rebuild attempts (used for exponential backoff) */
  private rebuildAttempts = 0;
  private rebuildTimer?: ReturnType<typeof setTimeout>;
  /** Signal indicating if QRWC is initialized and connected */
  public readonly initialized = signal(false);
  /** Signal storing the current QRWC components records */
  public readonly components = signal<Readonly<Record<string, QrwcComponent | undefined>>>({});

  /**
   * Connect to QRWC and return the created instance. Guards concurrent connects.
   *
   * QRWC owns the WebSocket: it keeps retrying until the Core is reachable and
   * reconnects by itself if the link drops. Rejects if the Core is reachable but
   * the design can't be read, for example because the access key is wrong.
   */
  public connect(options: QrwcConnectionOptions): Promise<Qrwc> {
    if (this.qrwc) return Promise.resolve(this.qrwc);
    if (this.connectPromise) return this.connectPromise;

    this.lastOptions = options;

    const promise = this.createInstance(options).finally(() => {
      if (this.connectPromise === promise) this.connectPromise = null;
    });
    this.connectPromise = promise;
    return promise;
  }

  private async createInstance(options: QrwcConnectionOptions): Promise<Qrwc> {
    const { host, apiKey, pollingInterval = 350 } = options;
    const generation = this.generation;

    console.log('Connecting to QRWC...');
    const qrwc = await Qrwc.createQrwc({
      // QRWC defaults to wss://, which browsers reject with the Core's self-signed certificate
      host: /^wss?:\/\//i.test(host) ? host : `ws://${host}`,
      apiKey: apiKey || undefined,
      pollingInterval,
      timeout: REQUEST_TIMEOUT,
      reconnect: {
        maxAttempts: Infinity,
        delay: RECONNECT_DELAY,
        maxDelay: MAX_RECONNECT_DELAY,
        backoffFactor: 2,
      },
      logger: {
        error: (...args: unknown[]) => console.error('QRWC:', ...args),
        warn: (...args: unknown[]) => console.warn('QRWC:', ...args),
      },
    });

    // Since 1.0, createQrwc resolves to undefined on failure instead of rejecting
    if (!qrwc) {
      throw new Error('QRWC failed to connect. Check the Core address and access key.');
    }
    if (generation !== this.generation) {
      qrwc.close();
      throw new Error('QRWC connection attempt was cancelled.');
    }

    console.log('QRWC Components:', Object.keys(qrwc.components));
    const designCode = qrwc.engineStatus.DesignCode;

    qrwc.on('disconnected', (reason) => {
      console.warn('QRWC disconnected, reconnecting...', reason);
      this.initialized.set(false);
    });

    qrwc.on('reconnected', () => {
      const status = qrwc.engineStatus;
      // The link can drop again while QRWC is re-registering controls
      if (status.State === 'Disconnected') return;

      if (status.DesignCode !== designCode) {
        this.rebuild();
        return;
      }
      console.log('QRWC reconnected');
      this.initialized.set(true);
    });

    qrwc.on('engineStatus', (status) => {
      // Ignored while reconnecting: the 'reconnected' handler does this check instead
      if (this.initialized() && status.DesignCode && status.DesignCode !== designCode) {
        this.rebuild();
      }
    });

    // Errors are already printed by the logger above

    this.qrwc = qrwc;
    this.components.set(qrwc.components);
    this.initialized.set(true);
    this.rebuildAttempts = 0;

    return qrwc;
  }

  /** Disconnect and cleanup */
  public disconnect(): void {
    this.generation++;
    clearTimeout(this.rebuildTimer);
    this.qrwc?.close();
    this.qrwc = undefined;
    this.initialized.set(false);
    this.components.set({});
    this.connectPromise = null;
  }

  /**
   * Replace the instance after a different design was loaded on the Core. QRWC only
   * reads the component list once, so its own reconnect would keep the old design.
   */
  private rebuild(): void {
    console.log('Q-SYS design changed, reloading components...');
    this.disconnect();
    void this.tryRebuild();
  }

  private async tryRebuild(): Promise<void> {
    if (!this.lastOptions) return;
    const generation = this.generation;

    try {
      await this.connect(this.lastOptions);
    } catch (err) {
      if (generation !== this.generation) return;
      console.error('Failed to reload QRWC:', err);
      const delay = Math.min(RECONNECT_DELAY * 2 ** this.rebuildAttempts++, MAX_RECONNECT_DELAY);
      this.rebuildTimer = setTimeout(() => void this.tryRebuild(), delay);
    }
  }

  ngOnDestroy(): void {
    // make sure we clean up the connection when the service is destroyed
    this.disconnect();
  }

  /** returns a computed signal for a component */
  getComputedComponent(componentName: string) {
    return computed(() => {
      const components = this.components();
      return components && components[componentName]
        ? components[componentName]
        : null;
    });
  }
  

  /**
   * Create a callable control binding with automatic type inference.
   *
   * The binding itself is callable and returns the type inferred from the default value.
   *
   * @param componentName - Name of the Q-SYS component
   * @param controlName - Name of the control
   * @param defaultValue - Default value to return when disconnected (also infers return type)
   * @param useLog - Whether to use logarithmic scaling for position (default: false)
   *
   * @example
   * // Type inferred as boolean from default value
   * const mute = this.qrwc.bindControl('MyGain', 'mute', false);
   * mute() // returns boolean
   *
   * // Type inferred as number from default value
   * const gain = this.qrwc.bindControl('MyGain', 'gain', 0, true);
   * gain() // returns number
   *
   * // Type inferred as number[] from default value
   * const spectrum = this.qrwc.bindControl('MyEQ', 'magnitude', []);
   * spectrum() // returns number[]
   *
   * // Type inferred as string from default value
   * const label = this.qrwc.bindControl('MyComponent', 'name', '');
   * label() // returns string
   *
   * // Access other properties
   * gain.legend()   // "-12.5 dB"
   * gain.position() // 0.73
   * gain.bool()     // false
   *
   * // Update
   * gain.setValue(-6)
   * gain.setPosition(0.75)
   */
  bindControl<T extends number | boolean | string | number[]>(
    componentName: string,
    controlName: string,
    defaultValue: T,
    useLog: boolean = false
  ) {
    const controlSignal = signal<QrwcControl | null>(null);
    const stateSignal = signal<IControlState | null>(null);
    let cleanupFn: (() => void) | undefined;

    // Lazy computed properties
    const connected = computed(() => controlSignal() !== null);
    const state = computed(() => stateSignal());
    const value = computed(() => stateSignal()?.Value ?? 0);
    const position = computed(() => stateSignal()?.Position ?? 0);
    const string = computed(() => stateSignal()?.String ?? '');
    const legend = computed(() => stateSignal()?.Legend ?? '');
    const bool = computed(() => stateSignal()?.Bool ?? false);
    const min = computed(() => stateSignal()?.ValueMin ?? 0);
    const max = computed(() => stateSignal()?.ValueMax ?? 1);
    const values = computed(() => (stateSignal()?.Values ?? []) as number[]);

    // Setup binding
    effect(() => {
      const components = this.components();
      const component = components?.[componentName];
      const control = component?.controls[controlName];

      // Cleanup previous subscription
      cleanupFn?.();
      cleanupFn = undefined;

      if (!control) {
        controlSignal.set(null);
        stateSignal.set(null);
        return;
      }

      // Set the control and initial state
      controlSignal.set(control);
      stateSignal.set(control.state);

      // Subscribe to updates
      const updateHandler = (newState: IControlState) => {
        stateSignal.set(newState);
      };

      control.on('update', updateHandler);

      // Store cleanup function
      cleanupFn = () => {
        control.removeListener('update', updateHandler);
      };
    });

    // Create computed signal that returns the appropriate type based on defaultValue
    const defaultSignal = computed(() => {
      const state = stateSignal();
      if (!state) return defaultValue;

      // Infer which property to return based on defaultValue type
      if (typeof defaultValue === 'boolean') {
        return state.Bool as T;
      } else if (typeof defaultValue === 'string') {
        return state.String as T;
      } else if (Array.isArray(defaultValue)) {
        return (state.Values ?? []) as T;
      } else {
        return state.Value as T;
      }
    });

    // Create binding as Signal<T> with additional properties
    const binding = defaultSignal as Signal<T> & {
      value: Signal<number>;
      position: Signal<number>;
      string: Signal<string>;
      legend: Signal<string>;
      bool: Signal<boolean>;
      min: Signal<number>;
      max: Signal<number>;
      values: Signal<number[]>;
      state: Signal<IControlState | null>;
      connected: Signal<boolean>;
      setValue: (v: number | string | boolean) => void;
      setPosition: (position: number) => void;
      trigger: () => void;
      destroy: () => void;
    };

    // Attach all properties to the callable function
    Object.defineProperties(binding, {
      value: { get: () => value, enumerable: true },
      position: { get: () => position, enumerable: true },
      string: { get: () => string, enumerable: true },
      legend: { get: () => legend, enumerable: true },
      bool: { get: () => bool, enumerable: true },
      min: { get: () => min, enumerable: true },
      max: { get: () => max, enumerable: true },
      values: { get: () => values, enumerable: true },
      state: { get: () => state, enumerable: true },
      connected: { get: () => connected, enumerable: true },
      setValue: {
        value: (v: number | string | boolean) => {
          const control = controlSignal();
          if (!control) {
            console.warn(`Cannot setValue: ${componentName}.${controlName} not connected`);
            return;
          }
          control.update(v);
        },
        enumerable: true,
      },
      setPosition: {
        value: (position: number) => {
          const control = controlSignal();
          const state = stateSignal();

          if (!control || !state) {
            console.warn(`Cannot setPosition: ${componentName}.${controlName} not connected`);
            return;
          }

          if (position < 0 || position > 1) {
            console.error(`Position must be 0-1, got ${position}`);
            return;
          }

          const { ValueMin, ValueMax } = state;

          if (ValueMin == null || ValueMax == null) {
            console.error(`Control ${componentName}.${controlName} missing ValueMin/ValueMax`);
            return;
          }

          const valueToSet = useLog
            ? ValueMin * Math.pow(ValueMax / ValueMin, position)
            : ValueMin + position * (ValueMax - ValueMin);

          control.update(valueToSet);
        },
        enumerable: true,
      },
      trigger: {
        value: () => {
          const control = controlSignal();
          if (!control) {
            console.warn(`Cannot trigger: ${componentName}.${controlName} not connected`);
            return;
          }
          control.update(true);
          setTimeout(() => {
            control.update(false);
          }, 100);
        },
        enumerable: true,
      },
      destroy: {
        value: () => {
          cleanupFn?.();
        },
        enumerable: true,
      },
    });
    return binding;
  }
}
