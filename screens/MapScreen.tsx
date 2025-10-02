import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as Speech from "expo-speech";
import * as TaskManager from "expo-task-manager";
import Constants from "expo-constants";
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Alert,
  Button,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
  Platform,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { useNavigation } from '@react-navigation/native';


type Coords = Location.LocationObjectCoords;

const LOCATION_TASK_NAME = "background-location-task";
const ARDUINO_IP = "192.168.2.23";

let destinationGlobal: Coords | null = null;
let hasNotifiedGlobal = false;

// Background location task (used in background mode)
TaskManager.defineTask(LOCATION_TASK_NAME, ({ data, error }) => {
  if (error) return console.error(error);
  if (!data || !destinationGlobal || hasNotifiedGlobal) return;

  const { latitude, longitude } = data.locations[0].coords;
  const latDiff = Math.abs(destinationGlobal.latitude - latitude);
  const lonDiff = Math.abs(destinationGlobal.longitude - longitude);
  const tolerance = 0.00005; // ~5m

  if (latDiff < tolerance && lonDiff < tolerance) {
    hasNotifiedGlobal = true;
    Vibration.vibrate([500, 1000, 500]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Speech.speak("You have reached near your destination.");
  }
});

export default function MapScreen() {
  const [destination, setDestination] = useState<Coords | null>(null);
  const [destinations, setDestinations] = useState<Coords[]>([]);
  const [currentLocation, setCurrentLocation] = useState<Coords | null>(null);
  const [selectedMapLocation, setSelectedMapLocation] = useState<Coords | null>(null);
  const [hasNotified, setHasNotified] = useState(false);
  const [uwbData, setUwbData] = useState<any | null>(null);
  const [reachedDestination, setReachedDestination] = useState(false);

  const watchRef = useRef<Location.LocationSubscription | null>(null);
  const mapRef = useRef<MapView | null>(null);
  let fetchingUwb = false;
  const navigation = useNavigation();

  // ✅ Only sends destination to Arduino
  const sendDestinationToArduino = async (lat: number, lon: number) => {
    try {
      await fetch(`http://${ARDUINO_IP}/setDestination?lat=${lat}&lon=${lon}`);
      Alert.alert("📡 Destination sent to Arduino");
    } catch (err) {
      console.error("Error sending destination:", err);
    }
  };

  // Fetch UWB distance (from Arduino)
  const fetchUwbData = async () => {
    if (fetchingUwb) return;
    fetchingUwb = true;
    try {
      const res = await fetch(`http://${ARDUINO_IP}/`);
      const data = await res.json();
      setUwbData(data);
      if (data.distance_cm !== -1 && data.distance_cm < 50 && !reachedDestination) {
        setReachedDestination(true);
        triggerFeedback();
      }
    } catch (err) {
      console.error("Error fetching UWB data:", err);
    } finally {
      fetchingUwb = false;
    }
  };

  // UWB polling every 2s
  useEffect(() => {
    const interval = setInterval(() => {
      if (reachedDestination || !destination) return clearInterval(interval);
      fetchUwbData();
    }, 2000);
    return () => clearInterval(interval);
  }, [destination, reachedDestination]);

  // Request initial location
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission denied");
        return;
      }
      const loc = await Location.getCurrentPositionAsync({});
      setCurrentLocation(loc.coords);
    })();
  }, []);

  const getLocation = async (): Promise<Coords> => {
    const loc = await Location.getCurrentPositionAsync({});
    return loc.coords;
  };

  // Set destination
  const handleSetDestination = () => {
    Alert.alert("Choose Destination Method", "How do you want to set the destination?", [
      {
        text: "📍 From Map",
        onPress: () => Alert.alert('Tap on map then press "Confirm from Map"'),
      },
      {
        text: "📌 Use My Current Location",
        onPress: async () => {
          const coords = await getLocation();
          setDestination(coords);
          setDestinations((prev) => [...prev, coords]);
          setHasNotified(false);
          sendDestinationToArduino(coords.latitude, coords.longitude);
          Alert.alert("Destination set to current location.");
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const handleConfirmFromMap = () => {
    if (!selectedMapLocation) return Alert.alert("Tap on map first.");
    setDestination(selectedMapLocation);
    setDestinations((prev) => [...prev, selectedMapLocation]);
    setHasNotified(false);
    setSelectedMapLocation(null);
    sendDestinationToArduino(selectedMapLocation.latitude, selectedMapLocation.longitude);
    Alert.alert("Destination set from map");
  };

  // Start navigation
  const handleStartNavigation = async () => {
    if (!destination) return Alert.alert("Set a destination first.");
    destinationGlobal = destination;
    hasNotifiedGlobal = false;

    const { status: fg } = await Location.requestForegroundPermissionsAsync();
    if (fg !== "granted") return Alert.alert("Location permission denied");

    const isExpoGo = Constants.appOwnership === "expo";
    if (!isExpoGo) {
      const { status: bg } = await Location.requestBackgroundPermissionsAsync();
      if (bg !== "granted") return Alert.alert("Background location permission denied");

      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.Highest,
        timeInterval: 1000,
        distanceInterval: 1,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: "Location Tracking Active",
          notificationBody: "Tracking your location in background.",
        },
      });
      Alert.alert("Navigation started — Background tracking enabled");
    } else {
      Alert.alert(
        "Expo Go limitation",
        "Background location requires a custom dev client or standalone build. Foreground tracking will continue."
      );
    }
    startWatching();
  };

  // Clear destination
  const handleClear = async () => {
    if (watchRef.current) {
      watchRef.current.remove();
      watchRef.current = null;
    }

    if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    }

    setDestination(null);
    setSelectedMapLocation(null);
    setHasNotified(false);
    setUwbData(null);
    setReachedDestination(false);

    try {
      await fetch(`http://${ARDUINO_IP}/clearDestination`);
    } catch (err) {
      console.error(err);
    }
    Alert.alert("All destination data cleared");
  };

  // Watch position in foreground
  const startWatching = async () => {
    if (watchRef.current) return;

    watchRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 1 },
      (loc) => {
        const { latitude, longitude } = loc.coords;
        setCurrentLocation({ latitude, longitude });

        if (destination && !hasNotified) matchCoordinates(latitude, longitude);

        // ✅ Only now send live location updates
        fetch(`http://${ARDUINO_IP}/updateLocation?lat=${latitude}&lon=${longitude}`)
          .catch(console.error);
      }
    );
  };

  const matchCoordinates = useCallback(
    (lat: number, lon: number) => {
      if (!destination || hasNotified) return;
      const tol = 0.00002; // ~5m
      if (Math.abs(destination.latitude - lat) < tol && Math.abs(destination.longitude - lon) < tol) {
        setHasNotified(true);
        triggerFeedback();
      }
    },
    [destination, hasNotified]
  );

  const triggerFeedback = () => {
    Vibration.vibrate([500, 1000, 500]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Speech.speak("You have reached near your destination.");
  };

  const handleMapPress = (event: any) => {
    const { latitude, longitude } = event.nativeEvent.coordinate;
    setSelectedMapLocation({
      latitude,
      longitude,
      accuracy: 0,
      altitude: 0,
      altitudeAccuracy: 0,
      heading: 0,
      speed: 0,
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.header}>📍 Navigate to Destination</Text>
      <Button title="SET DESTINATION" onPress={handleSetDestination} />
      <View style={{ height: 10 }} />
      <Button title="CONFIRM FROM MAP" onPress={handleConfirmFromMap} />
      <View style={{ height: 10 }} />
      <Button title="START NAVIGATION" onPress={handleStartNavigation} />
      <View style={{ height: 10 }} />
      <Button title="CLEAR ACTIVE DESTINATION" color="red" onPress={handleClear} />

      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          style={styles.map}
          showsUserLocation
          onPress={handleMapPress}
          region={
            currentLocation
              ? {
                  latitude: currentLocation.latitude,
                  longitude: currentLocation.longitude,
                  latitudeDelta: 0.01,
                  longitudeDelta: 0.01,
                }
              : undefined
          }
        >
          {destination && <Marker coordinate={destination} title="Active Destination" pinColor="red" />}
          {selectedMapLocation && <Marker coordinate={selectedMapLocation} title="Selected" pinColor="orange" />}
          {destinations.map((d, i) => (
            <Marker key={i} coordinate={d} title={`Saved #${i + 1}`} pinColor="gray" />
          ))}
        </MapView>
      </View>

      <Text style={styles.info}>
        📍 Current: {currentLocation ? `${currentLocation.latitude.toFixed(5)}, ${currentLocation.longitude.toFixed(5)}` : "Tracking..."}
      </Text>
      <Text style={styles.info}>
        🎯 Destination: {destination ? `${destination.latitude.toFixed(5)}, ${destination.longitude.toFixed(5)}` : "Not Set"}
      </Text>
      <Text style={styles.info}>
        📏 UWB Distance: {uwbData ? `${uwbData.distance_cm.toFixed(1)} cm` : "Loading..."}
      </Text>

      <Text style={styles.subHeader}>🗒 Saved Destinations:</Text>
      <FlatList
        data={destinations}
        keyExtractor={(_, i) => i.toString()}
        renderItem={({ item, index }) => (
          <Button
            title={`#${index + 1}: ${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}`}
            onPress={() => {
              setDestination(item);
              setHasNotified(false);
              mapRef.current?.animateToRegion(
                { latitude: item.latitude, longitude: item.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 },
                1000
              );
              navigation.navigate('MobileData', {destination: item})
              Alert.alert(`Active Destination Set #${index + 1}`);
            }}
          />
        )}
        ListEmptyComponent={<Text style={styles.empty}>No destinations yet.</Text>}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, marginTop: 10, backgroundColor: "#f5f5f5" },
  header: { fontSize: 22, fontWeight: "bold", marginBottom: 10, textAlign: "center" },
  subHeader: { fontSize: 18, fontWeight: "600", marginTop: 20 },
  info: { marginTop: 5, fontSize: 16 },
  empty: { fontStyle: "italic", color: "#888" },
  mapContainer: { marginVertical: 20, borderRadius: 10, overflow: "hidden", height: 250 },
  map: { width: "100%", height: "100%" },
});
