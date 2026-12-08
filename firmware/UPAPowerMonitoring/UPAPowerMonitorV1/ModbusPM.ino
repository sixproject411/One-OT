#if UPA_PM_READING_MODE == UPA_PM_READING_MODE_DUMMY

static uint32_t dummyLastSampleAt = 0;
static float dummyEnergyKwh = 1234.5f;

void pollPowerMeter() {
  const uint32_t now = millis();
  const uint32_t elapsedMs = dummyLastSampleAt == 0 ? 0 : now - dummyLastSampleAt;
  dummyLastSampleAt = now;

  constexpr float dummyPowerKw = 1.75f;
  dummyEnergyKwh += dummyPowerKw * static_cast<float>(elapsedMs) / 3600000.0f;

  PowerReading reading;
  reading.voltage = 220.0f;
  reading.current = 8.0f;
  reading.power = dummyPowerKw;
  reading.energy = dummyEnergyKwh;
  reading.powerFactor = 0.98f;
  reading.frequency = 50.0f;
  reading.hasGoodReading = true;
  reading.energyAvailable = true;
  reading.quality = "good";
  reading.error = "";
  reading.timestamp = epochMillis();
  setPollResult(reading);

  Serial.printf("PM poll: source=dummy quality=%s V=%.2f A=%.2f kW=%.2f PF=%.3f Hz=%.2f energy=available\n",
                reading.quality.c_str(), reading.voltage, reading.current, reading.power,
                reading.powerFactor, reading.frequency);
}

#else

#include <driver/gpio.h>
#include <driver/uart.h>

static bool readFloat32(uint16_t documentationAddress, float &value, uint8_t &status) {
  const uint8_t result = modbus.readHoldingRegisters(docToWireAddress(documentationAddress), 2);
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    value = NAN;
    return false;
  }

  uint16_t registers[2] = { modbus.getResponseBuffer(0), modbus.getResponseBuffer(1) };
  value = decodeFloat32Registers(registers);
  if (!isUsable(value)) {
    value = NAN;
    status = 0xFE;
    return false;
  }
  return true;
}

static bool readPowerFactor(const MeterRegisterProfile &profile, float &value, uint8_t &status) {
  const uint8_t result = modbus.readHoldingRegisters(docToWireAddress(profile.powerFactorDocAddress), 2);
  status = result;
  if (result != ModbusMaster::ku8MBSuccess) {
    value = NAN;
    return false;
  }

  uint16_t registers[2] = { modbus.getResponseBuffer(0), modbus.getResponseBuffer(1) };
  if (!decodeFourQuadrantPowerFactor(registers, value)) {
    status = 0xFE;
    return false;
  }
  return true;
}

static uint16_t modbusCrc16(const uint8_t *data, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= data[i];
    for (uint8_t bit = 0; bit < 8; bit++) {
      if (crc & 0x0001) {
        crc = (crc >> 1) ^ 0xA001;
      } else {
        crc >>= 1;
      }
    }
  }
  return crc;
}

