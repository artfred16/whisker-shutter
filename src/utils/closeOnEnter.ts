import type { TextInputProps } from 'react-native';

/** Phones close the keyboard on their own. Only the web version needs this. */
export const closeOnEnter: TextInputProps['onKeyPress'] = undefined;
