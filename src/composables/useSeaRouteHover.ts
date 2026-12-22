import { ref } from 'vue';

const visible = ref(false);
const from = ref('');
const to = ref('');
const distance = ref('');
const distanceNm = ref('');

export const useSeaRouteHover = () => {
  const set = (payload: { from: string; to: string; distance: string; distanceNm: string }) => {
    from.value = payload.from;
    to.value = payload.to;
    distance.value = payload.distance;
    distanceNm.value = payload.distanceNm;
    visible.value = true;
  };

  const clear = () => {
    visible.value = false;
    from.value = '';
    to.value = '';
    distance.value = '';
    distanceNm.value = '';
  };

  return {
    visible,
    from,
    to,
    distance,
    distanceNm,
    set,
    clear,
  };
};

export type SeaRouteHoverStore = ReturnType<typeof useSeaRouteHover>;
