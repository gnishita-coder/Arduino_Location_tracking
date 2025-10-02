import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Alert,
} from 'react-native';
import * as Location from 'expo-location';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PermissionScreen = ({ navigation }) => {
  const [modalVisible, setModalVisible] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const checkPermission = async () => {
      // Force-show the modal every time for testing (disable in production)
      await AsyncStorage.removeItem('bgPermissionAsked');

      const asked = await AsyncStorage.getItem('bgPermissionAsked');
      console.log('Permission previously asked:', asked);

      if (!asked) {
        setModalVisible(true);
        setIsSpeaking(true);
        Speech.speak(
          'To help guide you even when the app is closed, we need background location access. Please tap Allow All the Time on the next screen.',
          {
            onDone: () => {
              setIsSpeaking(false);
              console.log('TTS completed');
            },
          }
        );
      } else {
        navigation.replace('MainTabs');
      }
    };

    setTimeout(checkPermission, 1000);
  }, []);

  const requestLocationPermissions = async () => {
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      if (fg.status !== 'granted') {
        Alert.alert('Permission Needed', 'Foreground location is required.');
        return false;
      }

      if (Platform.OS === 'android') {
        const bg = await Location.requestBackgroundPermissionsAsync();
        if (bg.status !== 'granted') {
          Alert.alert(
            'Important',
            'Please choose "Allow all the time" on the next screen to continue.'
          );
          return false;
        }
      }

      return true;
    } catch (err) {
      console.error('Location permission error:', err);
      return false;
    }
  };

  const handleAllow = async () => {
    setIsLoading(true);
    const granted = await requestLocationPermissions();
    if (granted) {
      await AsyncStorage.setItem('bgPermissionAsked', 'true');
      navigation.replace('MainTabs');
    }
    setIsLoading(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <Modal transparent visible={modalVisible} animationType="fade">
        <View style={styles.modalBg}>
          <View style={styles.modalBox}>
            <Text style={styles.title}>Location Access Required</Text>
            <Text style={styles.body}>
              To provide you with accurate and uninterrupted location-based services, we need access to your location even when the app is in the background. 
            </Text>
            <TouchableOpacity
              style={[styles.button, isSpeaking && styles.disabled]}
              onPress={handleAllow}
              disabled={isSpeaking || isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.buttonText}>Give Permission</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default PermissionScreen;

const styles = StyleSheet.create({
  modalBg: {
    flex: 1,
    backgroundColor: '#00000099',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBox: {
    width: '85%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 25,
    elevation: 10,
  },
  title: { fontSize: 20, fontWeight: 'bold', marginBottom: 10 },
  body: { fontSize: 16, marginBottom: 15 },
  button: {
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  disabled: { backgroundColor: '#aaa' },
  buttonText: { color: '#fff', fontWeight: 'bold' },
});
 