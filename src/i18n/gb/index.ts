export default {
  request: {
    timeout: 'Request $ was aborted due to timeout.',
    job: {
      list: {
        empty: 'Job list is empty.',
      },
      download: {
        added: 'Job added to queue.',
      },
      generate: {
        added: 'Generate job added to queue.',
      },
      start: {
        success: 'Job was started.',
      },
      stop: {
        success: 'Job was stopped.',
      },
      up: {
        success: 'Job was moved up in queue.',
        failed: 'Job can’t be moved up in queue.',
      },
      down: {
        success: 'Job was moved down in queue.',
        failed: 'Job can’t be moved down in queue.',
      },
      delete: {
        success: 'Job was deleted from queue.',
        failed: 'Job can’t be deleted from queue.',
      },
      queue: {
        job_not_found: 'Can’t find job in queue by ID. Skip.',
      },
      validation: {
        body_invalid: 'Invalid request body. Skip add job to queue.',
        download_invalid: 'Download config is invalid. Skip add job to queue.',
        polygon_invalid: 'Polygon points are invalid. Skip add job to queue.',
        custom_network_invalid: 'customNetworkConfig must be boolean.',
        network_invalid: 'Network config is invalid. Skip add job to queue.',
        map_handler_missing: 'Can’t find map handler by map ID. Skip.',
        generate_id_invalid: 'Invalid generate job ID. Skip add job to queue.',
        map_id_invalid: 'Invalid map ID. Skip add job to queue.',
        zoom_empty: 'Zooms list is empty.',
        zoom_invalid: 'Zooms list contains invalid values.',
        from_zoom_invalid: 'Invalid base zoom value.',
        generate_flags_invalid: 'Generate flags are invalid. Skip add job to queue.',
        generate_zoom_relation_invalid: 'Generated zooms must be less than base zoom.',
      },
    },
    core: {
      default: {
        updated: 'Default config was updated.',
        updated_with_save_warning: 'Default config was updated, but saving finished with warnings.',
        api_keys: {
          map_id_read_failed: 'Can’t read map ID from request.',
          map_id_missing: 'Map ID is missing in maps list. Please check map ID.',
        },
      },
      mode: {
        updated: 'Network mode was updated.',
        updated_with_save_warning: 'Network mode was changed, but saving finished with warnings.',
      },
      map_storage: {
        map_id_missing: 'Map ID is missing.',
        path_missing: 'Storage path is missing.',
        path_invalid: 'Selected path is invalid or not a folder.',
        update_failed: 'Unable to update map storage path.',
        updated: 'Map storage path was updated.',
      },
    },
    map: {
      cached: {
        poi_id_invalid: 'Can’t read POI ID. Abort tile calculation.',
        zoom_invalid: 'Error reading zoom value. Abort tile calculation.',
        polygon_invalid: 'Polygon is invalid. Abort tile calculation.',
        map_handler_missing: 'Can’t get map handler by map ID. Abort tile calculation.',
        poi_not_found: 'Can’t find POI in DB. Abort tile calculation.',
        poi_not_polygon: 'Abort tile calculation. POI type is not Polygon.',
        build_started: 'Cached map building started. Wait for result.',
        build_canceled: 'Cached map building canceled.',
        cleaned: 'Tile cached map was cleaned from memory.',
      },
    },
    poi: {
      category: {
        list_empty: 'Category list is empty.',
        add: {
          success: 'Category was inserted in DB.',
          failed: 'Error adding category to DB.',
        },
        update: {
          success: 'Category was updated in DB.',
          failed: 'Error updating category in DB.',
        },
        delete: {
          success: 'Category was deleted from DB.',
          failed: 'Error deleting category from DB.',
        },
      },
      info: {
        not_found: 'No data about POI in DB.',
      },
      update: {
        success: 'POI was updated.',
        failed: 'Error updating POI.',
        empty_data: 'Empty POI data. Skip update.',
        exception: 'Unexpected error while updating POI.',
        exception_unknown: 'Unknown error while updating POI.',
      },
      list: {
        category_empty: 'Category is empty.',
      },
      delete: {
        success: 'POI was deleted from map.',
        failed: 'Error deleting POI from DB.',
        id_empty: 'POI ID is empty. Skip.',
      },
      add: {
        success: 'POI was added to DB.',
        failed: 'Error adding POI to DB.',
        empty_data: 'Empty data sent to server.',
        exception: 'Unexpected error while adding POI.',
        exception_unknown: 'Unknown error while adding POI.',
      },
      mark_add: {
        name_invalid: 'Can’t read Name value. Skip Add Mark.',
        category_id_invalid: 'Can’t read Category ID value. Skip Add Mark.',
        coords_invalid: 'Can’t read LNG or LAT value. Skip Add Mark.',
        success: 'Mark was added to DB.',
        failed: 'Error adding Mark to DB.',
      },
    },
  },
  toast: {
    storage: {
      updated: 'Storage path updated.',
      save_failed: 'Unable to save map storage path.',
    },
    api_key: {
      updated: 'API key updated.',
      save_failed: 'Unable to save API key.',
      required: 'This map/layer requires an API key. Please click the key icon and add a valid API key before activating it.',
    },
    poi_backup: {
      export_done: 'POI backup was exported.',
      import_done: 'POI backup was imported.',
      invalid_file: 'Backup file is invalid.',
    },
  },
  menu: {
    maps: 'Maps',
    layers: 'Layers',
    view: {
      root: 'View',
      dark_mode: 'Dark mode',
      map_mode: 'Globe mode',
      tile_grid: 'Tile Grid',
      clear_tile_grid: 'Remove Tile Grid',
      poi_manager: 'POI Manager',
      gps_info: 'GPS info',
      job_manager: 'Job Manager',
      poi_manager_actions: {
        create: 'Create folder',
        rename: 'Rename folder',
        move: 'Move folder',
        delete: 'Delete folder',
        delete_title: 'Delete?',
        delete_confirm: 'Delete folder "{name}"? Child folders and POIs will be moved to parent.',
        delete_poi_confirm: 'Delete POI "{name}"?',
        root: 'Root',
      },
    },
    draw: {
      root: 'Draw',
      point: 'Point',
      polyline: 'Polyline',
      polygon: 'Polygon',
      tile_square: 'Tile square',
      controls: {
        save: 'Save',
        delete: 'Delete',
        cancel: 'Cancel',
      },
      context: {
        properties: 'Properties...',
        move: 'Move',
        edit: 'Edit',
        delete: 'Delete',
        download: 'Download...',
        cached_map: 'Cached map...',
      },
      measure: {
        title: 'Measure',
        name: 'Name',
        total: 'Total',
        area: 'Area',
      },
    },
    gps: {
      root: 'GPS',
      service: 'GPS service',
      start: 'Start',
      options: 'Options...',
      route: {
        menu: 'Route',
        new: 'Start new route...',
        record: 'Record',
        show: 'Show on map',
        sample_time: 'Sample time',
        distance_go: 'Distance to go...',
        from_file: 'Load route from file...',
      },
      history: {
        menu: 'History',
        clean: 'Clean history',
      },
      follow: 'Follow GPS Position',
      center: 'Center on GPS Position',
      add_marker: 'Add marker at GPS Position',
    },
    file: {
      root: 'File',
      preferences: {
        root: 'Preferences',
        language: 'Language',
        backup: {
          root: 'Bakup',
          export: 'Export',
          import: 'Import...',
        },
        network_mode: {
          root: 'Network Mode',
          enable: 'Enable',
          disable: 'Disable',
          force: 'Force',
        },
        gb: 'English',
        ru: 'Russian',
      },
      forceReload: 'Force reload map',
      quit: 'Quit',
    },
    about: {
      root: 'About',
      help: 'Help',
      about: 'About',
    },
  },
  txt: {
    job: {
      size: 'Size',
      tiles: 'Tiles',
      ese: 'E/S/E',
      time: 'Time',
      eta: 'ETA',
      empty: 'No active jobs.',
      actions: {
        up: 'Up',
        delete: 'Delete',
        down: 'Down',
      },
    },
    cached_map: {
      title: 'Cached map progress',
      progress: 'Checked {checked} of {total}',
      hide: 'Hide',
    },
    gps: {
      type: {
        label: 'GPS Type',
        tcp: 'TCP',
        usb: 'USB',
        httpFOS: 'HTTP FOS',
      },
      sample_time: 'Enter GPS sample time, sec:',
      info: {
        distance_run: 'Distance run',
        distance_to_go: 'Distance to go',
        time_to_go: 'Time to go',
        speed: 'Speed',
        course: 'Course',
        distance_units: {
          meter: 'm',
          kilometer: 'km',
          mile: 'mi',
          nmile: 'nmi',
          yard: 'yd',
          foot: 'ft',
        },
        speed_units: {
          meter: 'm/h',
          kilometer: 'km/h',
          mile: 'mi/h',
          nmile: 'nmi/h',
          yard: 'yd/h',
          foot: 'ft/h',
        },
      },
      started: 'GPS Service started.',
      stopped: 'GPS Service stopped.',
      enable_recording: 'Enable recording route',
      disable_recording: 'Disable recording route',
      new_route_started: 'New route started.',
      sample_time_updated: 'GPS sample time updated.',
      error: {
        start: 'Error to start GPS Service, check settings.',
        stop: 'Error to stop GPS Service.',
        disable_recording: 'Error to disable recording route.',
        enable_recording: 'Error to enable recording route.',
        new_route: 'Error to start new route.',
        invalid_route_name: 'Error: Route name is too short.',
        empty_route_list: 'No routes in history.',
        sample_time_update: 'Error to update GPS route sample time.',
        invalid_sample_time: 'Cant read time value. Skip.',
        route_not_found: 'Cant find route data in DB.',
        no_last_point: 'Cant get last route point. Result is empty now.',
      },
    },
    preLoader: 'Awaiting server connection...',
    initializing: 'Initializing...',
    wait_exiting_app: 'Please wait, exiting app...',
  },
  dialog: {
    actions: {
      ok: 'OK',
      cancel: 'Cancel',
      close: 'Close',
    },
    cached_map: {
      main: {
        title: 'Tiles cached map',
        map: 'Map',
        zoom: 'Zoom',
      },
    },
    gps: {
      config: {
        title: 'GPS Settings',
        host: 'Host',
        port: 'Port',
        device: 'Device',
      },
      route_from_file: {
        title: 'Route from file',
        descr: 'Select route file',
        label: 'Route file',
        hint: 'CSV/TXT in GPS route format',
      },
      distance_to_go: {
        title: 'Distance to destination:',
        descr: 'Enter distance to destination',
        units: 'Units',
        square_units: 'Square measurements',
      },
      route_new_name: {
        title: 'New route name',
        descr: 'Enter name for new route. It will be used in history list.',
      },
    },
    job: {
      main: {
        title: 'Download tiles',
        tabs: {
          download: 'Job',
          network: 'Network',
        },
        map: 'Map',
        zoom: 'Zoom',
        random_download: 'Random download mode',
        overwrite_old_tiles: 'Overwrite old tiles',
        overwrite_different_tiles: 'Overwrite old tiles only if different',
        overwrite_before_date: 'Overwrite tiles before date',
        save_empty_tiles: 'Save empty tiles',
        overwrite_empty_tiles: 'Overwrite empty tiles',
        custom_network: 'Custom network settings',
        delay: 'Delay (ms)',
        timeout: 'Timeout (ms)',
        agent: 'User-Agent',
        ban_time_mode: 'Ban time mode',
        proxy_custom: 'Use proxy',
        proxy_protocol: 'Proxy protocol',
        proxy_host: 'Proxy host',
        proxy_port: 'Proxy port',
        proxy_auth: 'Proxy auth required',
        proxy_user: 'Proxy username',
        proxy_password: 'Proxy password',
      },
    },
    api_key: {
      title: 'API key: {name}',
      label: 'API key',
    },
    filesystem_tree: {
      title: 'Storage folder: {name}',
      root: 'Computer',
      create: {
        title: 'Create folder',
        message: 'Folder name',
      },
      rename: {
        title: 'Rename folder',
        message: 'New folder name',
      },
      errors: {
        read_folder: 'Unable to read folder.',
        create_folder: 'Unable to create folder.',
        rename_folder: 'Unable to rename folder.',
        read_server_folder: 'Unable to read server folder.',
        select_folder_to_rename: 'Select folder to rename.',
      },
    },
    poi: {
      backup: {
        import: {
          title: 'Import POI backup',
          file_label: 'Backup file',
          hint: 'Select .mpb or .json backup file',
        },
        conflict: {
          title: 'Rewrite POI?',
          message: 'POI "{name}" already exists. Rewrite POI?',
          apply_for_all: 'Apply for all other POI',
          skip: 'Skip',
          rewrite: 'Rewrite',
        },
      },
      properties: {
        title: 'POI Properties',
        color: 'Color',
        width: 'Width',
        fill_color: 'Fill color',
        fill_opacity: 'Fill opacity',
      },
    },
    category: {
      properties: {
        title: 'Category Properties',
      },
    },
    about: {
      title: 'About Maptorium',
      version: 'Version {version}',
      description: 'Offline map tile browser, downloader and GPS route manager.',
      author: 'Author: {author}',
      engine: 'Map engine: {engine}',
    },
    help: {
      title: 'How to use Maptorium',
      intro:
        'Maptorium lets you browse, download and manage offline map tiles from multiple providers, alongside GPS tracking and POI tools.',
      data_disclaimer:
        'Map data and tiles are provided by third-party map services (Mapbox, Google, OpenStreetMap, ArcGIS, Yandex and others). These sources are not part of Maptorium, and their availability, accuracy and terms of use are outside our control.',
      sections: {
        maps: {
          title: 'Maps',
          text: 'Use the Maps menu to switch the active base map. Providers marked with a key icon require an API key — click the key icon next to the map name and add a valid key before the map can be activated.',
        },
        layers: {
          title: 'Layers',
          text: 'Use the Layers menu to toggle overlay layers on top of the base map. Overlays can be freely combined with any base map, and some may also require an API key.',
        },
        formats: {
          title: 'Map & layer types',
          text: 'Each item in the Maps and Layers menus shows its format in parentheses: V for vector tiles, R for raster tiles, and DEM for elevation/terrain data.',
        },
        draw: {
          title: 'Drawing',
          text: 'The Draw menu lets you place points, polylines, polygons or a tile-download square directly on the map for measuring, marking, or selecting an area to work with.',
        },
        gps: {
          title: 'GPS',
          text: 'The GPS menu connects to a GPS device, records and displays routes, and can center or follow the map on your current GPS position.',
        },
        view: {
          title: 'View',
          text: 'The View menu toggles dark mode, globe mode, the POI manager, the GPS info panel, the job manager, and the tile grid overlay.',
        },
        downloads: {
          title: 'Downloading tiles',
          text: 'Draw a tile square over the area you need, then choose "Download..." to queue a tile download job. Progress can be tracked in the Job Manager.',
        },
      },
      question: 'Still have a question? Contact the developer at {email}.',
    },
  },
  distance: {
    units: {
      meter: 'meters',
      kilometer: 'kilometers',
      mile: 'miles',
      nmile: 'nautical miles',
      yard: 'yards',
      foot: 'feet',
    },
    square_units: {
      hectare: 'hectares',
      decare: 'decares',
      are: 'ares',
    },
  },
};
