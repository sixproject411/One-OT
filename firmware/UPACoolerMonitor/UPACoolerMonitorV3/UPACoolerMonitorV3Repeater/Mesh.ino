void onChangedConnections() {
  Serial.printf("[MESH] ID=%u nodes=%u\n", mesh.nodeId(), mesh.nodeCount());
}
