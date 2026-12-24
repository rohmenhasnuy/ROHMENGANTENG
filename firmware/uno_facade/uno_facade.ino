/*
 * Arduino Uno Sensor & Actuator Node (Hardware Serial D0/D1 <-> ESP32)
 *
 * Wiring:
 *  - Sensor Cahaya (LDR)  -> A0
 *  - Sensor DHT22         -> D2
 *  - Servo 1              -> D9
 *  - Servo 2              -> D10
 *  - UART ke ESP32        -> D0 (RX) <- ESP32 GPIO17 (TX2)
 *                            D1 (TX) -> ESP32 GPIO16 (RX2)
 *                            GND     -- GND ESP32 (WAJIB!)
 *
 * PENTING:
 *  - Cabut sementara kabel di pin D0 dan D1 SAAT upload kode ke Arduino Uno,
 *    lalu pasang kembali setelah upload selesai.
 *  - Karena D0/D1 dipakai bersama ESP32, tidak ada teks debug di Serial —
 *    hanya baris JSON bersih agar komunikasi ke ESP32 tidak terganggu.
 *
 * Library yang dibutuhkan di Arduino IDE:
 *  - Servo (bawaan)
 *  - DHT sensor library by Adafruit (+ Adafruit Unified Sensor)
 */

#include <DHT.h>
#include <Servo.h>

// ---------- PINOUT ----------
const uint8_t pinLDR    = A0;
const uint8_t pinDHT    = 2;
const uint8_t pinServo1 = 9;
const uint8_t pinServo2 = 10;

#define DHTTYPE DHT22
DHT dht(pinDHT, DHTTYPE);

Servo servo1;
Servo servo2;

// ---------- PENGATURAN SIANG/MALAM & SERVO ----------
const int batasCahaya = 500;
const int histeresis  = 25;  // >525 siang, <475 malam (anti bolak-balik)
const int sudutTutup  = 0;   // 0% (menutup)
const int sudutBuka   = 90;  // 100% (membuka)

// true = saat mode Auto lokal, Servo 2 bergerak cermin (180 - sudut)
const bool MIRROR_SERVO2_AUTO = true;

// ---------- TIMER NON-BLOCKING ----------
const unsigned long INTERVAL_LDR_MS      = 300;   // Baca LDR tiap 300ms
const unsigned long INTERVAL_DHT_MS      = 2000;  // DHT22 aman tiap 2 detik
const unsigned long INTERVAL_TX_MS       = 1000;  // Kirim JSON ke ESP32 tiap 1 detik
const unsigned long SERVO_STEP_MS        = 15;    // Gerak servo halus
const unsigned long SERVO_IDLE_DETACH_MS = 350;   // Detach saat diam agar tenang & hemat arus

unsigned long lastLdrMs       = 0;
unsigned long lastDhtMs       = 0;
unsigned long lastTxMs        = 0;
unsigned long lastServoMs     = 0;
unsigned long lastServoMoveMs = 0;
bool servosAttached           = false;

// ---------- STATE ----------
bool  autoMode   = true;
int   currentS1  = sudutTutup;
int   currentS2  = MIRROR_SERVO2_AUTO ? (180 - sudutTutup) : sudutTutup;
int   targetS1   = currentS1;
int   targetS2   = currentS2;

int   nilaiLDR   = 0;
int   lastLux    = 0;
float lightPct   = 0.0f;
float suhu       = 27.0f;
float kelembapan = 60.0f;
bool  dhtOk      = false;
bool  lastSiang  = false;

String rxBuffer = "";

int clampAngle(int a) {
  if (a < 0) return 0;
  if (a > 180) return 180;
  return a;
}

int readLdrSmoothed() {
  long sum = 0;
  for (int i = 0; i < 6; i++) {
    sum += analogRead(pinLDR);
    delayMicroseconds(150);
  }
  return (int)(sum / 6);
}

// Parser ringan JSON integer/bool dari ESP32
bool extractJsonInt(const String &json, const char *key, int &outVal) {
  String pat = String("\"") + key + "\"";
  int k = json.indexOf(pat);
  if (k < 0) return false;
  int c = json.indexOf(':', k + pat.length());
  if (c < 0) return false;
  int i = c + 1;
  while (i < (int)json.length() && (json[i] == ' ' || json[i] == '\t')) i++;
  if (i >= (int)json.length()) return false;
  if (json.startsWith("true", i)) { outVal = 1; return true; }
  if (json.startsWith("false", i)) { outVal = 0; return true; }
  int start = i;
  if (json[i] == '-') i++;
  bool hasDigit = false;
  while (i < (int)json.length() && json[i] >= '0' && json[i] <= '9') {
    hasDigit = true;
    i++;
  }
  if (!hasDigit) return false;
  outVal = json.substring(start, i).toInt();
  return true;
}

void handleEspCommand(const String &line) {
  int val = 0;
  bool prevAuto = autoMode;
  if (extractJsonInt(line, "auto", val)) {
    autoMode = (val != 0);
  }

  // Saat Manual Mode (auto=0), ikuti penuh sudut slider dari web.
  // Saat Auto Mode ON (auto=1), pakai logika Siang/Malam lokal agar tidak bergetar.
  if (!autoMode) {
    if (extractJsonInt(line, "s1", val)) targetS1 = clampAngle(val);
    if (extractJsonInt(line, "s2", val)) targetS2 = clampAngle(val);
  } else if (!prevAuto && autoMode) {
    int sudut = lastSiang ? sudutBuka : sudutTutup;
    targetS1 = sudut;
    targetS2 = MIRROR_SERVO2_AUTO ? (180 - sudut) : sudut;
  }
}

