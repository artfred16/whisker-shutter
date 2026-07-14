import { StatusBar } from 'expo-status-bar';
import {
  DarkTheme,
  NavigationContainer,
  type Theme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from './src/theme';
import type { RootStackParamList } from './src/navigation/types';
import { EditorSessionProvider } from './src/editor/EditorSession';
import HomeScreen from './src/screens/HomeScreen';
import StudioScreen from './src/screens/StudioScreen';
import ConvertScreen from './src/screens/ConvertScreen';
import CropScreen from './src/screens/CropScreen';
import ColorScreen from './src/screens/ColorScreen';
import RetouchScreen from './src/screens/RetouchScreen';
import WatermarkScreen from './src/screens/WatermarkScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
  },
};

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <EditorSessionProvider>
          <NavigationContainer theme={navTheme}>
            <Stack.Navigator
              screenOptions={{
                headerStyle: { backgroundColor: colors.surface },
                headerTintColor: colors.text,
                headerTitleStyle: { fontWeight: '700' },
                headerShadowVisible: false,
                contentStyle: { backgroundColor: colors.bg },
              }}
            >
              <Stack.Screen
                name="Home"
                component={HomeScreen}
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="Studio"
                component={StudioScreen}
                options={{ title: 'Studio' }}
              />
              <Stack.Screen
                name="Convert"
                component={ConvertScreen}
                options={{ title: 'Convert & Resize' }}
              />
              <Stack.Screen
                name="Crop"
                component={CropScreen}
                options={{ title: 'Crop & Rotate' }}
              />
              <Stack.Screen
                name="Color"
                component={ColorScreen}
                options={{ title: 'Color & Filters' }}
              />
              <Stack.Screen
                name="Retouch"
                component={RetouchScreen}
                options={{ title: 'Blur & Markup' }}
              />
              <Stack.Screen
                name="Watermark"
                component={WatermarkScreen}
                options={{ title: 'Watermark' }}
              />
            </Stack.Navigator>
          </NavigationContainer>
        </EditorSessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
