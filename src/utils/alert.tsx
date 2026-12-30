// Stays .tsx like alert.web.tsx: Metro picks a plain .ts file over a .web.tsx one.
import { Alert as SystemAlert, Platform, type AlertButton } from 'react-native';
import { showDialog } from '../components/DialogHost';

/** Android's own dialog keeps the first 3 buttons and drops the rest, so longer ones use the app's. */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    if (Platform.OS === 'android' && (buttons?.length ?? 0) > 3) showDialog(title, message, buttons);
    else SystemAlert.alert(title, message, buttons);
  },
};
