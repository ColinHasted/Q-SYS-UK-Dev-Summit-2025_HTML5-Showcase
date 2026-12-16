/**
 * Template for the local environment file.
 *
 * Copy this file to `environment.ts` in the same folder and fill in your own values.
 * `environment.ts` is git-ignored: never put a real access key in this template.
 *
 * Note: these values are compiled into the browser bundle, so anyone who can load
 * the built app can read the access key.
 */
export const environment = {
  qsys: {
    /**
     * Core IP address or hostname. Connects over ws:// unless a scheme is given.
     * Use 'wss://...' if the Core has a certificate trusted by the browser.
     */
    host: '192.168.1.100',
    /** QRC access key. Leave empty if the Core does not have access control enabled. */
    apiKey: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  },
};
