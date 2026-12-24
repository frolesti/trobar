import React, { useEffect } from 'react';
import { View, Image, Platform } from 'react-native';
import Text from '../../components/AppText';
import { StackNavigationProp } from '@react-navigation/stack';
import { useAuth } from '../../context/AuthContext';
import styles from './StartupScreen.styles';
import { RootStackParamList } from '../../navigation/AppNavigator';

type Props = {
  navigation: StackNavigationProp<RootStackParamList, 'Startup'>;
};

const StartupScreen = ({ navigation }: Props) => {
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    const timer = setTimeout(() => {
      if (user?.role === 'bar_owner') {
        navigation.replace('BarDashboard');
      } else {
        navigation.replace('Map');
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [isLoading, user, navigation]);

  return (
    <View style={styles.container}>
      <View style={styles.logoContainer}>
        <Image
          source={Platform.OS === 'web'
            ? require('../../../../assets/app/img/logo/logo-nav.jpg')
            : require('../../../../assets/app/img/logo/mascot-head-cream.png')}
          style={styles.logo}
          resizeMode={Platform.OS === 'web' ? 'cover' : 'contain'}
        />
        <Image
          source={Platform.OS === 'web'
            ? require('../../../../assets/web/logos/wordmark-cream.png')
            : require('../../../../assets/app/img/logo/wordmark-circle-cream.png')}
          style={[styles.wordmark, Platform.OS !== 'web' && styles.circularWordmark]}
          resizeMode="contain"
          accessibilityLabel="troBar"
        />
        <Text style={styles.eyebrow}>Benvingut</Text>
      </View>
      <Text style={styles.copyright}>© FROLESTI</Text>
    </View>
  );
};

export default StartupScreen;
