export function isPowerDevicesLoading(realtimeReady: boolean, configsReady: boolean): boolean {
  return !realtimeReady || !configsReady
}