void readEspSerial() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\r') continue;
    if (c == '\n') {
      rxBuffer.trim();
      if (rxBuffer.length() > 2 && rxBuffer[0] == '{') {
        handleEspCommand(rxBuffer);
      }
      rxBuffer = "";
    } else if (rxBuffer.length() < 96) {
      rxBuffer += c;
    } else {
      rxBuffer = "";
    }
  }
}

void updateServosSmooth() {
  unsigned long now = millis();
  bool needMove = (currentS1 != targetS1) || (currentS2 != targetS2);

  if (needMove) {
    if (!servosAttached) {
      servo1.attach(pinServo1);
      servo2.attach(pinServo2);
      servo1.write(currentS1);
      servo2.write(currentS2);
      servosAttached = true;
    }
    lastServoMoveMs = now;
    if (now - lastServoMs < SERVO_STEP_MS) return;
    lastServoMs = now;

    if (currentS1 != targetS1) {
      currentS1 += (targetS1 > currentS1) ? 1 : -1;
      servo1.write(currentS1);
    }
    if (currentS2 != targetS2) {
      currentS2 += (targetS2 > currentS2) ? 1 : -1;
      servo2.write(currentS2);
    }
  } else if (servosAttached && (now - lastServoMoveMs >= SERVO_IDLE_DETACH_MS)) {
    servo1.detach();
    servo2.detach();
    servosAttached = false;
  }
}

void sendTelemetryToEsp() {
  char buf[144];
  char tStr[10], hStr[10], lStr[10];
  dtostrf(suhu, 4, 1, tStr);
  dtostrf(kelembapan, 4, 1, hStr);
  dtostrf(lightPct, 4, 1, lStr);

  snprintf(
    buf, sizeof(buf),
    "{\"ldr_raw\":%d,\"lux\":%d,\"light_pct\":%s,\"temp\":%s,\"hum\":%s,\"s1\":%d,\"s2\":%d,\"auto\":%d,\"ok\":%d}",
    nilaiLDR, lastLux, lStr, tStr, hStr, currentS1, currentS2, autoMode ? 1 : 0, dhtOk ? 1 : 0
  );

  String payload = String(buf);
  payload.replace(" ", "");
  Serial.println(payload);
}

void setup() {
  // Hardware Serial di D0 (RX) & D1 (TX), wajib sama dengan Serial2 ESP32 (9600)
  Serial.begin(9600);

  servo1.attach(pinServo1);
  servo2.attach(pinServo2);
  dht.begin();

  servo1.write(currentS1);
  servo2.write(currentS2);
  servosAttached = true;
  lastServoMoveMs = millis();

  nilaiLDR = readLdrSmoothed();
  lastSiang = (nilaiLDR > batasCahaya);
  if (autoMode) {
    int sudut = lastSiang ? sudutBuka : sudutTutup;
    targetS1 = sudut;
    targetS2 = MIRROR_SERVO2_AUTO ? (180 - sudut) : sudut;
  }
}

void loop() {
  unsigned long now = millis();

  // 1. Terima perintah servo dari ESP32 via D0 (RX)
  readEspSerial();

  // 2. Gerakkan servo secara halus menuju target
  updateServosSmooth();

  // 3. Baca LDR + logika Siang/Malam dengan histeresis
  if (now - lastLdrMs >= INTERVAL_LDR_MS || lastLdrMs == 0) {
    lastLdrMs = now;
    nilaiLDR = readLdrSmoothed();
    lightPct = constrain((nilaiLDR / 1023.0f) * 100.0f, 0.0f, 100.0f);
    float ratio = nilaiLDR / 1023.0f;
    lastLux = (int)(ratio * ratio * 1000.0f);

    bool siang = lastSiang;
    if (nilaiLDR > batasCahaya + histeresis) {
      siang = true;
    } else if (nilaiLDR < batasCahaya - histeresis) {
      siang = false;
    }

    // lastSiang selalu diperbarui, juga saat Manual, agar begitu kembali ke
    // Auto servo langsung menuju posisi yang sesuai cahaya saat itu.
    if (siang != lastSiang) {
      lastSiang = siang;
      if (autoMode) {
        int sudut = siang ? sudutBuka : sudutTutup;
        targetS1 = sudut;
        targetS2 = MIRROR_SERVO2_AUTO ? (180 - sudut) : sudut;
        sendTelemetryToEsp();
        lastTxMs = now;
      }
    }
  }

  // 4. Baca DHT22 tiap 2 detik (tetap kirim LDR walau DHT error)
  if (now - lastDhtMs >= INTERVAL_DHT_MS || lastDhtMs == 0) {
    lastDhtMs = now;
    float h = dht.readHumidity();
    float t = dht.readTemperature();
    if (!isnan(h) && !isnan(t)) {
      kelembapan = h;
      suhu = t;
      dhtOk = true;
    } else {
      dhtOk = false;
    }
  }

  // 5. Kirim JSON bersih ke ESP32 via D1 (TX)
  if (now - lastTxMs >= INTERVAL_TX_MS) {
    lastTxMs = now;
    sendTelemetryToEsp();
  }
}