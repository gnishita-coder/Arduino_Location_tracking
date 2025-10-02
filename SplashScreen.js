import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import LottieView from 'lottie-react-native';

const SplashScreen = ({ navigation }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      navigation.replace('PermissionScreen');
    }, 3000); 

    return () => clearTimeout(timer);
  }, [navigation]); // safe in Snack

  return (
    <View style={styles.container}>
      <LottieView
        source={require('./assets/tracking.json')} // make sure file exists in Snack
        autoPlay
        loop
        style={styles.animation}
      />
      <Text style={styles.text}>Righthere</Text>
    </View>
  );
};

export default SplashScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  animation: {
    width: 300,
    height: 300,
  },
  text: {
    fontSize: 40,
    fontWeight: 'bold',
    marginTop: 20,
  },
});
