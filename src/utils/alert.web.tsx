import { showDialog } from '../components/DialogHost';

/** react-native-web's Alert does nothing, so this one shows the app's own dialog. */
export const Alert = { alert: showDialog };