static String probeRawModbusFrame(uint8_t slaveId, uint16_t documentationAddress) {
  const uint16_t wireAddr = docToWireAddress(documentationAddress);
  uint8_t req[8];
  req[0] = slaveId;
  req[1] = 0x03;
  req[2] = static_cast<uint8_t>(wireAddr >> 8);
  req[3] = static_cast<uint8_t>(wireAddr & 0xFF);
  req[4] = 0x00;
  req[5] = 0x02;
  const uint16_t crc = modbusCrc16(req, 6);
  req[6] = static_cast<uint8_t>(crc & 0xFF);
  req[7] = static_cast<uint8_t>(crc >> 8);

  while (modbusSerial.available()) modbusSerial.read();

  const int txIdle = gpio_get_level(static_cast<gpio_num_t>(RS485_TX_PIN));
  const int rxPreTx = gpio_get_level(static_cast<gpio_num_t>(RS485_RX_PIN));

  if (RS485_DE_RE_PIN >= 0) {
    digitalWrite(RS485_DE_RE_PIN, HIGH);
    delayMicroseconds(150);
  }
  modbusSerial.write(req, sizeof(req));
  modbusSerial.flush();
  if (RS485_DE_RE_PIN >= 0) {
    delayMicroseconds(150);
    digitalWrite(RS485_DE_RE_PIN, LOW);
    delayMicroseconds(100);
  }

  uint8_t preBuf[8];
  size_t preLen = 0;
  while (modbusSerial.available()) {
    const int b = modbusSerial.read();
    if (b >= 0 && preLen < sizeof(preBuf)) {
      preBuf[preLen++] = static_cast<uint8_t>(b);
    }
  }

  uint8_t rxBuf[16];
  size_t rxLen = 0;
  int prevLvl = gpio_get_level(static_cast<gpio_num_t>(RS485_RX_PIN));
  const int rxPostTx = prevLvl;
  uint32_t rxEdges = 0;
  uint32_t rxLowSamples = 0;
  uint32_t rxTotalSamples = 0;
  const uint32_t startMs = millis();
  uint32_t lastByteMs = startMs;
  uint32_t lastYieldMs = startMs;
  while (millis() - startMs < 350) {
    const int curLvl = gpio_get_level(static_cast<gpio_num_t>(RS485_RX_PIN));
    rxTotalSamples++;
    if (curLvl == 0) rxLowSamples++;
    if (curLvl != prevLvl) {
      rxEdges++;
      prevLvl = curLvl;
    }
    while (modbusSerial.available()) {
      const int b = modbusSerial.read();
      if (b >= 0 && rxLen < sizeof(rxBuf)) {
        rxBuf[rxLen++] = static_cast<uint8_t>(b);
      }
      lastByteMs = millis();
    }
    if (rxLen >= sizeof(rxBuf)) break;
    if (rxLen > 0 && millis() - lastByteMs >= 40) break;
    delayMicroseconds(10);
    if (millis() - lastYieldMs >= 20) {
      lastYieldMs = millis();
      yield();
    }
  }

  String out = " [";
  if (preLen > 0) {
    out += "pre:";
    out += String(preLen);
    out += "(";
    for (size_t i = 0; i < preLen; i++) {
      char h[4];
      snprintf(h, sizeof(h), i == 0 ? "%02x" : " %02x", preBuf[i]);
      out += h;
    }
    out += ") ";
  }
  out += "rx:";
  out += String(rxLen);
  if (rxLen > 0) {
    out += " ";
    for (size_t i = 0; i < rxLen; i++) {
      char h[4];
      snprintf(h, sizeof(h), i == 0 ? "%02x" : " %02x", rxBuf[i]);
      out += h;
    }
  }
  char pinInfo[64];
  const uint32_t lowPct = rxTotalSamples > 0 ? (rxLowSamples * 100UL) / rxTotalSamples : 0;
  snprintf(pinInfo, sizeof(pinInfo), " tx25=%d rx32=%d/%d e=%lu lo=%lu%%]",
           txIdle, rxPreTx, rxPostTx, static_cast<unsigned long>(rxEdges), static_cast<unsigned long>(lowPct));
  out += pinInfo;
  return out;
}

static uint32_t lastModbusScanAt = 0;

static void runSingleScanProbe(uint32_t baud, uint32_t serialCfg, uint8_t slaveId,
                               uint8_t funcCode, uint16_t wireAddr, bool zeroDelay,
                               size_t &outPreLen, size_t &outRxLen, uint8_t *outRxBuf, size_t outRxCap,
                               uint32_t &outRxEdges, int &outRxIdle, uint32_t &outLowPct) {
  outPreLen = 0;
  outRxLen = 0;
  outRxEdges = 0;
  outRxIdle = 0;
  outLowPct = 0;
  modbusSerial.end();
  modbusSerial.begin(baud, serialCfg, RS485_RX_PIN, RS485_TX_PIN);
  uart_set_pin(UART_NUM_1, RS485_TX_PIN, RS485_RX_PIN, UART_PIN_NO_CHANGE, UART_PIN_NO_CHANGE);

  uint8_t req[8];
  req[0] = slaveId;
  req[1] = funcCode;
  req[2] = static_cast<uint8_t>(wireAddr >> 8);
  req[3] = static_cast<uint8_t>(wireAddr & 0xFF);
  req[4] = 0x00;
  req[5] = 0x02;
  const uint16_t crc = modbusCrc16(req, 6);
  req[6] = static_cast<uint8_t>(crc & 0xFF);
  req[7] = static_cast<uint8_t>(crc >> 8);

  while (modbusSerial.available()) modbusSerial.read();

  if (RS485_DE_RE_PIN >= 0) {
    digitalWrite(RS485_DE_RE_PIN, HIGH);
    if (!zeroDelay) delayMicroseconds(150);
  }
  modbusSerial.write(req, sizeof(req));
  modbusSerial.flush();
  if (RS485_DE_RE_PIN >= 0) {
    if (!zeroDelay) delayMicroseconds(150);
    digitalWrite(RS485_DE_RE_PIN, LOW);
    if (!zeroDelay) delayMicroseconds(80);
  }

  while (modbusSerial.available()) {
    modbusSerial.read();
    outPreLen++;
  }

  int prevLvl = gpio_get_level(static_cast<gpio_num_t>(RS485_RX_PIN));
  outRxIdle = prevLvl;
  uint32_t lowSamples = 0;
  uint32_t totalSamples = 0;
  const uint32_t startMs = millis();
  uint32_t lastByteMs = startMs;
  uint32_t lastYieldMs = startMs;
  while (millis() - startMs < 200) {
    const int curLvl = gpio_get_level(static_cast<gpio_num_t>(RS485_RX_PIN));
    totalSamples++;
    if (curLvl == 0) lowSamples++;
    if (curLvl != prevLvl) {
      outRxEdges++;
      prevLvl = curLvl;
    }
    while (modbusSerial.available()) {
      const int b = modbusSerial.read();
      if (b >= 0 && outRxLen < outRxCap) {
        outRxBuf[outRxLen++] = static_cast<uint8_t>(b);
      }
      lastByteMs = millis();
    }
    if (outRxLen >= outRxCap) break;
    if (outRxLen > 0 && millis() - lastByteMs >= 30) break;
    delayMicroseconds(10);
    if (millis() - lastYieldMs >= 20) {
      lastYieldMs = millis();
      yield();
    }
  }
  outLowPct = totalSamples > 0 ? (lowSamples * 100UL) / totalSamples : 0;
}

