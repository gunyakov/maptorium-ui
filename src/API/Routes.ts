//----------------------------------------------------------------------------------------------------------------------
//MAPTORIUM interfaces
//----------------------------------------------------------------------------------------------------------------------
import type { RouteList, GPSCoords } from 'src/interface';
//----------------------------------------------------------------------------------------------------------------------
//MAPTORIUM CLASS to get data from Server
//----------------------------------------------------------------------------------------------------------------------
import request from 'src/API/ajax';
import { requestPath } from 'src/API/ajax';
//----------------------------------------------------------------------------------------------------------------------
//Imports from VUE
//----------------------------------------------------------------------------------------------------------------------
import { ref } from 'vue';
import type { Ref } from 'vue';
//----------------------------------------------------------------------------------------------------------------------
//Quasar prompt dialogs
//----------------------------------------------------------------------------------------------------------------------
import { usePrompt } from 'src/composables/usePrompt';
//----------------------------------------------------------------------------------------------------------------------
//MAPTORIUM Routes class
//----------------------------------------------------------------------------------------------------------------------
class MAPTORIUMROUTES {
  public routes: Ref<Array<RouteList>> = ref([]);

  constructor() {}

  private normalizeRoutePoints(points: unknown): Array<GPSCoords> {
    if (!Array.isArray(points)) return [];

    return points
      .map((point) => {
        const lat = Number((point as { lat?: unknown })?.lat);
        const lng = Number((point as { lng?: unknown })?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return { lat, lng };
      })
      .filter((point): point is GPSCoords => point !== null);
  }

  /**
   * Get routes history list from server
   */
  public async refresh(): Promise<void> {
    const data = (await request('gps.routelist', {}, 'get')) as Array<RouteList> | false;
    if (data) this.routes.value = data;
  }
  /**
   * Start new route
   */
  public async new(): Promise<void> {
    const prompt = usePrompt();
    //Show input modal and get value from
    const name = (await prompt(
      'dialog.gps.route_new_name.title',
      'dialog.gps.route_new_name.descr',
    )) as false | string;
    //If value, send request
    if (name) {
      await request('gps.routenew', { name: name }, 'post', true);
      await this.refresh();
    }
  }
  /**
   * Get points for specific route
   * @param ID - Route ID from RouteList, default is 0 - current route
   */
  public async Points(routeID: number = 0): Promise<Array<GPSCoords> | false> {
    const alert = routeID > 0;
    const rawRoutePoints = (await requestPath(`/gps/route/${routeID}`, {}, 'get', alert)) as
      | Array<GPSCoords>
      | false;
    const routePoints = this.normalizeRoutePoints(rawRoutePoints);

    if (rawRoutePoints && routePoints.length > 0) {
      return routePoints;
    }
    return false;
  }
}
//----------------------------------------------------------------------------------------------------------------------
//INIT new MAPTORIUM Routes class
//----------------------------------------------------------------------------------------------------------------------
const Routes = new MAPTORIUMROUTES();
//----------------------------------------------------------------------------------------------------------------------
//EXPORT new MAPTORIUM Routes class
//----------------------------------------------------------------------------------------------------------------------
export default Routes;
