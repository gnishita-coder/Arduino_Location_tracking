const mqtt = require("mqtt");
const WebSocket = require("ws");
 
// ---------- WebSocket Server ----------
const wss = new WebSocket.Server({ port: 8080 }, () => {
  console.log("✅ WebSocket server running on ws://192.168.1.125:8080");
});

 
// ---------- MQTT Connection with Reconnect ----------
function connectMQTT() {
  // Turn off mqtt.js built-in reconnect so we can control retry timing
  const mqttClient = mqtt.connect("mqtt://broker.hivemq.com:1883", {
    reconnectPeriod: 0,
  });
 
  mqttClient.on("connect", () => {
    console.log("✅ Connected to MQTT broker");
    mqttClient.subscribe("portenta/uwb", (err) => {
      if (!err) console.log("Subscribed to topic portenta/uwb ✅");
    });
  });
 
  mqttClient.on("message", (topic, message) => {
    // Forward every MQTT message to all connected WebSocket clients
    const msg = message.toString();
    wss.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(msg);
    });
  });
 
  mqttClient.on("error", (err) => {
    console.error("❌ MQTT error:", err.message);
    mqttClient.end();
  });
 
  mqttClient.on("close", () => {
    console.log("⚠️ MQTT disconnected, retrying in 5s...");
    setTimeout(connectMQTT, 5000); // try again after 5 seconds
  });
}
 
connectMQTT();
 
// ---------- WebSocket Client Events ----------
wss.on("connection", (ws) => {
  console.log("Client connected to WebSocket bridge");
  ws.on("close", () => console.log("WebSocket client disconnected"));
});