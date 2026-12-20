// Solo la versión: el import con nombre deja que el build descarte el resto
// de package.json (md 102 §3.6). En Electron es la misma que app.getVersion(),
// porque electron-builder también la toma de package.json.
import { version } from '../../../package.json';

export const APP_VERSION: string = version;
