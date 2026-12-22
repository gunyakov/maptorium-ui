declare global {
  interface MaplibreInspectOptions {
    showInspectMap?: boolean;
    showInspectButton?: boolean;
    showMapPopup?: boolean;
    showMapPopupOnHover?: boolean;
    showInspectMapPopup?: boolean;
    showInspectMapPopupOnHover?: boolean;
    backgroundColor?: string;
    popup?: maplibregl.Popup;
    selectThreshold?: number;
    toggleCallback?: (showInspectMap: boolean) => void;
    // Dictionary of sourceId -> vector layer ids. Passing this disables the
    // plugin's own auto-detection, which only works for vector sources
    // declared with a TileJSON `url` - this app's vector sources use a raw
    // `tiles` array instead, so auto-detection never finds anything to color.
    sources?: Record<string, Array<string>>;
  }

  interface MaplibreInspectInstance extends maplibregl.IControl {
    toggleInspector(): void;
    _showInspectMap: boolean;
    sources: Record<string, Array<string>>;
  }

  interface MaplibreInspectConstructor {
    new (options?: MaplibreInspectOptions): MaplibreInspectInstance;
  }

  const MaplibreInspect: MaplibreInspectConstructor;

  interface Window {
    MaplibreInspect: MaplibreInspectConstructor;
  }
}

export {};
