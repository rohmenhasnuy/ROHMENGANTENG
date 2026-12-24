/*
 * ESP32 Wi-Fi Bridge versi online (Arduino Uno D0/D1 <-> Vercel + Firebase)
 *
 * Wiring UART (sama seperti sebelumnya):
 *  - RX2 (GPIO 16) <- Uno D1 (TX)   lewat LLC
 *  - TX2 (GPIO 17) -> Uno D0 (RX)   lewat LLC
 *  - GND           -- GND Arduino Uno (WAJIB!)
 *
 * Tidak memerlukan library tambahan. Cukup isi 4 baris di bawah ini.
 *
 * JANGAN upload file yang sudah diisi ke GitHub: password dan token akan
 * terbaca semua orang. Isi hanya di Arduino IDE.
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>

// ---------- WAJIB DIISI ----------
const char* WIFI_SSID     = "NAMA_HOTSPOT";        // harus 2,4 GHz
const char* WIFI_PASSWORD = "PASSWORD_HOTSPOT";
const char* SERVER_URL    = "https://NAMA-PROYEK.vercel.app";  // tanpa / di akhir
const char* DEVICE_TOKEN  = "TOKEN_ALAT";          // sama dengan FASAD_DEVICE_TOKEN di Vercel

// Pin Serial2 ke Arduino Uno via LLC
#define RXp2 16
#define TXp2 17
const int PIN_LED = 2; // LED built-in ESP32 (berkedip saat data terkirim)

// Timing
const unsigned long WIFI_RETRY_MS   = 5000;
const unsigned long KIRIM_MIN_MS    = 1000;  // jarak terdekat antar kiriman
const unsigned long KIRIM_MAX_MS    = 10000;
const unsigned long UNO_TIMEOUT_MS  = 4000;  // Uno dianggap diam jika > 4 detik
const unsigned long CMD_RESEND_MS   = 2000;  // kirim ulang perintah terakhir ke Uno

unsigned long lastWifiTryMs = 0;
unsigned long lastKirimMs   = 0;
unsigned long lastUnoDataMs = 0;
unsigned long lastWarnMs    = 0;
unsigned long lastCmdSentMs = 0;
unsigned long jedaKirimMs   = 3000;  // diatur oleh balasan server: 1 atau 3 detik

String unoRxBuffer = "";
String unoTerakhir = "";     // JSON terakhir dari Uno yang belum dikirim
bool   posisiBerubah = false;
int posisiS1 = -1;
int posisiS2 = -1;
int lastS1   = -1;
int lastS2   = -1;
int lastAuto = -1;

// Dipakai terus supaya sambungan HTTPS tidak dibuat ulang tiap kali kirim
WiFiClientSecure client;
HTTPClient http;

// ---------- HELPER PARSER JSON ----------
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

void blinkLed(int ms = 25) {
  digitalWrite(PIN_LED, HIGH);
  delay(ms);
  digitalWrite(PIN_LED, LOW);
}

void ensureWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  unsigned long now = millis();
  if (now - lastWifiTryMs < WIFI_RETRY_MS && lastWifiTryMs != 0) return;
  lastWifiTryMs = now;

  Serial.print("[WIFI] Menghubungkan ke ");
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 8000) {
    delay(250);
    Serial.print(".");
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("[WIFI] Terhubung! IP ESP32: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("[WIFI] Gagal terhubung, akan coba lagi...");
  }
}

// Uno menerima perintah saat ada perubahan, dan diingatkan lagi tiap 2 detik
// supaya tetap sama dengan web setelah Uno reset.
void kirimPerintahKeUno(bool berubah) {
  if (lastS1 < 0) return;
  String cmd = String("{\"s1\":") + lastS1 + ",\"s2\":" + lastS2 + ",\"auto\":" + lastAuto + "}";
  Serial2.println(cmd);
  lastCmdSentMs = millis();
  if (berubah) {
    Serial.print("[WEB->UNO] ");
    Serial.println(cmd);
  }
}

void bacaBalasan(const String &body) {
  int s1 = 0, s2 = 0, autoFlag = 0, tunggu = 0;
  if (extractJsonInt(body, "tunggu", tunggu)) {
    jedaKirimMs = constrain((unsigned long)tunggu, KIRIM_MIN_MS, KIRIM_MAX_MS);
  }
  if (!extractJsonInt(body, "s1", s1) || !extractJsonInt(body, "s2", s2) ||
      !extractJsonInt(body, "auto", autoFlag)) return;
  s1 = constrain(s1, 0, 180);
  s2 = constrain(s2, 0, 180);
  if (s1 != lastS1 || s2 != lastS2 || autoFlag != lastAuto) {
    lastS1 = s1;
    lastS2 = s2;
    lastAuto = autoFlag;
    kirimPerintahKeUno(true);
  }
}

void kirimKeServer() {
  if (WiFi.status() != WL_CONNECTED) return;

  // Uno aktif: teruskan datanya. Uno diam: tetap lapor supaya web tahu Uno yang putus.
  bool unoAktif = unoTerakhir.length() > 0;
  String payload = String("{\"uno\":") + (unoAktif ? 1 : 0) + ",\"rssi\":" + WiFi.RSSI();
  if (unoAktif) payload += String(",") + unoTerakhir.substring(1);  // buang '{' pertama
  else payload += "}";
  unoTerakhir = "";
  posisiBerubah = false;

  http.begin(client, String(SERVER_URL) + "/api/telemetry");
  http.setReuse(true);
  http.setConnectTimeout(5000);
  http.setTimeout(8000);   // permintaan pertama ke Vercel bisa lebih lama
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);

  int code = http.POST(payload);
  if (code > 0) {
    String resp = http.getString();
    if (code == 200) {
      Serial.print("[TERKIRIM] ");
      Serial.println(payload);
      bacaBalasan(resp);
      blinkLed(20);
    } else {
      // 401 = DEVICE_TOKEN salah, 404 = SERVER_URL salah, 503 = Environment Variables belum diisi
      Serial.print("[HTTP ERR] ");
      Serial.print(code);
      Serial.print(" ");
      Serial.println(resp.substring(0, 160));
      jedaKirimMs = 5000;
    }
  } else {
    Serial.print("[HTTP ERR] Tidak tersambung ke ");
    Serial.print(SERVER_URL);
    Serial.print(" -> ");
    Serial.println(code);
    jedaKirimMs = 5000;
  }
  http.end();
}

void bacaUno() {
  while (Serial2.available() > 0) {
    char c = (char)Serial2.read();
    if (c == '\r') continue;
    if (c == '\n') {
      unoRxBuffer.trim();
      int n = unoRxBuffer.length();
      if (n > 2 && unoRxBuffer[0] == '{' && unoRxBuffer[n - 1] == '}') {
        lastUnoDataMs = millis();
        unoTerakhir = unoRxBuffer;
        int s1 = 0, s2 = 0;
        if (extractJsonInt(unoRxBuffer, "s1", s1) && extractJsonInt(unoRxBuffer, "s2", s2)) {
          if (s1 != posisiS1 || s2 != posisiS2) posisiBerubah = true;
          posisiS1 = s1;
          posisiS2 = s2;
        }
        // Tepat setelah Uno mengirim, jauh dari jadwal Uno membaca DHT22
        if (millis() - lastCmdSentMs >= CMD_RESEND_MS) kirimPerintahKeUno(false);
      }
      unoRxBuffer = "";
    } else if (unoRxBuffer.length() < 160) {
      unoRxBuffer += c;
    } else {
      unoRxBuffer = "";
    }
  }
}

void setup() {
  pinMode(PIN_LED, OUTPUT);
  digitalWrite(PIN_LED, LOW);

  Serial.begin(115200);
  Serial2.setRxBufferSize(1024);  // tampung data Uno selama ESP32 menunggu jaringan
  Serial2.begin(9600, SERIAL_8N1, RXp2, TXp2);

  // Data tetap terenkripsi, tetapi sertifikat server tidak diperiksa supaya
  // kode tidak perlu diperbarui saat sertifikat Vercel berganti.
  client.setInsecure();

  Serial.println("\n=== ESP32 Bridge Online (Uno <-> LLC <-> Vercel) ===");
  ensureWiFi();
  lastUnoDataMs = millis();
}

void loop() {
  ensureWiFi();
  bacaUno();

  unsigned long now = millis();
  bool unoDiam = now - lastUnoDataMs >= UNO_TIMEOUT_MS;

  // Kirim saat jadwalnya tiba dan ada data baru, atau segera saat posisi servo berubah
  bool waktunya = now - lastKirimMs >= jedaKirimMs && (unoTerakhir.length() > 0 || unoDiam);
  bool segera   = posisiBerubah && now - lastKirimMs >= KIRIM_MIN_MS && jedaKirimMs < 5000;
  if (waktunya || segera) {
    lastKirimMs = now;
    kirimKeServer();
  }

  if (unoDiam && now - lastWarnMs >= 5000) {
    lastWarnMs = now;
    Serial.println("[PERINGATAN] Belum ada data dari Arduino Uno. Cek RX/TX & LLC.");
  }
}
