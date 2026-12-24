import React from 'react';
import { NavigationContainer, DefaultTheme, useNavigationContainerRef } from '@react-navigation/native';
import { TutorialProvider } from '../context/TutorialContext';
import { EDITORIAL } from '../theme/editorialTheme';
import { createStackNavigator, CardStyleInterpolators } from '@react-navigation/stack';
import StartupScreen from '../screens/Startup/StartupScreen';
import MapScreen from '../screens/Map/MapScreen';
import MatchesScreen from '../screens/Matches/MatchesScreen';
import LoginModal from '../screens/LoginModal/LoginModal';
import ProfileScreen from '../screens/Profile/ProfileScreen';
import ReportBarScreen from '../screens/ReportBar/ReportBarScreen';
import { OSMBar } from '../services/osmService';
import { TermsOfService } from '../screens/Legal/TermsOfService';
import { PrivacyPolicy } from '../screens/Legal/PrivacyPolicy';
import NotFoundScreen from '../screens/NotFound/NotFoundScreen';
import BarDashboardScreen from '../screens/BarDashboard/BarDashboardScreen';
import ContactScreen from '../screens/Contact/ContactScreen';
import AdminScreen from '../screens/Admin/AdminScreen';

// Definir la llista de paràmetres del stack principal
export type RootStackParamList = {
  Startup: undefined;
  Map: { matchId?: string; refresh?: number } | undefined;
  Matches: undefined;
  Login: undefined;
  Profile: undefined;
  Admin: undefined;
  Contact: { bar: { id: string; name: string } } | undefined;
  BarDashboard: { tab?: 'profile' | 'settings' } | undefined;
  ReportBar: { osmBar: OSMBar };
  TermsOfService: undefined;
  PrivacyPolicy: undefined;
  NotFound: undefined;
};

const Stack = createStackNavigator<RootStackParamList>();

// Configuració de linking per forçar el títol a 'troBar'
const linking = {
  prefixes: [],
  config: {
    screens: {
      Startup: '',
      Map: 'map',
      Matches: 'matches',
      Login: 'login',
      Profile: 'profile',
      Admin: 'administracio',
      Contact: 'contacte',
      BarDashboard: 'bar-dashboard',
      TermsOfService: 'terms',
      PrivacyPolicy: 'privacy',
      
      ReportBar: 'report',

      // Qualsevol ruta desconeguda → redirigeix a Startup (inici)
      NotFound: '*',
    },
  },
  documentTitle: {
    enabled: false, // Desactivar completament la gestió de títols de React Navigation
  },
};

export default function AppNavigator() {
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const [currentRoute, setCurrentRoute] = React.useState<string>();
  return (
    <NavigationContainer ref={navigationRef} onReady={() => setCurrentRoute(navigationRef.getCurrentRoute()?.name)}
      onStateChange={() => setCurrentRoute(navigationRef.getCurrentRoute()?.name)}
      linking={linking} theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: EDITORIAL.grana, background: EDITORIAL.background, card: EDITORIAL.background, text: EDITORIAL.onBackground, border: EDITORIAL.borderOnBackground, notification: EDITORIAL.grana } }}>
      <TutorialProvider navigation={navigationRef} route={currentRoute}>
      <Stack.Navigator 
        initialRouteName="Startup"
        screenOptions={{
          headerShown: false,
          title: 'troBar', // Títol per defecte per a totes les pantalles
          cardStyle: { backgroundColor: EDITORIAL.background },
          animation: 'slide_from_right',
          // Això assegura que l'animació de lliscament lateral funcioni també a web
          cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
        }}
      >
        <Stack.Screen name="Startup" component={StartupScreen} options={{ title: 'troBar' }} />
        <Stack.Screen name="Map" component={MapScreen} options={{ title: 'troBar', gestureEnabled: false }} />
        <Stack.Screen 
          name="Matches" 
          component={MatchesScreen} 
          options={{ 
            title: 'troBar',
            // Quan naveguem cap a Matches, lliscar des de l'esquerra (com si estigués a l'esquerra)
            gestureDirection: 'horizontal-inverted',
            animation: 'slide_from_left',
            cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS
          }} 
        />
        <Stack.Screen 
          name="Profile" 
          component={ProfileScreen} 
          options={{ title: 'troBar' }}
        />
        <Stack.Screen name="Contact" component={ContactScreen} getId={({ params }) => params?.bar?.id ?? 'general'} options={{ title: 'troBar - Contacte' }} />
        <Stack.Screen name="Admin" component={AdminScreen} options={{ title: 'troBar - Administració' }} />
        <Stack.Screen 
          name="BarDashboard" 
          component={BarDashboardScreen} 
          options={{ title: 'troBar - Panell del bar' }}
        />

        <Stack.Screen name="ReportBar" component={ReportBarScreen} options={{ title: 'bar', presentation: 'transparentModal', animation: 'none', headerShown: false, gestureEnabled: false, cardStyle: { backgroundColor: 'transparent' } }} />
        
        <Stack.Screen 
          name="Login" 
          component={LoginModal} 
          options={{ title: 'troBar' }}
        />
        
        <Stack.Screen 
          name="TermsOfService" 
          component={TermsOfService} 
          options={{ title: 'Termes del Servei' }}
        />
        <Stack.Screen 
          name="PrivacyPolicy" 
          component={PrivacyPolicy} 
          options={{ title: 'Política de Privacitat' }}
        />
        <Stack.Screen 
          name="NotFound" 
          component={NotFoundScreen} 
          options={{ title: 'troBar' }}
        />
      </Stack.Navigator>
      </TutorialProvider>
    </NavigationContainer>
  );
}
