import { Dialog } from 'quasar';
import GPSConfig from 'src/components/dialogs/GPSConfig.vue';
import DistanceToGO from 'src/components/dialogs/DistanceToGO.vue';
import GPSRouteFromFile from 'src/components/dialogs/GPSRouteFromFile.vue';
import POIMove from 'src/components/dialogs/POIMove.vue';
import Job from 'src/components/dialogs/Job.vue';
import GenerateJob from 'src/components/dialogs/GenerateJob.vue';
import POIProperties from 'src/components/dialogs/POIProperties.vue';
import FileSystemTree from 'src/components/dialogs/FileSystemTree.vue';
import ApiKey from 'src/components/dialogs/ApiKey.vue';
import ServerProxy from 'src/components/dialogs/ServerProxy.vue';
import CachedMap from 'src/components/dialogs/CachedMap.vue';
import POIBackupImportFile from 'src/components/dialogs/POIBackupImportFile.vue';
import POIBackupConflict from 'src/components/dialogs/POIBackupConflict.vue';
import AboutDialog from 'src/components/dialogs/AboutDialog.vue';
import HelpDialog from 'src/components/dialogs/HelpDialog.vue';
import SeaRouteSearch from 'src/components/dialogs/SeaRouteSearch.vue';
import type { Component } from 'vue';

export enum ModalsList {
  POIConfig = 'poi.properties',
  CategoryConfig = 'category.properties',
  CachedMap = 'cached_map.main',
  DistanceToGO = 'gps.distance_to_go',
  GPSConfig = 'gps.config',
  GPSRouteFromFile = 'gps.route_from_file',
  POIMove = 'poi.move',
  POIBackupImportFile = 'poi.backup.import',
  POIBackupConflict = 'poi.backup.conflict',
  Job = 'job.main',
  GenerateJob = 'job.generate',
  FileTree = 'filesystem_tree',
  HelpAbout = 'help.about',
  HelpMain = 'help.main',
  SeaRouteSearch = 'sea.route_search',
  ApiKey = 'api_key',
  ServerProxy = 'proxy',
}

type DialogPayload = Record<string, unknown>;

interface ModalConfig {
  component: Component;
}

const modalRegistry: Record<ModalsList, ModalConfig> = {
  [ModalsList.POIConfig]: { component: POIProperties },
  [ModalsList.CategoryConfig]: { component: GPSConfig },
  [ModalsList.CachedMap]: { component: CachedMap },
  [ModalsList.DistanceToGO]: { component: DistanceToGO },
  [ModalsList.GPSConfig]: { component: GPSConfig },
  [ModalsList.GPSRouteFromFile]: { component: GPSRouteFromFile },
  [ModalsList.POIMove]: { component: POIMove },
  [ModalsList.POIBackupImportFile]: { component: POIBackupImportFile },
  [ModalsList.POIBackupConflict]: { component: POIBackupConflict },
  [ModalsList.Job]: { component: Job },
  [ModalsList.GenerateJob]: { component: GenerateJob },
  [ModalsList.FileTree]: { component: FileSystemTree },
  [ModalsList.HelpAbout]: { component: AboutDialog },
  [ModalsList.HelpMain]: { component: HelpDialog },
  [ModalsList.SeaRouteSearch]: { component: SeaRouteSearch },
  [ModalsList.ApiKey]: { component: ApiKey },
  [ModalsList.ServerProxy]: { component: ServerProxy },
};

export const useDialogs = () => {
  const run = async (modalName: ModalsList, payload: DialogPayload = {}) => {
    const modalConfig = modalRegistry[modalName];

    return new Promise((resolve) => {
      Dialog.create({
        component: modalConfig.component,
        componentProps: {
          modalName,
          ...payload,
        },
        cancel: true,
        persistent: true,
      })
        .onOk((data) => {
          resolve(data.data);
        })
        .onCancel(() => {
          resolve(false);
        })
        .onDismiss(() => {
          resolve(false);
        });
    });
  };

  return run;
};

//-------------------------------------------------------------------------
// Export the type of the store instance
//-------------------------------------------------------------------------
export type Dialogs = ReturnType<typeof useDialogs>;
