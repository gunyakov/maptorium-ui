//--------------------------------------------------------------------------
//Composable for managing GPS configuration. The server reads NMEA over TCP,
//normally from maptorium-gps-gate (127.0.0.1:2947).
//--------------------------------------------------------------------------
import { GPSType } from 'src/enum';
import type { GPSConfig } from 'src/interface';
import type { Ref } from 'vue';
import { ref } from 'vue';

const data: Ref<GPSConfig> = ref({
  type: GPSType.tcp,
  host: '127.0.0.1',
  port: 2947,
});
const run: Ref<boolean> = ref(false);
const record: Ref<boolean> = ref(false);
const center: Ref<boolean> = ref(false);
const follow: Ref<boolean> = ref(false);
export const useGPS = () => {
  return {
    data,
    run,
    record,
    center,
    follow,
  };
};
//-------------------------------------------------------------------------
// Export the type of the store instance
//-------------------------------------------------------------------------
export type GPS = ReturnType<typeof useGPS>;
