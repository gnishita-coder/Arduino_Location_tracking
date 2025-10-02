import React, { useEffect, useState, useRef } from "react";
import { View, Text, StyleSheet, Vibration, Dimensions, Button } from "react-native";
import * as Speech from "expo-speech";
import * as Location from "expo-location";
import MapView, { Marker } from "react-native-maps";
import NetInfo from "@react-native-community/netinfo";
import { useRoute } from '@react-navigation/native';

// Haversine formula to calculate distance between two coordinates
const getDistanceMeters = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
) => {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371000; // meters
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const MobileDataScreen = () => {
  const [distanceUWB, setDistanceUWB] = useState<number | null>(null);
  const [distanceGPS, setDistanceGPS] = useState<number | null>(null);
  const [mobileLocation, setMobileLocation] =
    useState<{ latitude: number; longitude: number } | null>(null);
  const [portentaCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: 23.0129, // replace if Portenta provides GPS
    longitude: 72.5605,
  });

  const lastSpeechTime = useRef(0);
  const lastZone = useRef<string | null>(null);
  const route = useRoute();
  const destination = route.params?.destination;

  // Clear distances handler
  const handleClearDistances = () => {
    setDistanceUWB(null);
    setDistanceGPS(null);
    Vibration.cancel();
    Speech.stop();
  };

  useEffect(() => {
    let ws: WebSocket;
    let reconnectTimeout: NodeJS.Timeout;

    const connectWS = async () => {
      const state = await NetInfo.fetch();
      const wsUrl =
        state.isConnected && state.type === "wifi"
          ? "ws://192.168.1.125:8080"       // local Wi-Fi
          : "wss://ad1536ad41ee.ngrok-free.app"; // Ngrok for mobile data

      ws = new WebSocket(wsUrl);

      ws.onopen = () => console.log("✅ Connected to WebSocket bridge");
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const distance = data.distance_cm;
          setDistanceUWB(distance);
          handleDistanceAlerts(distance);
        } catch (e) {
          console.log("❌ Error parsing WebSocket message", e);
        }
      };
      ws.onerror = (err) => console.log("WebSocket error", err?.message || err);
      ws.onclose = () => {
        console.log("WebSocket closed, reconnecting in 3s...");
        reconnectTimeout = setTimeout(connectWS, 3000);
      };
    };

    connectWS();

    return () => {
      clearTimeout(reconnectTimeout);
      ws?.close();
      Vibration.cancel();
      Speech.stop();
    };
  }, []);

  const handleDistanceAlerts = (distance: number) => {
    Vibration.cancel();

    let zone: string | null = null;
    let text = "";
    let pattern: number[] = [];

    if (distance < 10) {
      zone = "veryClose";
      text = "Less than ten centimeters from device";
      pattern = [500, 500];
      Vibration.vibrate(pattern, true);
    } else if (distance <= 50) {
      zone = "medium";
      text = "Fifty centimeters from device";
      pattern = [300, 200, 300, 200];
      Vibration.vibrate(pattern, false);
    } else if (distance <= 100) {
      zone = "far";
      text = "One meter from device";
      pattern = [300, 200];
      Vibration.vibrate(pattern, false);
    } else {
      zone = null;
    }

    const now = Date.now();
    if (zone && (zone !== lastZone.current || now - lastSpeechTime.current > 3000)) {
      lastZone.current = zone;
      lastSpeechTime.current = now;

      console.log(
        `🗣️ About to speak (zone: ${zone}) | Text: "${text}" | Time: ${new Date().toISOString()}`
      );

      Speech.speak(text, { 
        rate: 0.9,
          language: "en-US",           // specify language
  voice: "com.apple.ttsbundle.Samantha-compact", 
        onStart: () => console.log(`▶️ Speech started for: "${text}"`),
        onDone:  () => console.log(`✅ Speech finished for: "${text}"`),
        onStopped: () => console.log(`⏹️ Speech stopped for: "${text}"`),
        onError: (e) => console.log(`❌ Speech error for: "${text}"`, e)
      });
    }
  };

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;

      await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 1, timeInterval: 1000 },
        (loc) => {
          const coords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
          setMobileLocation(coords);

          if (destination) {
            const gpsDistance = getDistanceMeters(
              coords.latitude,
              coords.longitude,
              destination.latitude,
              destination.longitude
            );
            setDistanceGPS(gpsDistance * 100); // convert to cm
          }
        }
      );
    })();
  }, [destination]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>📡 Distance to Portenta C33 (UWB & GPS)</Text>

      <View style={styles.mapContainer}>
        <MapView
          style={styles.map}
          region={
            mobileLocation
              ? {
                  latitude: mobileLocation.latitude,
                  longitude: mobileLocation.longitude,
                  latitudeDelta: 0.01,
                  longitudeDelta: 0.01,
                }
              : destination
              ? {
                  latitude: destination.latitude,
                  longitude: destination.longitude,
                  latitudeDelta: 0.01,
                  longitudeDelta: 0.01,
                }
              : {
                  latitude: portentaCoords.latitude,
                  longitude: portentaCoords.longitude,
                  latitudeDelta: 0.01,
                  longitudeDelta: 0.01,
                }
          }
        >
          {mobileLocation && <Marker coordinate={mobileLocation} title="📱 Mobile" pinColor="blue" />}
          <Marker coordinate={portentaCoords} title="🤖 Portenta C33" pinColor="red" />
          {destination && <Marker coordinate={destination} title="🎯 Destination" pinColor="green" />}
        </MapView>
      </View>

      <Text style={styles.info}>
        📏 UWB Distance: {distanceUWB !== null ? `${distanceUWB.toFixed(2)} cm` : "Waiting for UWB data..."}
      </Text>
      <Text style={styles.info}>
        📏 GPS Distance: {distanceGPS !== null ? `${distanceGPS.toFixed(2)} cm` : "Calculating GPS distance..."}
      </Text>

      <View style={{ marginVertical: 10 }}>
        <Button title="CLEAR DISTANCES" color="red" onPress={handleClearDistances} />
      </View>
    </View>
  );
};

export default MobileDataScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f4f4f4" },
  title: { fontSize: 22, fontWeight: "700", margin: 10, textAlign: "center" },
  mapContainer: { width: Dimensions.get("window").width, height: 300 },
  map: { flex: 1 },
  info: { fontSize: 16, margin: 10 },
});
