// leaflet.heat (and some builds of markercluster) expect a global `L`. Must be imported before those plugins.
import L from 'leaflet';
(window as unknown as { L: typeof L }).L = L;
export default L;
