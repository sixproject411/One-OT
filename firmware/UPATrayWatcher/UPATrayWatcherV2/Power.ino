#if DISABLE_BROWNOUT_DETECTOR
void initPowerProtection() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);
}
#else
void initPowerProtection() {
}
#endif
