import type { NativeStackScreenProps } from '@react-navigation/native-stack';

/** When `studio` is true the tool edits the Studio session image and commits back to it. */
export type ToolParams = { studio?: boolean } | undefined;

export type RootStackParamList = {
  Home: undefined;
  /** `welcome`: first-launch mode (no header, Start button). */
  About: { welcome?: boolean } | undefined;
  Projects: undefined;
  /** Open a saved project by id, or start fresh when omitted. */
  Studio: { projectId?: string } | undefined;
  Convert: ToolParams;
  Crop: ToolParams;
  Color: ToolParams;
  Retouch: ToolParams;
  Watermark: ToolParams;
};

export type ScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