static String runModbusAutoScan() {
  struct ScanTarget {
    const char *label;
    uint32_t baud;
    uint32_t cfg;
    uint8_t id;
    uint8_t fc;
    uint16_t wire;
    bool zeroDelay;
  };
  static const ScanTarget targets[] = {
    { "19200/8E1/id1/r3035/zd", 19200, SERIAL_8E1, 1, 0x03, 3035, true },
    { "19200/8E1/id1/r3036",    19200, SERIAL_8E1, 1, 0x03, 3036, false },
    { "19200/8E1/id1/fc4",      19200, SERIAL_8E1, 1, 0x04, 3035, false },
    { "19200/8E1/id1/r0",       19200, SERIAL_8E1, 1, 0x03, 0,    false },
    { "19200/8N1/id1",          19200, SERIAL_8N1, 1, 0x03, 3035, false },
    { "19200/8O1/id1",          19200, SERIAL_8O1, 1, 0x03, 3035, false },
    { "9600/8E1/id1",           9600,  SERIAL_8E1, 1, 0x03, 3035, false },
    { "9600/8N1/id1",           9600,  SERIAL_8N1, 1, 0x03, 3035, false },
    { "38400/8E1/id1",          38400, SERIAL_8E1, 1, 0x03, 3035, false },
    { "38400/8N1/id1",          38400, SERIAL_8N1, 1, 0x03, 3035, false },
    { "19200/8E1/id2",          19200, SERIAL_8E1, 2, 0x03, 3035, false },
    { "19200/8E1/id3",          19200, SERIAL_8E1, 3, 0x03, 3035, false },
    { "19200/8E1/id4",          19200, SERIAL_8E1, 4, 0x03, 3035, false },
    { "19200/8E1/id5",          19200, SERIAL_8E1, 5, 0x03, 3035, false },
    { "9600/8E1/id2",           9600,  SERIAL_8E1, 2, 0x03, 3035, false },
    { "9600/8N1/id2",           9600,  SERIAL_8N1, 2, 0x03, 3035, false },
  };
  constexpr size_t count = sizeof(targets) / sizeof(targets[0]);

  String hits;
  size_t hitCount = 0;
  uint32_t maxEdges = 0;
  const char *maxEdgeLabel = "";
  int lastIdle = 0;
  uint32_t lastLo = 0;

  for (size_t i = 0; i < count; i++) {
    const ScanTarget &t = targets[i];
    size_t preLen = 0;
    size_t rxLen = 0;
    uint8_t rxBuf[16] = { 0 };
    uint32_t rxEdges = 0;
    int rxIdle = 0;
    uint32_t lowPct = 0;
    runSingleScanProbe(t.baud, t.cfg, t.id, t.fc, t.wire, t.zeroDelay,
                       preLen, rxLen, rxBuf, sizeof(rxBuf), rxEdges, rxIdle, lowPct);
    lastIdle = rxIdle;
    lastLo = lowPct;
    if (rxEdges > maxEdges) {
      maxEdges = rxEdges;
      maxEdgeLabel = t.label;
    }
    if (rxLen > 0 || rxEdges > 0) {
      hitCount++;
      if (hits.length() < 160) {
        if (!hits.isEmpty()) hits += "; ";
        hits += t.label;
        hits += " rx=";
        hits += String(rxLen);
        if (rxLen > 0) {
          hits += "(";
          const size_t show = rxLen < 8 ? rxLen : 8;
          for (size_t j = 0; j < show; j++) {
            char h[4];
            snprintf(h, sizeof(h), j == 0 ? "%02x" : " %02x", rxBuf[j]);
            hits += h;
          }
          hits += ")";
        }
        hits += " e=";
        hits += String(rxEdges);
      }
      if (rxLen >= 5) break;  // Found a real responding slave!
    }
  }

  configureModbus();

  if (hitCount > 0) {
    return String(" [SCAN HIT: ") + hits + "]";
  }
  char summary[80];
  snprintf(summary, sizeof(summary), " [SCAN 0/%u rx32=%d lo=%lu%% maxE=%lu(%s)]",
           static_cast<unsigned>(count), lastIdle, static_cast<unsigned long>(lastLo),
           static_cast<unsigned long>(maxEdges), maxEdgeLabel);
  return String(summary);
}

