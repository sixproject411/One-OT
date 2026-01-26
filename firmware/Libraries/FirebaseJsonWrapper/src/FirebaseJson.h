#ifndef FIREBASE_JSON_H
#define FIREBASE_JSON_H

#include <FirebaseClient.h>
#include <ArduinoJson.h>
#include "FirebaseJsonFirestore.h"
#include "FirebaseJsonRTDB.h"

namespace FirebaseJsonWrapper {

class FirebaseJson {
private:
    AsyncClientClass* _client;
    String _dbUrl;
    String _projectId;
    String _dbId;
    
    FirestoreWrapper* _firestore = nullptr;
    RTDBWrapper* _rtdb = nullptr;

public:
    FirebaseJson() : _client(nullptr), _dbId("(default)") {}
    
    ~FirebaseJson() {
        if (_firestore) delete _firestore;
        if (_rtdb) delete _rtdb;
    }

    void begin(AsyncClientClass& client, const String& projectId, const String& databaseUrl = "", const String& databaseId = "(default)") {
        _client = &client;
        _projectId = projectId;
        _dbUrl = databaseUrl;
        _dbId = databaseId;
    }

    FirestoreWrapper& firestore() {
        if (!_firestore) {
            _firestore = new FirestoreWrapper(*_client, _projectId, _dbId);
        }
        return *_firestore;
    }

    RTDBWrapper& rtdb() {
        if (!_rtdb) {
            _rtdb = new RTDBWrapper(*_client, _dbUrl);
        }
        return *_rtdb;
    }
    
    AsyncClientClass* getClient() { return _client; }

    // Unified error helper
    // Returns FirebaseError from underlying client
    // Explicitly scope to firebase_ns::FirebaseError if needed, or just FirebaseError
    FirebaseError lastError() {
        if (_client) return _client->lastError();
        return FirebaseError();
    }
};

}

using FirebaseJsonWrapper::FirebaseJson;

#endif
