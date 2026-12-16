# Q-SYS HTML5 Showcase

A reference HTML5 control interface for Q-SYS built with Angular and the Q-SYS Web Remote Control (QRWC) library. The showcase presents a virtual 29-unit equipment rack containing processing, metering, camera, playback, and test-signal controls that communicate with a Q-SYS Core in real time.

![Angular](https://img.shields.io/badge/Angular-22-red)
![TypeScript](https://img.shields.io/badge/TypeScript-6-blue)
![License](https://img.shields.io/badge/license-MIT-green)

## Included controls

The interface includes the following components:

- Q-SYS Core 24f status and processor information
- Eight-channel, dual-stereo, and single-channel VU meters
- Graphic and parametric equalizers
- Compressor, limiter, and gate controls
- Real-time magnitude, phase, and RTA audio analysis
- PTZ camera controls and presets
- Audio player transport and volume controls
- Pink noise generator and output level controls
- Rack rails, vent plates, screws, and blank panel styling

## How it works

The application uses QRWC to create a WebSocket connection to a Q-SYS Core. QRWC bindings synchronize controls and meters bidirectionally, while Angular signals update the interface as Core state changes.

The included Q-SYS Designer file configures the Named Controls and processing components used by the showcase. The Angular UI and Q-SYS design are intended to be used together.

## Getting started

### Requirements

- Node.js 22.22.3+, 24.15+, or 26+
- npm
- A modern web browser with WebSocket support
- Q-SYS Designer
- A Q-SYS Core for live control

### 1. Install dependencies

```bash
npm install
```

### 2. Configure the Core connection

Copy the environment template:

```bash
cp src/environments/environment.example.ts src/environments/environment.ts
```

On Windows PowerShell, use:

```powershell
Copy-Item src/environments/environment.example.ts src/environments/environment.ts
```

Set the Core address and, if required, the QRC access key:

```typescript
export const environment = {
  qsys: {
    host: '192.168.1.100',
    apiKey: 'your-access-key',
  },
};
```

- `host` is the Core IP address or hostname.
- `apiKey` is the QRC access key. Use an empty string when access control is disabled.
- Prefix `host` with `ws://` or `wss://` to specify a WebSocket scheme explicitly.

The `environment.ts` file is local and git-ignored. The application requires this file because it imports the settings at build time.

### 3. Deploy the included design

1. Open `q-sys_design_files/HTML5 Sample Project.qsys` in Q-SYS Designer.
2. Confirm that the Named Controls match the controls used by the showcase.
3. Deploy the design to a Q-SYS Core.

### 4. Start the development server

```bash
npm start
```

Open `http://localhost:4200/` in a browser.

The application connects at startup using the host and access key configured in `src/environments/environment.ts`.

To override the Core address for an unprotected Core, add a host query parameter:

```text
http://localhost:4200/?host=192.168.1.50
```

The optional `poll` query parameter changes the QRWC polling interval in milliseconds:

```text
http://localhost:4200/?host=192.168.1.50&poll=100
```

For security, the configured access key is only sent to the host set in `environment.ts`. It is not sent when `host` is overridden.

## Security considerations

The access key is compiled into the browser bundle. Anyone who can obtain or load the built application can inspect that value. It must not be treated as a secret or used as an authentication boundary.

- Use `wss://` where possible and ensure the browser trusts the Core certificate.
- Use `ws://` only on a trusted network.
- Deploy the application only in environments where the intended users are authorized to control the associated Core.
- Do not publish or distribute a production build containing a private access key.

## Production build

Build the optimized application:

```bash
npm run build
```

The production files are written to `dist/q-sys-html-showcase/browser/`. Deploy that directory to a web server or another HTML5 hosting target supported by your Q-SYS installation.

The built application contains the configured Core address and access key. Verify the environment configuration before building a deployment.

## QRWC integration

The reusable QRWC integration is located in `src/app/qrwc/`. It provides Angular services and component bindings for buttons, knobs, faders, meters, named components, status values, and reconnection.

Example control bindings:

```typescript
readonly mute = new QrwcControlBinding(
  this.qrwc,
  'Pink_Noise_Generator',
  'mute'
);

readonly gain = new QrwcControlBinding(
  this.qrwc,
  'Pink_Noise_Generator',
  'level',
  true
);
```

The final `true` argument enables logarithmic position scaling for a control.

## Project structure

```text
src/app/
  audio-analyser/       Frequency analysis components
  audio-player/         Media transport and volume controls
  camera-controller/    PTZ camera and preset controls
  core-24f/             Core processor display
  dual-vu-meter/        Dual stereo meter
  dynamic-processor/    Compressor, limiter, and gate controls
  equipment-rack/       Rack chassis and hardware
  graphic-eq/           Graphic equalizer
  multi-vu-meter/       Eight-channel meter array
  parametric-eq/        Parametric equalizer
  pink-noise/           Pink noise generator
  qrwc/                 QRWC services and bindings
  stereo-vu-meter/      Single stereo meter
```

## Development

Generate a new Angular component:

```bash
npx ng generate component component-name
```

Run the unit test suite:

```bash
npm test
```

Watch for Angular build changes:

```bash
npm run watch
```

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.

## Resources

- [Q-SYS Help: Web Remote Control](https://help.qsys.com/)
- [Angular documentation](https://angular.dev/)
- [Q-SYS Training](https://training.qsys.com/)
- [Q-SYS Community](https://community.qsys.com/)
