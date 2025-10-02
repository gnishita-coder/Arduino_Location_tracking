import React, { useRef, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Animated,
  Easing,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import * as Speech from 'expo-speech';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';

const LOCATIONS = [
  'Karma Complex',
  'Sabarmati Ashram',
  '4th floor',
  'Parking Area',
  'Parimal Garden',
];

const HomeScreen = () => {
  const [speakingIndex, setSpeakingIndex] = useState(-1);
  const [modalVisible, setModalVisible] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);

  const scaleAnimations = useRef(LOCATIONS.map(() => new Animated.Value(1))).current;

  useEffect(() => {
    const checkAndRequestPermission = async () => {
      const alreadyAsked = await AsyncStorage.getItem('bgPermissionAsked');

      if (!alreadyAsked) {
        setModalVisible(true);
        const ttsMessage =
          'To work properly in the background, we need your location access all the time. Please tap allow all the time on the next screen.';
        setIsSpeaking(true);
        Speech.speak(ttsMessage, {
          onDone: () => setIsSpeaking(false),
        });
      } else {
        setPermissionGranted(true);
      }
    };

    const timeout = setTimeout(checkAndRequestPermission, 800);
    return () => clearTimeout(timeout);
  }, []);

  const handleAllow = async () => {
    setIsLoading(false);
    setPermissionGranted(true);
    return;
    setIsLoading(true);
    const granted = await requestLocationPermissions();
    if (granted) {
      await AsyncStorage.setItem('bgPermissionAsked', 'true');
     
    }
    
  };

  // 🟡 Play TTS for location list after permission
  useEffect(() => {
    if (!permissionGranted) return;

    let i = 0;

    const speakNext = () => {
      if (i < LOCATIONS.length) {
        speakItem(LOCATIONS[i], i);
        i++;
        setTimeout(speakNext, 2500);
      }
    };

    speakNext();
  }, [permissionGranted]);

  const speakItem = (item, index) => {
    setSpeakingIndex(index);
    animateScale(index);
    Speech.speak(item, {
      onDone: () => {
        setSpeakingIndex(-1);
        resetScale(index);
      },
    });
  };

  const animateScale = (index) => {
    Animated.sequence([
      Animated.timing(scaleAnimations[index], {
        toValue: 1.1,
        duration: 200,
        useNativeDriver: true,
        easing: Easing.out(Easing.ease),
      }),
      Animated.timing(scaleAnimations[index], {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
        easing: Easing.out(Easing.ease),
      }),
    ]).start();
  };

  const resetScale = (index) => {
    Animated.timing(scaleAnimations[index], {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();
  };

  const renderItem = ({ item, index }) => (
    <Animated.View
      style={[
        styles.card,
        {
          transform: [{ scale: scaleAnimations[index] }],
          borderColor: speakingIndex === index ? '#007AFF' : '#ccc',
        },
      ]}
    >
      <View style={styles.cardContent}>
        <Ionicons name="location-outline" size={24} color="#FF5733" style={styles.icon} />
        <Text style={styles.cardText}>{item}</Text>
      </View>
    </Animated.View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Destinations List</Text>

      {permissionGranted ? (
        <FlatList
          data={LOCATIONS}
          renderItem={renderItem}
          keyExtractor={(item, index) => index.toString()}
          contentContainerStyle={styles.list}
        />
      ) : (
        <Text style={styles.waitingText}>Waiting for location permission...</Text>
      )}

      {/* 🔐 Location Permission Modal */}
   
    </View>
  );
};

export default HomeScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F4F4',
    paddingTop: 60,
  },
  heading: {
    fontSize: 22,
    textAlign: 'center',
    fontWeight: 'bold',
    marginBottom: 20,
  },
  waitingText: {
    fontSize: 16,
    textAlign: 'center',
    marginTop: 50,
    color: '#888',
  },
  list: {
    paddingHorizontal: 20,
  },
  card: {
    backgroundColor: '#fff',
    borderWidth: 2,
    padding: 20,
    marginVertical: 10,
    borderRadius: 12,
    elevation: 5,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowOffset: { width: 2, height: 2 },
    shadowRadius: 5,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    marginRight: 10,
  },
  cardText: {
    fontSize: 18,
  },
  modalBackground: {
    flex: 1,
    backgroundColor: '#00000099',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBox: {
    width: '85%',
    backgroundColor: '#fff',
    padding: 25,
    borderRadius: 12,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  modalBody: {
    fontSize: 16,
    marginBottom: 20,
    color: '#444',
  },
  modalButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: '#aaa',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
