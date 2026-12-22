//--------------------------------------------------------------------------
//Import vue
//--------------------------------------------------------------------------
import { type Ref, ref } from 'vue';
//--------------------------------------------------------------------------
//Import API and types
//--------------------------------------------------------------------------
import request, { requestByKeyPath } from 'src/API/ajax';
import type { UserStyleInfo, UserStyleListItem } from 'src/interface';
import Alerts from 'src/alerts';
import { layerManipulator } from 'src/map/LayerManipulator';
//--------------------------------------------------------------------------
//Shared reactive list of saved user styles (Pro mode)
//--------------------------------------------------------------------------
const list: Ref<Array<UserStyleListItem>> = ref([]);

export const useUserStyles = () => {
  const refresh = async (): Promise<void> => {
    const result = await request<Array<UserStyleListItem>>('userStyles.list');
    list.value = Array.isArray(result) ? result : [];
  };

  const save = async (name: string): Promise<boolean> => {
    const style = layerManipulator.getCurrentStyle();
    if (!style) {
      Alerts.error('request.userStyles.save.style_invalid');
      return false;
    }

    const saved = await request(
      'userStyles.save',
      { name, style },
      'post',
      true,
    );

    if (!saved) return false;
    await refresh();
    return true;
  };

  const apply = async (id: number): Promise<boolean> => {
    const info = (await requestByKeyPath<UserStyleInfo>(
      'userStyles.list',
      `/${id}`,
    )) as UserStyleInfo | false;

    if (!info || typeof info.style !== 'string') {
      Alerts.error('request.userStyles.get.not_found');
      return false;
    }

    try {
      const style = JSON.parse(info.style) as maplibregl.StyleSpecification;
      layerManipulator.applyUserStyle(style);
      Alerts.success('menu.pro.user_styles.applied');
      return true;
    } catch {
      Alerts.error('request.userStyles.get.not_found');
      return false;
    }
  };

  const remove = async (id: number): Promise<boolean> => {
    const deleted = await request('userStyles.delete', { ID: id }, 'post', true);
    if (!deleted) return false;
    await refresh();
    return true;
  };

  return {
    list,
    refresh,
    save,
    apply,
    remove,
  };
};

export type UserStylesStore = ReturnType<typeof useUserStyles>;
