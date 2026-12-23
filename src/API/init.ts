import type { DefaultConfig } from 'src/interface';
import request from './ajax';
import { useNetworkMode } from 'src/composables/useNetworkMode';
import { useGPS } from 'src/composables/useGPS';
import { DownloadMode } from 'src/enum';
import GPS from 'src/API/GPS';
import Routes from 'src/API/Routes';

export default async function init() {
  // Placeholder for any initialization logic needed for the API module
  // For example, you could set up default headers, base URL, or perform a test request to ensure connectivity
  const data = await request<DefaultConfig>('core.default');

  if (data && typeof data === 'object') {
    const networkMode = useNetworkMode();
    networkMode.mode.value = data.mode || DownloadMode.enable;
    const gps = useGPS();
    gps.data.value.host = data.gpsServer?.host || '127.0.0.1';
    gps.data.value.port = data.gpsServer?.port || 2947;
    gps.run.value = data.gpsServiceRun || false;
    gps.record.value = data.recordRoute || false;
    if (data.distanceToGo) GPS.distanceToGo(Number(data.distanceToGo), data.units);
  }
  // Distance run counts from the start of the current recorded route.
  GPS.Points(await Routes.Points());
}
