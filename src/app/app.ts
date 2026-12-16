import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { QrwcAngularService } from './qrwc/qrwc-angular-service';
import { environment } from '../environments/environment';
import { EquipmentRack } from "./equipment-rack/equipment-rack";
import { VentPlateComponent } from './vent-plate/vent-plate';
import { Core24fComponent } from './core-24f/core-24f';
import { GraphicEqComponent } from './graphic-eq/graphic-eq';
import { ParametricEqComponent } from "./parametric-eq/parametric-eq";
import { AudioAnalyserComponent } from "./audio-analyser/audio-analyser";
import { AudioPlayerComponent } from "./audio-player/audio-player";
import { BlankPanelComponent } from "./blank-panel/blank-panel";
import { DynamicProcessorComponent } from "./dynamic-processor/dynamic-processor";
import { CameraControllerComponent } from './camera-controller/camera-controller';
import { PinkNoiseComponent } from "./pink-noise/pink-noise";
import { StereoVuMeterComponent } from "./stereo-vu-meter/stereo-vu-meter";
import { MultiVuMeterComponent } from "./multi-vu-meter/multi-vu-meter";
import { DualVuMeterComponent } from "./dual-vu-meter/dual-vu-meter";

@Component({
  selector: 'app-root',
  imports: [EquipmentRack, VentPlateComponent,  Core24fComponent, GraphicEqComponent, ParametricEqComponent, CameraControllerComponent, AudioAnalyserComponent, AudioPlayerComponent, BlankPanelComponent, DynamicProcessorComponent, CameraControllerComponent, PinkNoiseComponent, StereoVuMeterComponent, MultiVuMeterComponent, DualVuMeterComponent],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.scss'
})
export class App implements OnInit {
  readonly qrwcService = inject(QrwcAngularService);
  protected readonly title = signal('Q-SYS HTML5 Showcase');


  async ngOnInit(): Promise<void> {
    try {
      const entries = this.getQueryParameters();
      const pollVal = entries['poll'];
      // The Core address and access key are set in src/environments/environment.ts
      // Use the `host` query parameter in the URL to override the address
      const { host: defaultHost, apiKey } = environment.qsys;
      const host = String(entries['host'] ?? defaultHost);

      const pollingInterval =
        typeof pollVal === 'number'
          ? pollVal
          : parseInt(String(pollVal ?? ''), 10) || 200;

      await this.qrwcService.connect({
        host,
        // Never send the key to another host, or a crafted ?host= link could steal it
        apiKey: host === defaultHost ? apiKey : undefined,
        pollingInterval,
      });
      console.log('QRWC connected at app startup');
    } catch (err) {
      console.error('Failed to connect QRWC on startup:', err);
      // Optionally surface a UI error or retry strategy
    }
  }

  /**
   * Get query parameters from the current URL.
   * - Returns a map where keys are lower-cased.
   * - Attempts to coerce numeric and boolean-looking values to the appropriate types.
   */
  getQueryParameters(): Record<string, string | number | boolean> {
    // If window isn't available (SSR), return an empty object.
    if (typeof window === 'undefined' || !window.location) {
      return {};
    }

    const url = new URL(window.location.href);
    const params = url.searchParams;
    const queries: Record<string, string | number | boolean> = {};

    const parseValue = (v: string): string | number | boolean => {
      if (/^-?\d+$/.test(v)) return parseInt(v, 10);
      if (/^-?\d+\.\d+$/.test(v)) return parseFloat(v);
      if (/^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
      return v;
    };

    for (const [key, value] of params) {
      queries[key.toLowerCase()] = parseValue(value);
    }

    return queries;
  }

}