void pollPowerMeter() {
  const MeterRegisterProfile &profile = meterRegisterProfile(runtimePowerConfig.meterProfile);
  PowerReading reading = lastReading;
  reading.timestamp = epochMillis();
  reading.energyAvailable = false;
  reading.error = "";
  uint8_t status = ModbusMaster::ku8MBSuccess;
  uint8_t firstInstantaneousError = ModbusMaster::ku8MBSuccess;
  bool allInstantaneousGood = true;
  float value = NAN;

  bool fieldGood = readFloat32(profile.voltageDocAddress, value, status);
  if (!fieldGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.voltage = fieldGood ? value : NAN;
  if (!fieldGood
      && (status == ModbusMaster::ku8MBResponseTimedOut
          || status == ModbusMaster::ku8MBInvalidSlaveID
          || status == ModbusMaster::ku8MBInvalidCRC)) {
    // Meter link failed on first register; run raw RS485 probe (and periodic auto-scan)
    // and skip remaining 5 timeouts so WiFi/Firebase/OTA stay responsive.
    const uint32_t nowMs = millis();
    String diag;
    if (lastModbusScanAt == 0 || nowMs - lastModbusScanAt >= 60000UL) {
      lastModbusScanAt = nowMs;
      diag = runModbusAutoScan();
    } else {
      diag = probeRawModbusFrame(runtimePowerConfig.modbusSlaveId, profile.voltageDocAddress);
    }
    reading.current = NAN;
    reading.power = NAN;
    reading.powerFactor = NAN;
    reading.frequency = NAN;
    reading.energy = NAN;
    reading.energyAvailable = false;
    reading.hasGoodReading = false;
    reading.quality = "error";
    reading.error = String("Instantaneous read failed, Modbus status 0x")
                    + String(firstInstantaneousError, HEX)
                    + diag;
    setPollResult(reading);
    Serial.printf("PM poll: quality=%s err=%s\n",
                  reading.quality.c_str(), reading.error.c_str());
    return;
  }
  fieldGood = readFloat32(profile.currentDocAddress, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.current = fieldGood ? value : NAN;
  fieldGood = readFloat32(profile.powerDocAddress, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.power = fieldGood ? value : NAN;
  fieldGood = readPowerFactor(profile, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.powerFactor = fieldGood ? value : NAN;
  fieldGood = readFloat32(profile.frequencyDocAddress, value, status);
  if (!fieldGood && allInstantaneousGood) firstInstantaneousError = status;
  allInstantaneousGood &= fieldGood;
  reading.frequency = fieldGood ? value : NAN;

  if (profile.energyMode == EnergyRegisterMode::Float32) {
    uint8_t energyStatus = ModbusMaster::ku8MBSuccess;
    reading.energyAvailable = readFloat32(profile.energyDocAddress, reading.energy, energyStatus);
    if (!reading.energyAvailable) {
      reading.energy = NAN;
      if (energyStatus == ModbusMaster::ku8MBResponseTimedOut) {
        reading.error = "Energy read timeout (0xE2); check RS485 connection";
      } else if (energyStatus == ModbusMaster::ku8MBIllegalDataAddress) {
        reading.error = "Energy register rejected (0x02); check meter map";
      } else if (energyStatus == ModbusMaster::ku8MBInvalidCRC) {
        reading.error = "Energy read CRC error (0xE3); check RS485 signal";
      } else {
        reading.error = String("Energy read failed, Modbus status 0x") + String(energyStatus, HEX);
      }
      Serial.printf("PM energy unavailable: doc %u wire %u status 0x%02X\n",
                    profile.energyDocAddress, docToWireAddress(profile.energyDocAddress), energyStatus);
    }
  } else {
    reading.energy = NAN;
  }

  reading.hasGoodReading = allInstantaneousGood;
  reading.quality = allInstantaneousGood ? (reading.error.isEmpty() ? "good" : "degraded") : "error";
  if (!allInstantaneousGood) {
    reading.error = String("Instantaneous read failed, Modbus status 0x") + String(firstInstantaneousError, HEX);
  }
  setPollResult(reading);

  Serial.printf("PM poll: quality=%s V=%.2f A=%.2f kW=%.2f PF=%.3f Hz=%.2f energy=%s\n",
                reading.quality.c_str(), reading.voltage, reading.current, reading.power,
                reading.powerFactor, reading.frequency, reading.energyAvailable ? "available" : "N/A");
}

#endif
